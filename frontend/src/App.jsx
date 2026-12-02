import { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react';
import { AlertCircle, CheckCircle2, Clock, X } from 'lucide-react';
import Login from './components/Login';
import Register from './components/Register';
import MDCAuthGate from './components/MDCAuthGate';
import { apiGet, apiPost, SESSION_REFRESHED_EVENT, UNAUTHORIZED_EVENT, warmUpApi } from './lib/api';
import { useDialogFocus } from './lib/useDialogFocus';
import {
  IDLE_WARNING_MS,
  INACTIVITY_TIMEOUT_MS,
  SESSION_STORAGE_KEY,
  clearStoredSession,
  isStaffSession,
  loadStoredSession,
  saveStoredSession,
} from './lib/auth';

const DashboardContainer = lazy(() => import('./components/DashboardContainer'));
const StaffDashboard = lazy(() => import('./components/StaffDashboard'));
const PublicPetPassport = lazy(() => import('./components/PublicPetPassport'));

function getInitialPublicPetId() {
  try {
    const urlParams = new URLSearchParams(window.location.search);
    const petQuery = urlParams.get('pet') || urlParams.get('id');
    if (petQuery) return petQuery.trim();

    const pathSegments = window.location.pathname.split('/').filter(Boolean);
    if (
      pathSegments.length >= 2 &&
      (pathSegments[0].toLowerCase() === 'pet' || pathSegments[0].toLowerCase() === 'passport')
    ) {
      return decodeURIComponent(pathSegments[1]).trim();
    }
  } catch {
    return null;
  }
  return null;
}

function PageLoadingFallback() {
  return (
    <div className="min-h-dvh bg-[#F7F6F3] dark:bg-[#0E0E11] flex flex-col items-center justify-center p-6 text-zinc-500 dark:text-zinc-400">
      <div className="w-7 h-7 border-2 border-[#E5E1D8] dark:border-zinc-800 border-t-[#6B0F1A] dark:border-t-[#DFBE6F] rounded-full animate-spin mb-3" />
      <p className="text-xs font-medium">Loading Wildcat Welfare Portal…</p>
    </div>
  );
}

function getInitialRecoveryToken() {
  try {
    const hash = (window.location.hash || '').replace(/^#/, '');
    if (hash) {
      const hashParams = new URLSearchParams(hash);
      const token = hashParams.get('access_token');
      const type = hashParams.get('type');
      if (token && type === 'recovery') {
        window.history.replaceState(null, '', '/reset-password');
        return token;
      }
    }
    const queryParams = new URLSearchParams(window.location.search);
    const qToken = queryParams.get('access_token');
    if (qToken && window.location.pathname.toLowerCase().includes('reset-password')) {
      window.history.replaceState(null, '', '/reset-password');
      return qToken;
    }
  } catch {
    return '';
  }
  return '';
}

export default function App() {
  const [publicPetId, setPublicPetId] = useState(getInitialPublicPetId);
  const [recoveryToken, setRecoveryToken] = useState(getInitialRecoveryToken);
  const [session, setSession] = useState(loadStoredSession);

  const [toast, setToast] = useState(() => {
    try {
      const currentPath = window.location.pathname.toLowerCase();
      if ((currentPath.includes('/mdc/dashboard') || currentPath.startsWith('/mdc')) && !isStaffSession(session)) {
        window.history.replaceState(null, '', session ? '/student/dashboard' : '/login');
        return { type: 'error', text: 'Access Denied: MDC Personnel Only' };
      }
    } catch {
      return null;
    }
    return null;
  });

  const [isLogin, setIsLogin] = useState(() => {
    try {
      return window.location.pathname.toLowerCase() !== '/register';
    } catch {
      return true;
    }
  });

  const lastActivityUpdateRef = useRef(0);
  const loggingOutRef = useRef(false);
  const sessionTokenRef = useRef(session?.access_token || '');
  const [idleWarningSeconds, setIdleWarningSeconds] = useState(0);
  const isStaff = isStaffSession(session);
  const idleModalOpen = Boolean(session && idleWarningSeconds > 0);

  useEffect(() => {
    sessionTokenRef.current = session?.access_token || '';
    if (session?.access_token) {
      loggingOutRef.current = false;
    }
  }, [session?.access_token]);

  const showToast = useCallback((text, type = 'info') => {
    setToast({ text, type });
  }, []);

  // Silently pre-warm the backend API on initial load and when returning to a mobile/browser tab
  useEffect(() => {
    warmUpApi();
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        warmUpApi();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Auto-dismiss notifications after 5 seconds
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const handleLogout = useCallback(
    (noticeText = '', noticeType = 'info', { skipRemote = false } = {}) => {
      if (loggingOutRef.current) return;
      loggingOutRef.current = true;
      setIdleWarningSeconds(0);
      const activeToken = sessionTokenRef.current;
      if (activeToken && !skipRemote) {
        apiPost('/logout/', {}, { auth: true }).catch(() => {});
      }
      clearStoredSession();
      sessionStorage.clear();
      setSession(null);
      setIsLogin(true);
      if (noticeText) {
        showToast(noticeText, noticeType);
      }
      try {
        window.history.pushState(null, '', '/login');
      } catch {
        // Ignore restricted history API contexts
      }
    },
    [showToast]
  );

  const handleLoginSuccess = useCallback(
    (sessionData, welcomeMessage = '') => {
      const normalized = saveStoredSession(sessionData);
      setSession(normalized);
      if (welcomeMessage) {
        showToast(welcomeMessage, 'success');
      }
      try {
        const targetPath = isStaffSession(normalized) ? '/mdc/dashboard' : '/student/dashboard';
        window.history.pushState(null, '', targetPath);
      } catch {
        // Ignore history API errors
      }
    },
    [showToast]
  );

  const handleProfileUpdated = useCallback(
    (updatedUser) => {
      if (!updatedUser) return;
      setSession((prev) => {
        if (!prev) return null;
        const synced = saveStoredSession({
          ...prev,
          first_name: updatedUser.first_name ?? prev.first_name,
          last_name: updatedUser.last_name ?? prev.last_name,
          full_name:
            updatedUser.full_name ||
            `${updatedUser.first_name ?? prev.first_name ?? ''} ${updatedUser.last_name ?? prev.last_name ?? ''}`.trim(),
          contact_number: updatedUser.contact_number ?? '',
          department: updatedUser.department ?? '',
          bio: updatedUser.bio ?? '',
          avatar_url: updatedUser.avatar_url ?? '',
        });
        try {
          const emailKey = (synced.email || '').trim().toLowerCase();
          if (emailKey) {
            localStorage.setItem(
              `tfb_user_profile_${emailKey}`,
              JSON.stringify({
                id: synced.custom_id || synced.student_id || '',
                student_id: synced.student_id || synced.custom_id || '',
                custom_id: synced.custom_id || synced.student_id || '',
                first_name: synced.first_name || '',
                last_name: synced.last_name || '',
                full_name: synced.full_name || '',
                email: emailKey,
                contact_number: synced.contact_number || '',
                department: synced.department || '',
                bio: synced.bio || '',
                avatar_url: synced.avatar_url || '',
              })
            );
          }
        } catch {
          // Ignore storage quota errors
        }
        return synced;
      });
      showToast('Your profile has been updated.', 'success');
    },
    [showToast]
  );

  // Verify cached session token against the backend once per logged-in identity
  const sessionEmailKey = session?.email || '';
  useEffect(() => {
    if (!sessionEmailKey || !sessionTokenRef.current) return undefined;
    let cancelled = false;

    const verifySession = async () => {
      const res = await apiGet('/session/');
      if (cancelled) return;
      if (res.ok && res.data?.user) {
        const serverUser = res.data.user;
        setSession((prev) => {
          if (!prev) return null;
          const synced = saveStoredSession({
            ...prev,
            email: serverUser.email || prev.email,
            role: serverUser.role || prev.role,
            is_staff: serverUser.is_staff,
            first_name: serverUser.first_name || prev.first_name,
            last_name: serverUser.last_name || prev.last_name,
            full_name: serverUser.full_name || prev.full_name,
            custom_id: serverUser.custom_id || prev.custom_id,
            student_id: serverUser.student_id || prev.student_id,
            contact_number: serverUser.contact_number ?? prev.contact_number ?? '',
            department: serverUser.department ?? prev.department ?? '',
            bio: serverUser.bio ?? prev.bio ?? '',
            avatar_url: serverUser.avatar_url ?? prev.avatar_url ?? '',
          });
          return synced;
        });
      } else if (res.status === 401) {
        handleLogout('Your session has expired. Please sign in again.', 'error', { skipRemote: true });
      }
    };

    verifySession();
    return () => {
      cancelled = true;
    };
  }, [sessionEmailKey, handleLogout]);

  // Listen for global 401 unauthorized, silent JWT refresh, & cross-tab storage sign-out
  useEffect(() => {
    const onUnauthorized = () => {
      if (sessionTokenRef.current) {
        handleLogout('Your session has expired. Please sign in again.', 'error', { skipRemote: true });
      }
    };
    const onSessionRefreshed = (event) => {
      if (event?.detail?.access_token) {
        setSession(event.detail);
      }
    };
    const onStorageSync = (event) => {
      if (event.key !== SESSION_STORAGE_KEY) return;
      if (!event.newValue) {
        if (sessionTokenRef.current) {
          handleLogout('You were signed out in another tab.', 'info', { skipRemote: true });
        }
        return;
      }
      try {
        const parsed = JSON.parse(event.newValue);
        if (parsed?.access_token && parsed?.email) {
          setSession(parsed);
          setIdleWarningSeconds(0);
        }
      } catch {
        // Ignore malformed storage updates
      }
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    window.addEventListener(SESSION_REFRESHED_EVENT, onSessionRefreshed);
    window.addEventListener('storage', onStorageSync);
    return () => {
      window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
      window.removeEventListener(SESSION_REFRESHED_EVENT, onSessionRefreshed);
      window.removeEventListener('storage', onStorageSync);
    };
  }, [handleLogout]);

  // Keep browser URL synchronized with authenticated role & auth screen (preserving sub-routes)
  useEffect(() => {
    if (publicPetId || recoveryToken) return;
    try {
      const currentPath = window.location.pathname;
      if (!session) {
        const targetPath = isLogin ? '/login' : '/register';
        if (currentPath !== targetPath || window.location.search) {
          window.history.replaceState(null, '', targetPath);
        }
        document.title = isLogin
          ? 'Sign In — Wildcat Welfare Portal | Task Force Bruno'
          : 'Create Account — Wildcat Welfare Portal | Task Force Bruno';
        return;
      }
      const prefix = isStaff ? '/mdc/' : '/student/';
      const defaultPath = isStaff ? '/mdc/dashboard' : '/student/dashboard';
      if (!currentPath.startsWith(prefix)) {
        window.history.replaceState(null, '', defaultPath);
      }
    } catch {
      // Ignore history API errors
    }
  }, [session, isStaff, isLogin, publicPetId, recoveryToken]);

  // Browser back/forward route sync & /mdc route protection
  useEffect(() => {
    const checkRoute = () => {
      try {
        const currentPath = window.location.pathname.toLowerCase();
        if ((currentPath.includes('/mdc/dashboard') || currentPath.startsWith('/mdc')) && !isStaffSession(session)) {
          window.history.replaceState(null, '', session ? '/student/dashboard' : '/login');
          showToast('Access Denied: MDC Personnel Only', 'error');
          return;
        }
        const pathSegments = window.location.pathname.split('/').filter(Boolean);
        if (
          pathSegments.length >= 2 &&
          (pathSegments[0].toLowerCase() === 'pet' || pathSegments[0].toLowerCase() === 'passport')
        ) {
          setPublicPetId(decodeURIComponent(pathSegments[1]).trim());
          return;
        }
        const urlParams = new URLSearchParams(window.location.search);
        const petQuery = urlParams.get('pet') || urlParams.get('id');
        if (petQuery) {
          setPublicPetId(petQuery.trim());
          return;
        }
        setPublicPetId(null);
        if (!session) {
          if (currentPath === '/register') setIsLogin(false);
          else if (currentPath === '/login' || currentPath === '/') setIsLogin(true);
        }
      } catch {
        // Ignore malformed URL parameters
      }
    };
    window.addEventListener('popstate', checkRoute);
    return () => window.removeEventListener('popstate', checkRoute);
  }, [session, showToast]);

  // Sliding 15-minute cross-tab inactivity timeout with 60-second pre-expiry warning
  const recordSharedActivity = useCallback((force = false) => {
    const now = Date.now();
    if (!force && now - lastActivityUpdateRef.current < 5000) return;
    lastActivityUpdateRef.current = now;
    setIdleWarningSeconds(0);
    try {
      const current = JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY) || '{}');
      if (current?.email) {
        current.lastActiveAt = now;
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(current));
      }
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  useEffect(() => {
    if (!sessionEmailKey) return undefined;
    recordSharedActivity(true);

    const onUserActivity = () => recordSharedActivity(false);
    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    events.forEach((evt) => window.addEventListener(evt, onUserActivity, { passive: true }));

    // Poll shared localStorage.lastActiveAt every 2s so activity in another tab keeps this tab alive
    const ticker = setInterval(() => {
      let lastActive = lastActivityUpdateRef.current;
      try {
        const stored = JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY) || '{}');
        if (stored?.lastActiveAt && stored.lastActiveAt > lastActive) {
          lastActive = stored.lastActiveAt;
          lastActivityUpdateRef.current = lastActive;
        }
      } catch {
        // Ignore storage read errors
      }
      const elapsed = Date.now() - lastActive;
      const remaining = INACTIVITY_TIMEOUT_MS - elapsed;
      if (remaining <= 0) {
        clearInterval(ticker);
        handleLogout('Your session has expired due to 15 minutes of inactivity.', 'error');
      } else if (remaining <= IDLE_WARNING_MS) {
        setIdleWarningSeconds(Math.max(1, Math.ceil(remaining / 1000)));
      } else {
        setIdleWarningSeconds((prev) => (prev === 0 ? 0 : 0));
      }
    }, 2000);

    return () => {
      clearInterval(ticker);
      events.forEach((evt) => window.removeEventListener(evt, onUserActivity));
    };
  }, [sessionEmailKey, recordSharedActivity, handleLogout]);

  const handleDismissIdleWarning = useCallback(() => {
    recordSharedActivity(true);
  }, [recordSharedActivity]);

  const idleDialogRef = useDialogFocus(idleModalOpen, {
    onEscape: handleDismissIdleWarning,
  });

  return (
    <>
      {/* Persistent Polite Live Region for Global Non-Blocking Toast Notifications */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="fixed top-4 inset-x-4 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-[120] flex justify-center pointer-events-none"
      >
        {toast?.text && (
          <div
            className={`pointer-events-auto max-w-md w-full sm:w-auto px-4 py-3 rounded-xl shadow-xl border flex items-center gap-3 text-xs font-semibold animate-fade-in ${
              toast.type === 'error'
                ? 'bg-rose-950 text-white border-rose-500/40'
                : toast.type === 'success'
                ? 'bg-emerald-950 text-white border-emerald-500/40'
                : 'bg-slate-900 text-white border-slate-700'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" aria-hidden="true" />
            )}
            <span className="flex-1 leading-snug">{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="p-1.5 rounded-lg hover:bg-white/10 text-white/70 hover:text-white transition-colors shrink-0"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* 60-Second Pre-Expiry Inactivity Warning Modal */}
      {idleModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="idle-warning-title"
          className="fixed inset-0 bg-slate-950/65 backdrop-blur-sm z-[115] flex items-center justify-center p-4 animate-fade-in"
        >
          <div
            ref={idleDialogRef}
            tabIndex={-1}
            className="bg-white border border-slate-200 rounded-2xl max-w-sm w-full p-6 shadow-2xl text-center space-y-4 animate-scale-up overscroll-contain focus:outline-none"
          >
            <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
              <Clock className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h3 id="idle-warning-title" className="text-base font-bold text-slate-900">
                Session Expiring Soon
              </h3>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                For campus device security, you will be automatically signed out in{' '}
                <strong className="font-mono tabular-nums text-[#6B0F1A] dark:text-[#DFBE6F]">{idleWarningSeconds}s</strong> due to inactivity.
              </p>
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => handleLogout('You have signed out.', 'info')}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg text-xs tfb-press"
              >
                Sign Out
              </button>
              <button
                type="button"
                onClick={handleDismissIdleWarning}
                className="flex-1 py-2.5 bg-[#6B0F1A] hover:bg-[#520B13] text-white font-semibold rounded-lg text-xs shadow-sm tfb-press"
              >
                Stay Signed In
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Public Pet Passport Modal (Unauthenticated Collar QR Lookup) */}
      {publicPetId && (
        <Suspense fallback={<PageLoadingFallback />}>
          <PublicPetPassport
            petId={publicPetId}
            isLoggedIn={Boolean(session)}
            onClose={() => {
              setPublicPetId(null);
              const fallbackPath = !session
                ? isLogin
                  ? '/login'
                  : '/register'
                : isStaff
                ? '/mdc/dashboard'
                : '/student/dashboard';
              window.history.pushState(null, '', fallbackPath);
            }}
            onGoLogin={() => {
              setPublicPetId(null);
              setIsLogin(true);
              window.history.pushState(null, '', '/login');
            }}
          />
        </Suspense>
      )}

      {/* Core Portal Views */}
      {!session ? (
        <div className="min-h-dvh bg-[#F7F6F3] dark:bg-[#0E0E11] font-sans antialiased">
          {isLogin ? (
            <Login
              onLoginSuccess={(s) => handleLoginSuccess(s)}
              togglePage={() => {
                setIsLogin(false);
                window.history.pushState(null, '', '/register');
              }}
              onScanCollar={(id) => setPublicPetId(id)}
              recoveryToken={recoveryToken}
              onClearRecovery={() => {
                setRecoveryToken('');
                window.history.replaceState(null, '', '/login');
              }}
            />
          ) : (
            <Register
              onRegisterSuccess={(s, msg) => handleLoginSuccess(s, msg)}
              togglePage={() => {
                setIsLogin(true);
                window.history.pushState(null, '', '/login');
              }}
            />
          )}
        </div>
      ) : isStaff ? (
        <MDCAuthGate
          session={session}
          onRedirectToNewsfeed={() => {
            showToast('Access Denied: MDC Personnel Only', 'error');
            window.history.replaceState(null, '', '/student/dashboard');
          }}
        >
          <Suspense fallback={<PageLoadingFallback />}>
            <StaffDashboard
              key={`staff-${session.email}`}
              session={session}
              onLogout={() => handleLogout()}
              onProfileUpdated={handleProfileUpdated}
            />
          </Suspense>
        </MDCAuthGate>
      ) : (
        <Suspense fallback={<PageLoadingFallback />}>
          <DashboardContainer
            key={`user-${session.email}`}
            session={session}
            onLogout={() => handleLogout()}
            onProfileUpdated={handleProfileUpdated}
          />
        </Suspense>
      )}
    </>
  );
}
