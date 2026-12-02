export type AuthShowcaseMode = 'signup' | 'signin';

export const DEMO_NAME = 'Mira';
export const DEMO_EMAIL_TYPO = 'mira@studio';
export const DEMO_EMAIL_FIX = '.io';
export const PASSWORD_LENGTH = 9;
export const PASSWORD_DOT = '•';

export interface ShowcaseCopy {
  time: string;
  title: string;
  titleDone: string;
  subtitle: string;
  subtitleError: string;
  subtitleDone: string;
  nameLabel: string;
  namePlaceholder: string;
  emailLabel: string;
  emailPlaceholder: string;
  check: string;
  error: string;
  passwordLabel: string;
  passwordPlaceholder: string;
  button: string;
  buttonLoading: string;
  buttonDone: string;
  member: string;
  switchLabel: string;
}

export const SIGNUP_COPY: ShowcaseCopy = {
  time: '9:41',
  title: 'Join the crew',
  titleDone: `You're in, ${DEMO_NAME}!`,
  subtitle: "They'll keep an eye on things",
  subtitleError: 'Uh-oh, the crew spotted a typo',
  subtitleDone: 'The crew is thrilled to have you',
  nameLabel: 'Name',
  namePlaceholder: 'Your name',
  emailLabel: 'Email',
  emailPlaceholder: 'you@company.com',
  check: '✓',
  error: 'Hmm, that email is missing something',
  passwordLabel: 'Password',
  passwordPlaceholder: '8+ characters',
  button: 'Create account',
  buttonLoading: 'Creating',
  buttonDone: 'Welcome aboard',
  member: 'Already a member?',
  switchLabel: 'Log in',
};

export const SIGNIN_COPY: ShowcaseCopy = {
  time: '9:41',
  title: 'Welcome back',
  titleDone: 'Good to see you!',
  subtitle: 'The crew kept your spot',
  subtitleError: 'Uh-oh, check that email address',
  subtitleDone: 'Workspace unlocked and ready',
  nameLabel: 'Name',
  namePlaceholder: 'Your name',
  emailLabel: 'Email',
  emailPlaceholder: 'you@company.com',
  check: '✓',
  error: 'Hmm, that email is missing something',
  passwordLabel: 'Password',
  passwordPlaceholder: 'Enter your password',
  button: 'Sign in',
  buttonLoading: 'Signing in',
  buttonDone: 'Signed in',
  member: 'New to FolioQR?',
  switchLabel: 'Create account',
};

export function getShowcaseCopy(mode: AuthShowcaseMode): ShowcaseCopy {
  return mode === 'signin' ? SIGNIN_COPY : SIGNUP_COPY;
}

export const DESCRIPTION =
  'Interactive FolioQR authentication phone watched by five googly-eyed characters that follow taps, react to email checks, and celebrate access.';
