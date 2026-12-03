import { useEffect } from 'react';
import { isStaffSession } from '../lib/auth';

export default function MDCAuthGate({ session, onRedirectToNewsfeed, children }) {
  const authorized = isStaffSession(session);

  useEffect(() => {
    if (!authorized) {
      const timer = setTimeout(() => {
        if (onRedirectToNewsfeed) {
          onRedirectToNewsfeed();
        } else {
          window.history.replaceState(null, '', '/student/dashboard');
        }
      }, 1500);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [authorized, onRedirectToNewsfeed]);

  if (!authorized) {
    return (
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="mdc-auth-denied-title"
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in"
      >
        <div className="bg-white dark:bg-[#1B1B22] rounded-xl shadow-2xl border border-[#E5E1D8] dark:border-[#2E2E38] p-6 max-w-sm w-full text-left space-y-2.5 animate-scale-up">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" aria-hidden="true" />
            <h3 id="mdc-auth-denied-title" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Access Denied: MDC Personnel Only
            </h3>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
            This portal is restricted to verified CIT-U Medical-Dental Clinic staff. Redirecting you to the campus portal…
          </p>
        </div>
      </div>
    );
  }

  return children;
}
