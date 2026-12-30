import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Lock,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { FormField, INPUT_CLASS } from './ui/DesignSystem';

export type InvitationState = 'valid' | 'expired' | 'invalid';

interface AcceptInvitationViewProps {
  invitedEmail?: string;
  invitedRole?: string;
  invitedBy?: string;
  organizationName?: string;
  initialState?: InvitationState;
  onAcceptInvitation: (payload: { email: string; fullName: string }) => void;
  onGoToLogin: () => void;
}

interface FormErrors {
  fullName?: string;
  password?: string;
  confirmPassword?: string;
  form?: string;
}

const INVITE_PREVIEW_STATES: { id: InvitationState; label: string }[] = [
  { id: 'valid', label: 'Valid' },
  { id: 'expired', label: 'Expired' },
  { id: 'invalid', label: 'Invalid' },
];

export function AcceptInvitationView({
  invitedEmail = 'new.member@opengrc.example',
  invitedRole = 'Project Manager',
  invitedBy = 'Elena Vance',
  organizationName = 'OpenGRC Demo Workspace',
  initialState = 'valid',
  onAcceptInvitation,
  onGoToLogin,
}: AcceptInvitationViewProps) {
  const [inviteState, setInviteState] = useState<InvitationState>(initialState);
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isAccepted, setIsAccepted] = useState(false);

  const passwordRules = useMemo(
    () => [
      { id: 'len', label: '8+ characters', met: password.length >= 8 },
      { id: 'letter', label: 'Letter', met: /[A-Za-z]/.test(password) },
      { id: 'num', label: 'Number', met: /\d/.test(password) },
    ],
    [password],
  );

  const allRulesMet = passwordRules.every((rule) => rule.met);

  const handleStateSwitch = (next: InvitationState) => {
    setInviteState(next);
    setIsAccepted(false);
    setErrors({});
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (inviteState !== 'valid') return;

    const trimmedName = fullName.trim();
    const nextErrors: FormErrors = {};

    if (!trimmedName) {
      nextErrors.fullName = 'Enter your full name to finish setup.';
    } else if (trimmedName.length < 2) {
      nextErrors.fullName = 'Full name must be at least 2 characters.';
    }

    if (!password) {
      nextErrors.password = 'Create a password for your account.';
    } else if (!allRulesMet) {
      nextErrors.password = 'Use at least 8 characters including a letter and a number.';
    }

    if (!confirmPassword) {
      nextErrors.confirmPassword = 'Confirm your password to continue.';
    } else if (confirmPassword !== password) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }

    if (Object.keys(nextErrors).length > 0) {
      nextErrors.form = 'Please review the highlighted fields and try again.';
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setIsAccepted(true);
    onAcceptInvitation({ email: invitedEmail, fullName: trimmedName });
  };

  return (
    <div className="flex min-h-[100dvh] w-full items-center justify-center bg-[#F4F6F5] px-4 py-6 text-[#141F1A] sm:px-6 lg:py-4">
      <div className="animate-panel-enter w-full max-w-[780px]">
        <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-[#E5EAE7] bg-white shadow-[var(--shadow-panel)] lg:grid-cols-12">
          {/* Left Context Panel — mirrors LoginView calm hierarchy */}
          <aside className="order-2 flex flex-col justify-between border-t border-[#ECEFED] bg-[#F8FAF9] px-6 py-5 sm:px-7 sm:py-6 lg:order-1 lg:col-span-5 lg:border-r lg:border-t-0 lg:px-7 lg:py-7">
            <div>
              <div className="hidden lg:block">
                <BrandLogo />
              </div>

              <div className="lg:mt-7">
                <h2 className="text-[16.5px] font-semibold leading-snug tracking-[-0.015em] text-[#141F1A]">
                  {organizationName}
                </h2>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#5C6B64]">
                  You have been invited by <span className="font-medium text-[#2A3831]">{invitedBy}</span> to join as{' '}
                  <span className="font-medium text-[#2A3831]">{invitedRole}</span>.
                </p>
              </div>

              <ul className="mt-4 space-y-2 lg:mt-5">
                {[
                  'Invitation-only organization access',
                  'Pre-assigned role and project scope',
                  'No public account registration',
                ].map((point) => (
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
            </div>

            {/* Subtle prototype state preview switcher */}
            <div className="mt-6 border-t border-[#E5EAE7] pt-3.5 lg:mt-7 lg:pt-3">
              <p className="text-[11px] font-medium text-[#6C7B74]">
                Preview invitation state
              </p>
              <div
                role="group"
                aria-label="Preview invitation state"
                className="mt-2 inline-flex flex-wrap gap-0.5 rounded-lg border border-[#E2E8E5] bg-white p-0.5"
              >
                {INVITE_PREVIEW_STATES.map((state) => {
                  const isActive = inviteState === state.id;
                  return (
                    <button
                      key={state.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => handleStateSwitch(state.id)}
                      className={`rounded-md px-2.5 py-1 text-[11.5px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#118253] ${
                        isActive
                          ? 'bg-[#118253] text-white'
                          : 'text-[#5C6B64] hover:bg-[#F3F6F4] hover:text-[#141F1A]'
                      }`}
                    >
                      {state.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>

          {/* Right Form / State Column */}
          <main className="order-1 flex flex-col justify-center px-6 py-6 sm:px-8 sm:py-7 lg:order-2 lg:col-span-7 lg:px-8 lg:py-6">
            {/* Brand mark shown on mobile & tablet */}
            <div className="mb-5 lg:hidden">
              <BrandLogo />
            </div>

            {inviteState === 'expired' ? (
              <div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FEF6E7] text-[#B54708]">
                  <Clock className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
                </div>
                <h1 className="mt-4 text-[21px] font-bold tracking-[-0.025em] text-[#141F1A] sm:text-[22px]">
                  Invitation expired
                </h1>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[#5C6B64]">
                  This invitation link for{' '}
                  <span className="font-mono text-[12px] font-medium text-[#2A3831]">
                    {invitedEmail}
                  </span>{' '}
                  is no longer active. Contact your workspace administrator ({invitedBy}) to request a new invitation.
                </p>
                <div className="mt-5 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onGoToLogin}
                    className="inline-flex h-10 items-center justify-center rounded-xl bg-[#118253] px-5 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#0C6842] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253]"
                  >
                    Go to Sign In
                  </button>
                </div>
                <p className="mt-4 flex items-center gap-1.5 text-[11.5px] leading-snug text-[#6C7B74]">
                  <Lock className="h-3 w-3 shrink-0 text-[#118253]" strokeWidth={2.2} aria-hidden="true" />
                  <span>UI prototype preview — expired link state is simulated locally.</span>
                </p>
              </div>
            ) : inviteState === 'invalid' ? (
              <div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FEF3F2] text-[#B42318]">
                  <AlertTriangle className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
                </div>
                <h1 className="mt-4 text-[21px] font-bold tracking-[-0.025em] text-[#141F1A] sm:text-[22px]">
                  Invalid invitation
                </h1>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[#5C6B64]">
                  We could not validate this invitation link. It may have been revoked, already accepted, or copied incorrectly.
                </p>
                <div className="mt-5 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onGoToLogin}
                    className="inline-flex h-10 items-center justify-center rounded-xl bg-[#118253] px-5 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#0C6842] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253]"
                  >
                    Go to Sign In
                  </button>
                </div>
                <p className="mt-4 flex items-center gap-1.5 text-[11.5px] leading-snug text-[#6C7B74]">
                  <Lock className="h-3 w-3 shrink-0 text-[#118253]" strokeWidth={2.2} aria-hidden="true" />
                  <span>UI prototype preview — invalid link state is simulated locally.</span>
                </p>
              </div>
            ) : isAccepted ? (
              <div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ECF7F1] text-[#118253]">
                  <CheckCircle2 className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
                </div>
                <h1 className="mt-4 text-[21px] font-bold tracking-[-0.025em] text-[#141F1A] sm:text-[22px]">
                  Invitation preview accepted
                </h1>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[#5C6B64]">
                  Setup preview completed for{' '}
                  <span className="font-medium text-[#2A3831]">{fullName.trim()}</span> (
                  <span className="font-mono text-[12px]">{invitedEmail}</span>). No real account was created in this frontend prototype.
                </p>
                <div className="mt-5 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onGoToLogin}
                    className="inline-flex h-10 items-center justify-center rounded-xl bg-[#118253] px-5 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#0C6842] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253]"
                  >
                    Continue to Sign In
                  </button>
                </div>
              </div>
            ) : (
              <>
                <header>
                  <h1 className="text-[21px] font-bold tracking-[-0.025em] text-[#141F1A] sm:text-[22px]">
                    Accept Your Invitation
                  </h1>
                  <p className="mt-1 text-[13px] text-[#5C6B64]">
                    Complete your details to finish setting up your invited workspace access.
                  </p>
                </header>

                <form
                  noValidate
                  onSubmit={handleSubmit}
                  className="mt-4 space-y-3"
                  aria-label="Accept invitation form"
                >
                  {errors.form && (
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

                  <FormField id="invite-email" label="Email address">
                    <input
                      id="invite-email"
                      type="email"
                      value={invitedEmail}
                      readOnly
                      aria-readonly="true"
                      className="h-10 w-full cursor-not-allowed rounded-xl border border-[#E5EAE7] bg-[#F3F6F4] px-3.5 font-mono text-[12.5px] text-[#52615A] focus:outline-none"
                    />
                  </FormField>

                  <FormField
                    id="invite-full-name"
                    label="Full name"
                    error={errors.fullName}
                  >
                    <input
                      id="invite-full-name"
                      type="text"
                      autoComplete="name"
                      required
                      value={fullName}
                      aria-invalid={Boolean(errors.fullName)}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        if (errors.fullName || errors.form) {
                          setErrors((prev) => ({
                            ...prev,
                            fullName: undefined,
                            form: undefined,
                          }));
                        }
                      }}
                      placeholder="Enter your full name"
                      className={`${INPUT_CLASS} ${
                        errors.fullName
                          ? 'border-[#F04438] bg-[#FFFBFB] focus:border-[#B42318]'
                          : ''
                      }`}
                    />
                  </FormField>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <FormField
                      id="invite-password"
                      label="Create password"
                      error={errors.password}
                    >
                      <div className="relative">
                        <input
                          id="invite-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          value={password}
                          aria-invalid={Boolean(errors.password)}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (errors.password || errors.confirmPassword || errors.form) {
                              setErrors((prev) => ({
                                ...prev,
                                password: undefined,
                                form: undefined,
                              }));
                            }
                          }}
                          placeholder="Min. 8 characters"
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

                    <FormField
                      id="invite-confirm-password"
                      label="Confirm password"
                      error={errors.confirmPassword}
                    >
                      <div className="relative">
                        <input
                          id="invite-confirm-password"
                          type={showConfirmPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          value={confirmPassword}
                          aria-invalid={Boolean(errors.confirmPassword)}
                          onChange={(e) => {
                            setConfirmPassword(e.target.value);
                            if (errors.confirmPassword || errors.form) {
                              setErrors((prev) => ({
                                ...prev,
                                confirmPassword: undefined,
                                form: undefined,
                              }));
                            }
                          }}
                          placeholder="Re-enter password"
                          className={`${INPUT_CLASS} pr-10 ${
                            errors.confirmPassword
                              ? 'border-[#F04438] bg-[#FFFBFB] focus:border-[#B42318]'
                              : ''
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((prev) => !prev)}
                          aria-label={
                            showConfirmPassword
                              ? 'Hide confirm password'
                              : 'Show confirm password'
                          }
                          aria-pressed={showConfirmPassword}
                          className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#5C6B64] transition-colors hover:bg-[#EDF2EF] hover:text-[#141F1A] focus-visible:outline-2 focus-visible:outline-[#118253]"
                        >
                          {showConfirmPassword ? (
                            <EyeOff className="h-4 w-4" strokeWidth={1.9} />
                          ) : (
                            <Eye className="h-4 w-4" strokeWidth={1.9} />
                          )}
                        </button>
                      </div>
                    </FormField>
                  </div>

                  {/* Compact live password requirements */}
                  <ul
                    aria-label="Password requirements"
                    className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px]"
                  >
                    {passwordRules.map((rule) => (
                      <li
                        key={rule.id}
                        className={`inline-flex items-center gap-1 ${
                          rule.met ? 'font-medium text-[#118253]' : 'text-[#6C7B74]'
                        }`}
                      >
                        <Check
                          className={`h-3 w-3 shrink-0 ${
                            rule.met ? 'text-[#118253]' : 'text-[#B4C1BA]'
                          }`}
                          strokeWidth={2.5}
                          aria-hidden="true"
                        />
                        <span>{rule.label}</span>
                      </li>
                    ))}
                  </ul>

                  <button
                    type="submit"
                    className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-[#118253] px-4 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#0C6842] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#118253]"
                  >
                    Accept Invitation
                  </button>
                </form>

                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px] leading-snug text-[#6C7B74]">
                  <span className="inline-flex items-center gap-1.5">
                    <Lock
                      className="h-3 w-3 shrink-0 text-[#118253]"
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                    <span>UI prototype — no real account creation or API calls.</span>
                  </span>
                  <button
                    type="button"
                    onClick={onGoToLogin}
                    className="font-semibold text-[#118253] hover:text-[#0C6842] hover:underline focus-visible:outline-2 focus-visible:outline-[#118253]"
                  >
                    Already active? Sign In
                  </button>
                </div>
              </>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
