import { useState } from 'react';
import { Eye, EyeOff, Check } from 'lucide-react';
import ThemeToggle from './ThemeToggle';
import { apiPost } from '../lib/api';
import { EMAIL_PATTERN, ID_PATTERN, formatStudentIdInput } from '../lib/auth';

export default function Register({ togglePage, onRegisterSuccess }) {
  const [formData, setFormData] = useState({
    id: '',
    first_name: '',
    last_name: '',
    email: '',
    password: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [needsEmailConfirm, setNeedsEmailConfirm] = useState(false);
  const [resending, setResending] = useState(false);

  const handleResendVerification = async () => {
    const emailClean = (formData.email || '').trim().toLowerCase();
    if (!EMAIL_PATTERN.test(emailClean) || resending) return;
    setResending(true);
    try {
      const res = await apiPost('/auth/resend-verification/', { email: emailClean }, { auth: false });
      if (res.ok) {
        setMessage({
          type: 'success',
          text: res.data?.message || 'A fresh verification email has been sent to your @cit.edu inbox.',
        });
      } else {
        setMessage({ type: 'error', text: res.error || 'Unable to resend verification email.' });
      }
    } finally {
      setResending(false);
    }
  };

  const handleIdChange = (e) => {
    setFormData((prev) => ({ ...prev, id: formatStudentIdInput(e.target.value) }));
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

  const hasMinLen = formData.password.length >= 8;
  const hasLetter = /[A-Za-z]/.test(formData.password);
  const hasDigit = /\d/.test(formData.password);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage({ type: '', text: '' });
    setNeedsEmailConfirm(false);

    const emailClean = (formData.email || '').trim().toLowerCase();
    const idClean = (formData.id || '').trim();
    const firstNameClean = (formData.first_name || '').trim();
    const lastNameClean = (formData.last_name || '').trim();
    const passwordClean = formData.password || '';

    if (!firstNameClean || !lastNameClean) {
      setMessage({ type: 'error', text: 'Both first name and last name are required.' });
      return;
    }

    if (!idClean || !ID_PATTERN.test(idClean)) {
      setMessage({ type: 'error', text: 'Student or employee ID must follow the format XX-XXXX-XXX.' });
      return;
    }

    if (!EMAIL_PATTERN.test(emailClean)) {
      setMessage({
        type: 'error',
        text: 'Registration is restricted to authorized @cit.edu institutional accounts.',
      });
      return;
    }

    if (!hasMinLen || !hasLetter || !hasDigit) {
      setMessage({
        type: 'error',
        text: 'Password must be at least 8 characters and include both letters and numbers.',
      });
      return;
    }

    setIsLoading(true);
    try {
      const res = await apiPost(
        '/register/',
        {
          id: idClean,
          first_name: firstNameClean,
          last_name: lastNameClean,
          email: emailClean,
          password: passwordClean,
        },
        { auth: false }
      );

      if (res.ok) {
        try {
          localStorage.setItem(
            `tfb_user_profile_${emailClean}`,
            JSON.stringify({
              id: idClean,
              student_id: idClean,
              custom_id: idClean,
              first_name: firstNameClean,
              last_name: lastNameClean,
              full_name: `${firstNameClean} ${lastNameClean}`.trim(),
              email: emailClean,
            })
          );
        } catch {
          // Ignore storage quota errors
        }

        if (res.data?.session && onRegisterSuccess) {
          onRegisterSuccess(res.data.session, res.data.message || `Welcome, ${firstNameClean}.`);
          return;
        }

        setNeedsEmailConfirm(true);
        setMessage({
          type: 'success',
          text:
            res.data?.message ||
            'Account created. Check your @cit.edu inbox to verify your email before signing in.',
        });
        setFormData({ id: '', first_name: '', last_name: '', email: '', password: '' });
      } else {
        setMessage({
          type: 'error',
          text: res.error || 'Could not create your account. Please review your details.',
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
                Community Registration
              </p>
            </div>
          </div>

          <p className="text-sm text-white/80 leading-relaxed max-w-sm">
            Register with your verified <strong className="text-white">@cit.edu</strong> credentials to report campus sightings, apply for adoption, or join feeding patrols.
          </p>

          <dl className="divide-y divide-white/12 border-y border-white/12 text-sm">
            <div className="py-3.5 flex items-baseline justify-between gap-4">
              <dt className="font-medium text-white">Verified Access</dt>
              <dd className="text-xs text-white/65 text-right">Students, faculty &amp; staff</dd>
            </div>
            <div className="py-3.5 flex items-baseline justify-between gap-4">
              <dt className="font-medium text-white">Sighting Alerts</dt>
              <dd className="text-xs text-white/65 text-right">Flag injured or roaming pets</dd>
            </div>
            <div className="py-3.5 flex items-baseline justify-between gap-4">
              <dt className="font-medium text-white">Adoption &amp; Patrols</dt>
              <dd className="text-xs text-white/65 text-right">Track requests in real time</dd>
            </div>
          </dl>
        </div>

        <div className="text-xs text-white/55">
          CIT-U Medical-Dental Clinic · Task Force Bruno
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
            <p className="text-xs text-white/70 truncate">Create Community Account</p>
          </div>
        </div>
        <ThemeToggle variant="on-maroon" />
      </header>

      {/* Registration Form Column */}
      <div className="flex-1 relative flex items-center justify-center px-4 py-8 sm:p-8 lg:p-12">
        <div className="hidden lg:block absolute top-6 right-6 z-20">
          <ThemeToggle variant="compact" />
        </div>

        <div className="w-full max-w-[440px] bg-white dark:bg-[#16161B] p-6 sm:p-8 rounded-xl border border-[#E5E1D8] dark:border-[#272730]">
          <div className="mb-6">
            <h2 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
              Create an Account
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
              Enter your CIT-U student or employee details to get started.
            </p>
          </div>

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
              {needsEmailConfirm && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={togglePage}
                    className="inline-flex items-center px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-md text-xs font-medium transition-colors"
                  >
                    Go to Sign In
                  </button>
                  <button
                    type="button"
                    disabled={resending}
                    onClick={handleResendVerification}
                    className="inline-flex items-center px-3 py-1.5 bg-white hover:bg-emerald-100 disabled:opacity-60 text-emerald-800 border border-emerald-300 rounded-md text-xs font-medium transition-colors"
                  >
                    {resending ? 'Sending…' : 'Resend Link'}
                  </button>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="reg-first" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  First Name
                </label>
                <input
                  id="reg-first"
                  type="text"
                  name="first_name"
                  autoComplete="given-name"
                  value={formData.first_name}
                  onChange={handleChange}
                  onFocus={handleInputFocus}
                  required
                  placeholder="Juan"
                  disabled={isLoading}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="reg-last" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Last Name
                </label>
                <input
                  id="reg-last"
                  type="text"
                  name="last_name"
                  autoComplete="family-name"
                  value={formData.last_name}
                  onChange={handleChange}
                  onFocus={handleInputFocus}
                  required
                  placeholder="Dela Cruz"
                  disabled={isLoading}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="reg-id" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Student / Employee ID
                </label>
                <span className="text-xs text-zinc-500 font-mono">XX-XXXX-XXX</span>
              </div>
              <input
                id="reg-id"
                type="text"
                name="id"
                inputMode="numeric"
                spellCheck={false}
                value={formData.id}
                onChange={handleIdChange}
                onFocus={handleInputFocus}
                required
                placeholder="22-1234-567"
                disabled={isLoading}
                className={`${inputClass} font-mono tracking-wider`}
              />
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Institutional Email
              </label>
              <input
                id="reg-email"
                type="email"
                name="email"
                autoComplete="email"
                spellCheck={false}
                value={formData.email}
                onChange={handleChange}
                onFocus={handleInputFocus}
                required
                placeholder="juan.delacruz@cit.edu"
                disabled={isLoading}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="reg-password" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete="new-password"
                  value={formData.password}
                  onChange={handleChange}
                  onFocus={handleInputFocus}
                  required
                  placeholder="Create a strong password"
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
                <span className={`inline-flex items-center gap-1 ${hasMinLen ? 'text-emerald-700 font-medium' : 'text-zinc-500'}`}>
                  <Check className="w-3 h-3" aria-hidden="true" /> 8+ characters
                </span>
                <span className={`inline-flex items-center gap-1 ${hasLetter ? 'text-emerald-700 font-medium' : 'text-zinc-500'}`}>
                  <Check className="w-3 h-3" aria-hidden="true" /> Letter
                </span>
                <span className={`inline-flex items-center gap-1 ${hasDigit ? 'text-emerald-700 font-medium' : 'text-zinc-500'}`}>
                  <Check className="w-3 h-3" aria-hidden="true" /> Number
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full h-11 bg-[#6B0F1A] hover:bg-[#520B13] disabled:opacity-60 text-white font-semibold rounded-lg text-sm transition-colors mt-2 flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Creating account…</span>
                </>
              ) : (
                <span>Create Account</span>
              )}
            </button>
          </form>

          <div className="text-center mt-6 pt-5 border-t border-[#E5E1D8] dark:border-[#272730]">
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Already have an account?{' '}
              <button
                type="button"
                onClick={togglePage}
                className="text-[#6B0F1A] dark:text-[#DFBE6F] font-semibold hover:underline"
              >
                Sign In
              </button>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
