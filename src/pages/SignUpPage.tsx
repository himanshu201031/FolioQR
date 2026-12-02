import { Check, Eye, EyeOff, Loader2, ShieldCheck, UserPlus } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthLayout } from '../components/auth/AuthLayout.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import type { LiveShowcaseState } from '../lib/oglet/engine.ts';

function isValidEmailFormat(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

export function SignUpPage() {
  const { profile, loading, signInWithGoogle, signUpWithEmail } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focusField, setFocusField] = useState<'name' | 'email' | 'password' | null>(null);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [demoForced, setDemoForced] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [signingUp, setSigningUp] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [authDone, setAuthDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nextPath = searchParams.get('next');
  const nextQuery = nextPath ? `?next=${encodeURIComponent(nextPath)}` : '';

  useEffect(() => {
    if (!loading && profile) {
      if (nextPath && nextPath.startsWith('/')) {
        navigate(nextPath, { replace: true });
      } else {
        navigate(profile.role === 'admin' ? '/admin' : '/dashboard', { replace: true });
      }
    }
  }, [loading, profile, navigate, nextPath]);

  const trimmedEmail = email.trim();
  const emailValid = trimmedEmail.length > 0 && isValidEmailFormat(trimmedEmail);
  const emailFormatError =
    emailTouched && trimmedEmail.length > 0 && !emailValid
      ? 'Hmm, that email looks incomplete (e.g. name@company.com).'
      : null;

  const passwordStrengthPct = Math.min(100, Math.round((password.length / 9) * 100));
  const passwordStrengthLabel =
    password.length === 0
      ? 'Use 8+ characters'
      : password.length < 4
        ? 'Weak'
        : password.length < 8
          ? 'Getting stronger'
          : 'Strong password';

  const liveState = useMemo<LiveShowcaseState | null>(() => {
    if (!hasInteracted) return null;
    return {
      active: true,
      name,
      email,
      passwordLength: password.length,
      focusField,
      emailError: Boolean(emailFormatError),
      emailErrorText: 'Hmm, that email is missing something',
      emailValid,
      loading: signingUp || googleLoading,
      done: authDone,
    };
  }, [
    hasInteracted,
    name,
    email,
    password.length,
    focusField,
    emailFormatError,
    emailValid,
    signingUp,
    googleLoading,
    authDone,
  ]);

  const routeAfterAuth = (role: string) => {
    if (nextPath && nextPath.startsWith('/')) {
      navigate(nextPath, { replace: true });
    } else {
      navigate(role === 'admin' ? '/admin' : '/dashboard', { replace: true });
    }
  };

  const handleEmailSignUp = async (e: FormEvent) => {
    e.preventDefault();
    setHasInteracted(true);
    setDemoForced(false);
    setEmailTouched(true);
    setError(null);

    if (!name.trim()) {
      setError('Please enter your name.');
      return;
    }
    if (!emailValid) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Please choose a password with at least 6 characters.');
      return;
    }

    setSigningUp(true);
    try {
      const synced = await signUpWithEmail(name.trim(), trimmedEmail, password);
      if (synced) {
        setAuthDone(true);
        setTimeout(() => routeAfterAuth(synced.role), 600);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account right now.');
    } finally {
      setSigningUp(false);
    }
  };

  const handleGoogleSignUp = async () => {
    setHasInteracted(true);
    setDemoForced(false);
    setGoogleLoading(true);
    setError(null);
    try {
      const synced = await signInWithGoogle();
      if (synced) {
        setAuthDone(true);
        setTimeout(() => routeAfterAuth(synced.role), 600);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-up was cancelled or failed.');
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <AuthLayout
      mode="signup"
      nextPath={nextPath}
      liveState={liveState}
      demoForced={demoForced}
      onToggleDemoMode={() => setDemoForced((prev) => !prev)}
    >
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
          Create your account
        </h1>
        <p className="text-sm text-white/60 mt-2 leading-relaxed">
          Start generating dynamic QR codes, manage live HTTPS destinations, and customize print-ready review cards.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-5 text-sm text-[#FF77B4] bg-[#230E18] border border-[#FF77B4]/35 rounded-xl px-4 py-3"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleEmailSignUp} className="mt-6 space-y-4" noValidate>
          <div>
            <label
              htmlFor="signup-name"
              className="block text-xs font-semibold tracking-wide text-white/70 mb-1.5"
            >
              Name
            </label>
            <input
              id="signup-name"
              type="text"
              autoComplete="name"
              value={name}
              onFocus={() => {
                setHasInteracted(true);
                setDemoForced(false);
                setFocusField('name');
              }}
              onBlur={() => setFocusField((prev) => (prev === 'name' ? null : prev))}
              onChange={(e) => {
                setHasInteracted(true);
                setDemoForced(false);
                setName(e.target.value);
              }}
              placeholder="Your name"
              className="w-full h-12 px-4 rounded-xl bg-[#141418] text-sm text-white placeholder:text-white/35 border border-white/[0.14] transition-colors focus:outline-none focus:border-[#68EF3F]"
            />
          </div>

          <div>
            <label
              htmlFor="signup-email"
              className="block text-xs font-semibold tracking-wide text-white/70 mb-1.5"
            >
              Email
            </label>
            <div className="relative">
              <input
                id="signup-email"
                type="email"
                autoComplete="email"
                value={email}
                onFocus={() => {
                  setHasInteracted(true);
                  setDemoForced(false);
                  setFocusField('email');
                }}
                onBlur={() => {
                  setFocusField((prev) => (prev === 'email' ? null : prev));
                  if (email.trim()) setEmailTouched(true);
                }}
                onChange={(e) => {
                  setHasInteracted(true);
                  setDemoForced(false);
                  setEmail(e.target.value);
                }}
                placeholder="you@company.com"
                className={`w-full h-12 pl-4 pr-11 rounded-xl bg-[#141418] text-sm text-white placeholder:text-white/35 border transition-colors focus:outline-none ${
                  emailFormatError
                    ? 'border-[#FF77B4] focus:border-[#FF77B4]'
                    : 'border-white/[0.14] focus:border-[#68EF3F]'
                }`}
              />
              {emailValid && (
                <span
                  aria-label="Valid email"
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 size-6 rounded-full bg-[#22C55E] text-[#0B0B0C] grid place-items-center"
                >
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
                </span>
              )}
            </div>
            {emailFormatError && (
              <p className="mt-1.5 text-xs font-medium text-[#FF77B4]">{emailFormatError}</p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="signup-password"
                className="block text-xs font-semibold tracking-wide text-white/70"
              >
                Password
              </label>
              <span
                className={`text-[11px] font-medium ${
                  password.length === 0
                    ? 'text-white/45'
                    : password.length < 4
                      ? 'text-[#FFB37A]'
                      : 'text-[#58B58C]'
                }`}
              >
                {passwordStrengthLabel}
              </span>
            </div>
            <div className="relative">
              <input
                id="signup-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onFocus={() => {
                  setHasInteracted(true);
                  setDemoForced(false);
                  setFocusField('password');
                }}
                onBlur={() => setFocusField((prev) => (prev === 'password' ? null : prev))}
                onChange={(e) => {
                  setHasInteracted(true);
                  setDemoForced(false);
                  setPassword(e.target.value);
                }}
                placeholder="8+ characters"
                className="w-full h-12 pl-4 pr-11 rounded-xl bg-[#141418] text-sm text-white placeholder:text-white/35 border border-white/[0.14] transition-colors focus:outline-none focus:border-[#68EF3F]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-white/50 hover:text-white transition-colors"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
            {/* Password Strength Bar */}
            <div className="mt-2 h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-200 ${
                  password.length < 4 ? 'bg-[#FFB37A]' : 'bg-[#22C55E]'
                }`}
                style={{ width: `${passwordStrengthPct}%` }}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={signingUp || googleLoading || loading}
            className="w-full h-12 inline-flex items-center justify-center gap-2 px-5 text-sm font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] disabled:opacity-50 rounded-xl transition-colors"
          >
            {signingUp ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <UserPlus className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{signingUp ? 'Creating account…' : 'Create account'}</span>
          </button>
        </form>

        <div className="relative my-6 flex items-center gap-3">
          <div className="h-px flex-1 bg-white/[0.12]" />
          <span className="text-xs font-medium text-white/45">or</span>
          <div className="h-px flex-1 bg-white/[0.12]" />
        </div>

        <button
          type="button"
          disabled={signingUp || googleLoading || loading}
          onClick={handleGoogleSignUp}
          className="w-full h-12 inline-flex items-center justify-center gap-2.5 px-4 text-sm font-semibold text-white bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.14] disabled:opacity-50 rounded-xl transition-colors"
        >
          {googleLoading ? (
            <Loader2 className="w-4 h-4 animate-spin text-[#68EF3F]" aria-hidden="true" />
          ) : (
            <ShieldCheck className="w-4 h-4 text-[#68EF3F]" aria-hidden="true" />
          )}
          <span>{googleLoading ? 'Connecting Google…' : 'Continue with Google'}</span>
        </button>

        <p className="mt-6 text-center text-sm text-white/60">
          Already a member?{' '}
          <Link
            to={`/login${nextQuery}`}
            className="font-semibold text-[#68EF3F] hover:underline"
          >
            Log in
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
