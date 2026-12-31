import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Lock,
  RotateCcw,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { FormField, INPUT_CLASS } from './ui/DesignSystem';

interface LoginViewProps {
  onSignIn: (payload: { email: string; rememberMe: boolean }) => void;
  defaultEmail?: string;
}

interface LoginErrors {
  email?: string;
  password?: string;
  form?: string;
}

type AuthPanelMode = 'sign-in' | 'forgot-password';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const DEMO_LOGIN_EMAIL = 'admin@opengrc.demo';
export const DEMO_LOGIN_PASSWORD = 'Demo@123';

const DEMO_MAX_FAILED_ATTEMPTS = 5;
const DEMO_LOCKOUT_WINDOW_MS = 15 * 60 * 1000;
const DEMO_LOCKOUT_DURATION_MS = 15 * 60 * 1000;

function formatLockoutCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

const WORKSPACE_POINTS = [
  'Invitation-only organization access',
  'Role-scoped projects, risks, and controls',
  'Traceable testing and evidence reviews',
];

export function LoginView({ onSignIn, defaultEmail = '' }: LoginViewProps) {
  const [mode, setMode] = useState<AuthPanelMode>('sign-in');
  const [email, setEmail] = useState(defaultEmail);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [errors, setErrors] = useState<LoginErrors>({});

  // Frontend-only demo lockout preview (in-memory only, never persisted)
  const [failedAttemptTimestamps, setFailedAttemptTimestamps] = useState<number[]>([]);
  const [lockoutUntil, setLockoutUntil] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Forgot-password panel state (frontend prototype only)
  const [resetEmail, setResetEmail] = useState(defaultEmail);
  const [resetError, setResetError] = useState<string | undefined>(undefined);
  const [resetSubmitted, setResetSubmitted] = useState(false);

  const lockoutRemainingMs = lockoutUntil ? Math.max(0, lockoutUntil - nowMs) : 0;
  const isLockedOut = lockoutRemainingMs > 0;

  useEffect(() => {
    if (!lockoutUntil) return;
    const tick = () => {
      const current = Date.now();
      setNowMs(current);
      if (current >= lockoutUntil) {
        setLockoutUntil(null);
        setFailedAttemptTimestamps([]);
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [lockoutUntil]);

  const handleResetDemoLockout = () => {
    setLockoutUntil(null);
    setFailedAttemptTimestamps([]);
    setErrors({});
  };

  const handleSignInSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (isLockedOut) return;
    const trimmedEmail = email.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
    const cleanedPassword = password.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
    const nextErrors: LoginErrors = {};

    if (!trimmedEmail) {
      nextErrors.email = 'Enter your invited work email address.';
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      nextErrors.email = 'Enter a valid email address (for example, name@company.com).';
    }

    if (!cleanedPassword) {
      nextErrors.password = 'Enter your password to continue.';
    } else if (cleanedPassword.length < 6) {
      nextErrors.password = 'Password must be at least 6 characters.';
    }

    if (Object.keys(nextErrors).length > 0) {
      nextErrors.form = 'Please review the highlighted fields and try again.';
      setErrors(nextErrors);
      return;
    }

    if (
      trimmedEmail.toLowerCase() !== DEMO_LOGIN_EMAIL.toLowerCase() ||
      cleanedPassword !== DEMO_LOGIN_PASSWORD
    ) {
      const current = Date.now();
      const recentAttempts = [
        ...failedAttemptTimestamps.filter((ts) => current - ts < DEMO_LOCKOUT_WINDOW_MS),
        current,
      ];
      setFailedAttemptTimestamps(recentAttempts);
      setNowMs(current);

      if (recentAttempts.length >= DEMO_MAX_FAILED_ATTEMPTS) {
        setLockoutUntil(current + DEMO_LOCKOUT_DURATION_MS);
        setErrors({});
        return;
      }

      const remaining = DEMO_MAX_FAILED_ATTEMPTS - recentAttempts.length;
      setErrors({
        form: `Demo login only. Use ${DEMO_LOGIN_EMAIL} / ${DEMO_LOGIN_PASSWORD}. (${remaining} ${
          remaining === 1 ? 'attempt' : 'attempts'
        } remaining before 15-minute demo lockout.)`,
      });
      return;
    }

    setFailedAttemptTimestamps([]);
    setLockoutUntil(null);
    setErrors({});
    onSignIn({ email: trimmedEmail, rememberMe });
  };

  const handleFillDemoCredentials = () => {
    setEmail(DEMO_LOGIN_EMAIL);
    setPassword(DEMO_LOGIN_PASSWORD);
    setErrors({});
  };

  const handleResetSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = resetEmail.trim();
    if (!trimmed) {
      setResetError('Enter your invited work email address.');
      return;
    }
    if (!EMAIL_PATTERN.test(trimmed)) {
      setResetError('Enter a valid email address.');
      return;
    }
    setResetError(undefined);
    setResetSubmitted(true);
  };

  const openForgotPassword = () => {
    setResetEmail(email.trim() || defaultEmail);
    setResetError(undefined);
    setResetSubmitted(false);
    setErrors({});
    setMode('forgot-password');
  };

  const backToSignIn = () => {
    setResetError(undefined);
    setResetSubmitted(false);
    setMode('sign-in');
  };

  return (
    <div className="flex min-h-[100dvh] w-full items-center justify-center bg-[#F4F6F5] px-4 py-6 text-[#141F1A] sm:px-6 lg:py-4">
      <div className="animate-panel-enter w-full max-w-[780px]">
        <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-[var(--shadow-panel)] lg:grid-cols-12">
          {/* Left Context Panel — quiet, borderless hierarchy */}
          <aside className="order-2 flex flex-col justify-between border-t border-[#ECEFED] bg-[#F8FAF9] px-6 py-5 sm:px-7 sm:py-6 lg:order-1 lg:col-span-5 lg:border-r lg:border-t-0 lg:px-7 lg:py-7">
            <div>
              <div className="hidden lg:block">
                <BrandLogo />
              </div>

              <div className="lg:mt-5">
                <h2 className="text-[16.5px] font-semibold leading-snug tracking-[-0.015em] text-[#141F1A]">
                  Governance, risk &amp; compliance workspace
                </h2>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#5C6B64]">
                  Centralized controls, audits, and remediation for invited teams.
                </p>
              </div>

              <ul className="mt-4 space-y-2 lg:mt-4">
                {WORKSPACE_POINTS.map((point) => (
                  <li
                    key={point}
                    className="flex items-center gap-2 text-[12.5px] text-[#37463F]"
                  >
                    <Check
                      className="h-3.5 w-3.5 shrink-0 text-[#118253]"
                      strokeWidth={2.4}
                      aria-hidden="true"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-4 border-t border-[#E5EAE7] pt-3.5 lg:mt-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5C6B64]">
                    Demo credentials
                  </p>
                  {mode === 'sign-in' && !isLockedOut && (
                    <button
                      type="button"
                      onClick={handleFillDemoCredentials}
                      className="rounded text-[11.5px] font-semibold text-[#118253] transition-colors hover:text-[#0C6842] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253]"
                    >
                      Fill
                    </button>
                  )}
                </div>
                <dl className="mt-1.5 space-y-1 text-[12px]">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                    <dt className="text-[#6C7B74]">Email</dt>
                    <dd className="break-all font-mono text-[11.5px] font-medium text-[#141F1A]">
                      {DEMO_LOGIN_EMAIL}
                    </dd>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                    <dt className="text-[#6C7B74]">Password</dt>
                    <dd className="break-all font-mono text-[11.5px] font-medium text-[#141F1A]">
                      {DEMO_LOGIN_PASSWORD}
                    </dd>
                  </div>
                </dl>
                <p className="mt-1.5 text-[11px] leading-snug text-[#6C7B74]">
                  Preview only — simulated login, not real auth.
                </p>
              </div>
            </div>

            <p className="mt-4 text-[11.5px] leading-snug text-[#6C7B74] lg:mt-5">
              Public registration is disabled. Contact your administrator for workspace access.
            </p>
          </aside>

          {/* Right Form Panel */}
          <main className="order-1 flex flex-col justify-center px-6 py-6 sm:px-8 sm:py-7 lg:order-2 lg:col-span-7 lg:px-8 lg:py-7">
            {/* Brand mark shown on mobile & tablet */}
            <div className="mb-5 lg:hidden">
              <BrandLogo />
            </div>

            {mode === 'sign-in' ? (
              <>
                <header>
                  <h1 className="text-[21px] font-bold tracking-[-0.025em] text-[#141F1A] sm:text-[22px]">
                    Welcome back
                  </h1>
                  <p className="mt-1 text-[13px] text-[#5C6B64]">
                    Sign in with your invited work email to continue.
                  </p>
                </header>

                <form
                  noValidate
                  onSubmit={handleSignInSubmit}
                  className="mt-5 space-y-3.5"
                  aria-label="Sign in form"
                >
                  {isLockedOut && (
                    <div
                      role="alert"
                      aria-live="polite"
                      className="animate-section-expand space-y-2.5 rounded-xl border border-[#F2CF8C] bg-[#FEF7E8] p-3.5 text-[12px] leading-snug text-[#7A4904]"
                    >
                      <div className="flex items-start gap-2">
                        <Clock
                          className="mt-0.5 h-4 w-4 shrink-0 text-[#9A5B06]"
                          strokeWidth={2.1}
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-[#5F3802]">
                            Account temporarily locked (demo state)
                          </p>
                          <p className="mt-0.5">
                            5 failed sign-in attempts occurred within 15 minutes. Login is temporarily unavailable for{' '}
                            <span className="font-mono font-semibold text-[#5F3802] tabular-nums">
                              {formatLockoutCountdown(lockoutRemainingMs)}
                            </span>
                            .
                          </p>
                          <p className="mt-1 text-[11px] text-[#8E5B13]">
                            UI demonstration only — no real authentication or security lockout is enforced.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleResetDemoLockout}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5C17A] bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-[#5F3802] transition-colors hover:bg-[#FDF0D5] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#9A5B06]"
                      >
                        <RotateCcw className="h-3 w-3" strokeWidth={2.2} />
                        <span>Reset demo lockout</span>
                      </button>
                    </div>
                  )}

                  {!isLockedOut && errors.form && (
                    <div
                      role="alert"
                      aria-live="polite"
                      className="flex items-center gap-2 rounded-xl border border-[#FECDCA] bg-[#FEF3F2] px-3 py-2 text-[12px] font-medium text-[#B42318]"
                    >
                      <AlertCircle
                        className="h-3.5 w-3.5 shrink-0"
                        strokeWidth={2.1}
                        aria-hidden="true"
                      />
                      <span>{errors.form}</span>
                    </div>
                  )}

                  <FormField
                    id="login-email"
                    label="Email address"
                    error={errors.email}
                  >
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      required
                      disabled={isLockedOut}
                      value={email}
                      aria-invalid={Boolean(errors.email)}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (errors.email || errors.form) {
                          setErrors((prev) => ({
                            ...prev,
                            email: undefined,
                            form: undefined,
                          }));
                        }
                      }}
                      placeholder="name@company.com"
                      className={`${INPUT_CLASS} ${
                        errors.email
                          ? 'border-[#F04438] bg-[#FFFBFB] focus:border-[#B42318]'
                          : ''
                      }`}
                    />
                  </FormField>

                  <FormField
                    id="login-password"
                    label="Password"
                    error={errors.password}
                  >
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        required
                        disabled={isLockedOut}
                        value={password}
                        aria-invalid={Boolean(errors.password)}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (errors.password || errors.form) {
                            setErrors((prev) => ({
                              ...prev,
                              password: undefined,
                              form: undefined,
                            }));
                          }
                        }}
                        placeholder="Enter your password"
                        className={`${INPUT_CLASS} pr-10 ${
                          errors.password
                            ? 'border-[#F04438] bg-[#FFFBFB] focus:border-[#B42318]'
                            : ''
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        aria-pressed={showPassword}
                        className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#5C6B64] transition-colors hover:bg-[#EDF2EF] hover:text-[#141F1A] focus-visible:outline-2 focus-visible:outline-[#118253]"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" strokeWidth={1.9} />
                        ) : (
                          <Eye className="h-4 w-4" strokeWidth={1.9} />
                        )}
                      </button>
                    </div>
                  </FormField>

                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="login-remember"
                      className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] text-[#37463F]"
                    >
                      <input
                        id="login-remember"
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-[#C5D0CA] accent-[#118253] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253]"
                      />
                      <span>Remember me</span>
                    </label>

                    <button
                      type="button"
                      onClick={openForgotPassword}
                      className="rounded text-[12.5px] font-semibold text-[#118253] transition-colors hover:text-[#0C6842] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253]"
                    >
                      Forgot password?
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={isLockedOut}
                    className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-[#118253] px-4 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#0C6842] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253] disabled:cursor-not-allowed disabled:bg-[#9FB5AA]"
                  >
                    {isLockedOut
                      ? `Locked (${formatLockoutCountdown(lockoutRemainingMs)})`
                      : 'Sign In'}
                  </button>
                </form>

                <p className="mt-4 flex items-center gap-1.5 text-[11.5px] leading-snug text-[#6C7B74]">
                  <Lock
                    className="h-3 w-3 shrink-0 text-[#118253]"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                  <span>
                    Authorized access only. UI prototype — no real authentication or API verification.
                  </span>
                </p>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={backToSignIn}
                  className="mb-3.5 inline-flex w-fit items-center gap-1.5 rounded text-[12.5px] font-semibold text-[#5C6B64] transition-colors hover:text-[#118253] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2.2} />
                  <span>Back to sign in</span>
                </button>

                <header>
                  <h1 className="text-[21px] font-bold tracking-[-0.025em] text-[#141F1A] sm:text-[22px]">
                    Reset your password
                  </h1>
                  <p className="mt-1 text-[13px] text-[#5C6B64]">
                    Enter your invited work email to preview the recovery flow.
                  </p>
                </header>

                {resetSubmitted ? (
                  <div className="mt-5 space-y-4">
                    <div
                      role="status"
                      className="flex items-start gap-2.5 rounded-xl border border-[#BCE5CC] bg-[#ECF7F1] p-3.5 text-[12.5px] leading-relaxed text-[#141F1A]"
                    >
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#118253]"
                        strokeWidth={2.2}
                        aria-hidden="true"
                      />
                      <div>
                        <p className="font-semibold">Reset preview submitted</p>
                        <p className="mt-0.5 text-[#2A3831]">
                          Simulated request for{' '}
                          <span className="font-mono text-[12px] font-medium">
                            {resetEmail.trim()}
                          </span>
                          . No email was sent in this prototype.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={backToSignIn}
                      className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-[#118253] px-4 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#0C6842] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253]"
                    >
                      Return to Sign In
                    </button>
                  </div>
                ) : (
                  <form
                    noValidate
                    onSubmit={handleResetSubmit}
                    className="mt-5 space-y-3.5"
                    aria-label="Password reset request form"
                  >
                    <FormField
                      id="reset-email"
                      label="Work email address"
                      error={resetError}
                    >
                      <input
                        id="reset-email"
                        type="email"
                        autoComplete="email"
                        required
                        value={resetEmail}
                        aria-invalid={Boolean(resetError)}
                        onChange={(e) => {
                          setResetEmail(e.target.value);
                          if (resetError) setResetError(undefined);
                        }}
                        placeholder="name@company.com"
                        className={`${INPUT_CLASS} ${
                          resetError
                            ? 'border-[#F04438] bg-[#FFFBFB] focus:border-[#B42318]'
                            : ''
                        }`}
                      />
                    </FormField>

                    <button
                      type="submit"
                      className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-[#118253] px-4 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#0C6842] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253]"
                    >
                      Request Reset Link
                    </button>
                  </form>
                )}
              </>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
