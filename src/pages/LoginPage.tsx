import { Eye, EyeOff, Loader2, Mail, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthLayout } from '../components/auth/AuthLayout.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import type { LiveShowcaseState } from '../lib/oglet/engine.ts';

function isValidEmailFormat(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

export function LoginPage() {
  const { profile, loading, signInWithGoogle, signInWithEmail } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focusField, setFocusField] = useState<'email' | 'password' | null>(null);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [demoForced, setDemoForced] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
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
      ? 'Enter a valid email address (e.g. name@company.com).'
      : null;

  const liveState = useMemo<LiveShowcaseState | null>(() => {
    if (!hasInteracted) return null;
    return {
      active: true,
      name: '',
      email,
      passwordLength: password.length,
      focusField,
      emailError: Boolean(emailFormatError),
      emailErrorText: 'Hmm, that email looks incomplete',
      emailValid,
      loading: signingIn || googleLoading,
      done: authDone,
    };
  }, [
    hasInteracted,
    email,
    password.length,
    focusField,
    emailFormatError,
    emailValid,
    signingIn,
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

  const handleEmailSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setHasInteracted(true);
    setDemoForced(false);
    setEmailTouched(true);
    setError(null);

    if (!emailValid) {
      setError('Please enter a valid email address before signing in.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setSigningIn(true);
    try {
      const synced = await signInWithEmail(trimmedEmail, password);
      if (synced) {
        setAuthDone(true);
        setTimeout(() => routeAfterAuth(synced.role), 450);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in right now.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setHasInteracted(true);
    setDemoForced(false);
    setGoogleLoading(true);
    setError(null);
    try {
      const synced = await signInWithGoogle();
      if (synced) {
        setAuthDone(true);
        setTimeout(() => routeAfterAuth(synced.role), 450);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.');
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <AuthLayout
      mode="signin"
      nextPath={nextPath}
      liveState={liveState}
      demoForced={demoForced}
      onToggleDemoMode={() => setDemoForced((prev) => !prev)}
    >
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
          Welcome back
        </h1>
        <p className="text-sm text-white/60 mt-2 leading-relaxed">
          Sign in to manage your dynamic QR codes, update destination links, and export print templates.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-5 text-sm text-[#FF77B4] bg-[#230E18] border border-[#FF77B4]/35 rounded-xl px-4 py-3"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleEmailSignIn} className="mt-6 space-y-4" noValidate>
          <div>
            <label
              htmlFor="signin-email"
              className="block text-xs font-semibold tracking-wide text-white/70 mb-1.5"
            >
              Email address
            </label>
            <input
              id="signin-email"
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
              className={`w-full h-12 px-4 rounded-xl bg-[#141418] text-sm text-white placeholder:text-white/35 border transition-colors focus:outline-none ${
                emailFormatError
                  ? 'border-[#FF77B4] focus:border-[#FF77B4]'
                  : 'border-white/[0.14] focus:border-[#68EF3F]'
              }`}
            />
            {emailFormatError && (
              <p className="mt-1.5 text-xs font-medium text-[#FF77B4]">{emailFormatError}</p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="signin-password"
                className="block text-xs font-semibold tracking-wide text-white/70"
              >
                Password
              </label>
            </div>
            <div className="relative">
              <input
                id="signin-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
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
                placeholder="Enter your password"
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
          </div>

          <button
            type="submit"
            disabled={signingIn || googleLoading || loading}
            className="w-full h-12 inline-flex items-center justify-center gap-2 px-5 text-sm font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] disabled:opacity-50 rounded-xl transition-colors"
          >
            {signingIn ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Mail className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{signingIn ? 'Signing in…' : 'Sign in'}</span>
          </button>
        </form>

        <div className="relative my-6 flex items-center gap-3">
          <div className="h-px flex-1 bg-white/[0.12]" />
          <span className="text-xs font-medium text-white/45">or</span>
          <div className="h-px flex-1 bg-white/[0.12]" />
        </div>

        <button
          type="button"
          disabled={signingIn || googleLoading || loading}
          onClick={handleGoogleSignIn}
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
          New to FolioQR?{' '}
          <Link
            to={`/signup${nextQuery}`}
            className="font-semibold text-[#68EF3F] hover:underline"
          >
            Create an account
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
