import { useState, lazy, Suspense } from 'react';
import { QrCode, Eye, EyeOff, KeyRound, ArrowLeft, Check } from 'lucide-react';
import ThemeToggle from './ThemeToggle';
import { apiPost } from '../lib/api';

const CollarQRScanner = lazy(() => import('./CollarQRScanner'));

export default function Login({
  onLoginSuccess,
  togglePage,
  onScanCollar,
  recoveryToken = '',
  onClearRecovery,
}) {
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [showScanner, setShowScanner] = useState(false);

  const [authMode, setAuthMode] = useState(recoveryToken ? 'reset' : 'login'); // 'login' | 'forgot' | 'reset'
  const [forgotEmail, setForgotEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [resendingVerify, setResendingVerify] = useState(false);

  const handleResendVerification = async () => {
    const emailClean = (formData.email || '').trim().toLowerCase();
    if (!emailClean.endsWith('@cit.edu') || resendingVerify) return;
    setResendingVerify(true);
    try {
      const res = await apiPost('/auth/resend-verification/', { email: emailClean }, { auth: false });
      if (res.ok) {
        setMessage({
          type: 'success',
          text: res.data?.message || 'Verification email sent. Please check your @cit.edu inbox.',
        });
      } else {
        setMessage({ type: 'error', text: res.error || 'Unable to resend verification email.' });
      }
    } finally {
      setResendingVerify(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setMessage({ type: '', text: '' });
    const emailClean = (forgotEmail || '').trim().toLowerCase();
    if (!emailClean.endsWith('@cit.edu')) {
      setMessage({ type: 'error', text: 'Please enter a valid CIT-U email address ending in @cit.edu.' });
      return;
    }
    setIsLoading(true);
    try {
      const res = await apiPost('/auth/forgot-password/', { email: emailClean }, { auth: false });
      if (res.ok) {
        setMessage({
          type: 'success',
          text:
            res.data?.message ||
            'If an account exists for that @cit.edu email, a password reset link has been sent.',
        });
      } else {
        setMessage({ type: 'error', text: res.error || 'Unable to send password reset email.' });
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    setMessage({ type: '', text: '' });
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setMessage({
        type: 'error',
        text: 'Password must be at least 8 characters and include both letters and numbers.',
      });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setMessage({ type: 'error', text: 'Passwords do not match.' });
      return;
    }
    setIsLoading(true);
    try {
      const res = await apiPost(
        '/auth/reset-password/',
        { access_token: recoveryToken, password: newPassword },
        { auth: false }
      );
      if (res.ok) {
        setMessage({
          type: 'success',
          text: res.data?.message || 'Password updated. You can now sign in with your new password.',
        });
        setNewPassword('');
        setConfirmNewPassword('');
        setAuthMode('login');
        if (onClearRecovery) onClearRecovery();
      } else {
        setMessage({ type: 'error', text: res.error || 'Unable to update password.' });
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleInputFocus = (e) => {
    if (window.innerWidth < 768 && typeof e.target.scrollIntoView === 'function') {
      setTimeout(() => {
        e.target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 150);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage({ type: '', text: '' });

    const emailClean = (formData.email || '').trim().toLowerCase();
    const passwordClean = formData.password || '';

    if (!emailClean.endsWith('@cit.edu')) {
      setMessage({ type: 'error', text: 'Please enter a valid CIT-U email address ending in @cit.edu.' });
      return;
    }

    if (!passwordClean) {
      setMessage({ type: 'error', text: 'Please enter your password.' });
      return;
    }

    setIsLoading(true);
    try {
      const res = await apiPost(
        '/login/',
        { email: emailClean, password: passwordClean },
        { auth: false, retryOnTransient: true }
      );
      if (res.ok && res.data?.session) {
        onLoginSuccess(res.data.session);
      } else {
        setMessage({
          type: 'error',
          text: res.error || 'Invalid email or password. Please check your credentials.',
        });
      }
    } finally {
      setIsLoading(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-lg border border-[#D8D3C9] dark:border-[#2C2C36] bg-white dark:bg-[#121216] text-base sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:border-[#6B0F1A] dark:focus:border-[#DFBE6F] focus:ring-2 focus:ring-[#6B0F1A]/15 transition-colors';

  return (
    <div className="min-h-dvh flex flex-col lg:flex-row bg-[#F7F6F3] dark:bg-[#0E0E11] text-zinc-900 dark:text-zinc-100">
      {/* Desktop Institutional Left Column */}
      <aside className="hidden lg:flex lg:w-[46%] xl:w-[44%] bg-[#580B15] dark:bg-[#141113] text-white p-12 xl:p-16 flex-col justify-between border-r border-black/15 dark:border-[#24242C]">
        <div className="text-xs font-medium text-white/70">
          Cebu Institute of Technology – University
        </div>

        <div className="max-w-md space-y-8">
          <div className="flex items-center gap-4">
            <img
              src="/logo.png"
              alt="Wildcat Welfare Portal crest"
              width={64}
              height={64}
              className="w-16 h-16 object-contain shrink-0 select-none"
            />
            <div>
              <h1 className="font-editorial text-3xl xl:text-4xl font-semibold text-white tracking-tight leading-tight">
                Task Force Bruno
              </h1>
              <p className="text-sm text-[#E5C97B] font-medium mt-0.5">
                Wildcat Welfare Portal
              </p>
            </div>
          </div>

          <p className="text-sm text-white/80 leading-relaxed max-w-sm">
            Official campus animal registry, veterinary health records, and community rescue coordination managed with the CIT-U Medical-Dental Clinic.
          </p>

          <dl className="divide-y divide-white/12 border-y border-white/12 text-sm">
            <div className="py-3.5 flex items-baseline justify-between gap-4">
              <dt className="font-medium text-white">Collar QR Passports</dt>
              <dd className="text-xs text-white/65 text-right">Instant campus pet lookup</dd>
            </div>
            <div className="py-3.5 flex items-baseline justify-between gap-4">
              <dt className="font-medium text-white">Clinical &amp; RA 9482 Logs</dt>
              <dd className="text-xs text-white/65 text-right">Rabies immunity &amp; TNR records</dd>
            </div>
            <div className="py-3.5 flex items-baseline justify-between gap-4">
              <dt className="font-medium text-white">Adoption &amp; Sightings</dt>
              <dd className="text-xs text-white/65 text-right">Campus rehoming &amp; triage</dd>
            </div>
          </dl>
        </div>

        <div className="text-xs text-white/55">
          CIT-U Medical-Dental Clinic · Emergency Hotline{' '}
          <span className="font-mono text-white/75">(032) 261-7741</span>
        </div>
      </aside>

      {/* Mobile Compact Header */}
      <header className="lg:hidden bg-[#580B15] dark:bg-[#141113] text-white px-4 py-3.5 border-b border-black/15 dark:border-[#24242C] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/logo.png"
            alt="Wildcat Welfare Portal crest"
            width={40}
            height={40}
            className="w-10 h-10 object-contain shrink-0 select-none"
          />
          <div className="min-w-0">
            <h1 className="font-editorial text-lg font-semibold tracking-tight leading-tight truncate">
              Task Force Bruno
            </h1>
            <p className="text-xs text-white/70 truncate">CIT-U Wildcat Welfare Portal</p>
          </div>
        </div>
        <ThemeToggle variant="on-maroon" />
      </header>

      {/* Interactive Sign-In Column */}
      <div className="flex-1 relative flex items-center justify-center px-4 py-8 sm:p-8 lg:p-12">
        <div className="hidden lg:block absolute top-6 right-6 z-20">
          <ThemeToggle variant="compact" />
        </div>

        <div className="w-full max-w-[420px]">
          <div className="bg-white dark:bg-[#16161B] p-6 sm:p-8 rounded-xl border border-[#E5E1D8] dark:border-[#272730]">
            <div className="mb-6">
              <h2 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
                {authMode === 'forgot'
                  ? 'Reset Password'
                  : authMode === 'reset'
                  ? 'Choose New Password'
                  : 'Sign In'}
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1 leading-relaxed">
                {authMode === 'forgot' ? (
                  'Enter your @cit.edu email to receive a password reset link.'
                ) : authMode === 'reset' ? (
                  'Create a new strong password for your CIT-U account.'
                ) : (
                  <>
                    Use your institutional{' '}
                    <span className="font-medium text-zinc-800 dark:text-zinc-200">@cit.edu</span> account.
                  </>
                )}
              </p>
            </div>

            {showScanner && (
              <Suspense fallback={null}>
                <CollarQRScanner
                  onClose={() => setShowScanner(false)}
                  onScanSuccess={(scannedId) => {
                    setShowScanner(false);
                    if (onScanCollar) onScanCollar(scannedId);
                  }}
                />
              </Suspense>
            )}

            {message.text && (
              <div
                role="alert"
                className={`p-3.5 rounded-lg text-xs mb-5 font-medium border space-y-2 ${
                  message.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border-rose-200'
                }`}
              >
                <p className="leading-relaxed">{message.text}</p>
                {message.type === 'error' &&
                  /verif|confirm/i.test(message.text) &&
                  (formData.email || '').trim().toLowerCase().endsWith('@cit.edu') && (
                    <button
                      type="button"
                      disabled={resendingVerify}
                      onClick={handleResendVerification}
                      className="inline-flex items-center px-3 py-1.5 rounded-md bg-[#6B0F1A] hover:bg-[#520B13] disabled:opacity-60 text-white text-xs font-medium transition-colors"
                    >
                      {resendingVerify ? 'Sending…' : 'Resend Verification Email'}
                    </button>
                  )}
              </div>
            )}

            {authMode === 'forgot' ? (
              <form onSubmit={handleForgotSubmit} className="space-y-4">
                <div>
                  <label htmlFor="forgot-email" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Institutional Email
                  </label>
                  <input
                    id="forgot-email"
                    type="email"
                    autoComplete="email"
                    spellCheck={false}
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    onFocus={handleInputFocus}
                    required
                    placeholder="name@cit.edu"
                    disabled={isLoading}
                    className={inputClass}
                  />
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full h-11 bg-[#6B0F1A] hover:bg-[#520B13] disabled:opacity-60 text-white font-semibold rounded-lg text-sm transition-colors flex items-center justify-center gap-2"
                >
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                  <span>{isLoading ? 'Sending Reset Link…' : 'Send Reset Link'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMessage({ type: '', text: '' });
                    setAuthMode('login');
                  }}
                  className="w-full py-2 text-xs font-medium text-zinc-600 hover:text-zinc-900 inline-flex items-center justify-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Back to Sign In</span>
                </button>
              </form>
            ) : authMode === 'reset' ? (
              <form onSubmit={handleResetSubmit} className="space-y-4">
                <div>
                  <label htmlFor="new-password" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      id="new-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      onFocus={handleInputFocus}
                      required
                      placeholder="At least 8 characters with letters & numbers"
                      disabled={isLoading}
                      className={`${inputClass} pr-11`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-zinc-500 hover:text-zinc-800 rounded-md transition-colors"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-xs">
                    <span className={`inline-flex items-center gap-1 ${newPassword.length >= 8 ? 'text-emerald-700 font-medium' : 'text-zinc-500'}`}>
                      <Check className="w-3 h-3" aria-hidden="true" /> 8+ characters
                    </span>
                    <span className={`inline-flex items-center gap-1 ${/[A-Za-z]/.test(newPassword) ? 'text-emerald-700 font-medium' : 'text-zinc-500'}`}>
                      <Check className="w-3 h-3" aria-hidden="true" /> Letter
                    </span>
                    <span className={`inline-flex items-center gap-1 ${/\d/.test(newPassword) ? 'text-emerald-700 font-medium' : 'text-zinc-500'}`}>
                      <Check className="w-3 h-3" aria-hidden="true" /> Number
                    </span>
                  </div>
                </div>

                <div>
                  <label htmlFor="confirm-new-password" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Confirm New Password
                  </label>
                  <input
                    id="confirm-new-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    onFocus={handleInputFocus}
                    required
                    placeholder="Re-enter your new password"
                    disabled={isLoading}
                    className={inputClass}
                  />
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full h-11 bg-[#6B0F1A] hover:bg-[#520B13] disabled:opacity-60 text-white font-semibold rounded-lg text-sm transition-colors"
                >
                  {isLoading ? 'Updating Password…' : 'Update Password'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMessage({ type: '', text: '' });
                    setAuthMode('login');
                    if (onClearRecovery) onClearRecovery();
                  }}
                  className="w-full py-2 text-xs font-medium text-zinc-600 hover:text-zinc-900 inline-flex items-center justify-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Cancel &amp; Return to Sign In</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="login-email" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Institutional Email
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    name="email"
                    autoComplete="email"
                    spellCheck={false}
                    value={formData.email}
                    onChange={handleChange}
                    onFocus={handleInputFocus}
                    required
                    placeholder="name@cit.edu"
                    disabled={isLoading}
                    className={inputClass}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="login-password" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setMessage({ type: '', text: '' });
                        setForgotEmail(formData.email || '');
                        setAuthMode('forgot');
                      }}
                      className="text-xs font-medium text-[#6B0F1A] dark:text-[#DFBE6F] hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      name="password"
                      autoComplete="current-password"
                      value={formData.password}
                      onChange={handleChange}
                      onFocus={handleInputFocus}
                      required
                      placeholder="Enter your password"
                      disabled={isLoading}
                      className={`${inputClass} pr-11`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-zinc-500 hover:text-zinc-800 rounded-md transition-colors"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full h-11 bg-[#6B0F1A] hover:bg-[#520B13] disabled:opacity-60 text-white font-semibold rounded-lg text-sm transition-colors flex items-center justify-center gap-2 mt-2"
                >
                  {isLoading ? (
                    <>
                      <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Signing in…</span>
                    </>
                  ) : (
                    <span>Sign In</span>
                  )}
                </button>
              </form>
            )}

            <div className="text-center mt-6 pt-5 border-t border-[#E5E1D8] dark:border-[#272730]">
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                New to the portal?{' '}
                <button
                  type="button"
                  onClick={togglePage}
                  className="text-[#6B0F1A] dark:text-[#DFBE6F] font-semibold hover:underline"
                >
                  Create an account
                </button>
              </p>
            </div>
          </div>

          {/* Public Collar QR Quick Action (outside main card — no nested boxes) */}
          {authMode === 'login' && (
            <div className="mt-4 px-4 py-3.5 rounded-xl bg-white dark:bg-[#16161B] border border-[#E5E1D8] dark:border-[#272730] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Found a campus pet?
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Look up its collar tag without signing in.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowScanner(true)}
                className="h-9 px-3.5 rounded-lg border border-[#D4CEC3] dark:border-[#363642] bg-[#F7F6F3] dark:bg-[#1E1E25] hover:bg-[#EFECE5] dark:hover:bg-[#272730] text-zinc-900 dark:text-zinc-100 text-xs font-semibold transition-colors inline-flex items-center gap-1.5 shrink-0"
              >
                <QrCode className="w-3.5 h-3.5 text-[#6B0F1A] dark:text-[#DFBE6F]" aria-hidden="true" />
                <span>Scan Tag</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
