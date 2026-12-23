import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, Variants } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Fingerprint,
  Infinity as InfinityIcon,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  Mail,
  PlusCircle,
  Rocket,
  ShieldAlert,
  ShieldCheck,
  Star,
  UserCheck,
  UserRound,
  X,
  Zap,
} from 'lucide-react';
import {
  authenticateWithBiometric,
  BiometricSupportStatus,
  checkBiometricAvailability,
  computeEmailBiometricUid,
  loadBiometricRegistry,
  PendingBiometricEnrollment,
  persistActiveBiometricSession,
  saveBiometricLinkForAccount,
} from '../lib/biometrics';
import {
  clearStoredFirebaseWebConfig,
  FirebaseWebConfig,
  getActiveFirebaseConfig,
  getOnboardingRecord,
  isFirebaseConfigured,
  loginAsGuest,
  loginWithEmail,
  loginWithGoogle,
  parseFirebaseConfigSnippet,
  registerWithEmail,
  requestPasswordReset,
  saveFirebaseWebConfig,
  saveOnboardingRecord,
  signOutFirebase,
  updateFirebaseDisplayName,
} from '../lib/firebase';
import { AuthUserSummary, DEFAULT_SITE_CONFIG, SiteConfig } from '../types/ember';

interface LoginScreenProps {
  siteConfig?: SiteConfig;
  pendingAuthUser: AuthUserSummary | null;
  onAuthUserReady: (user: AuthUserSummary) => void;
  onCompleteOnboarding: (payload: { uid: string; name: string; age: number }) => Promise<void> | void;
}

type AuthTab = 'signin' | 'signup';
type ScreenStep = 'auth' | 'biometric-link' | 'onboarding-name' | 'onboarding-age';

const EASE_COSMIC: [number, number, number, number] = [0.22, 1, 0.36, 1];

const slideGroupVariants: Variants = {
  initial: { opacity: 0, x: 26 },
  animate: {
    opacity: 1,
    x: 0,
    transition: {
      duration: 0.42,
      ease: EASE_COSMIC,
      staggerChildren: 0.05,
    },
  },
  exit: {
    opacity: 0,
    x: -24,
    transition: { duration: 0.24, ease: EASE_COSMIC },
  },
};

const itemVariants: Variants = {
  initial: { opacity: 0, y: 12 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.36, ease: EASE_COSMIC },
  },
};

const GoogleGlyph: React.FC = () => (
  <svg viewBox="0 0 24 24" className="h-[19px] w-[19px] shrink-0" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.45c-.28 1.49-1.12 2.75-2.38 3.6v2.98h3.85c2.25-2.07 3.57-5.13 3.57-8.82z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.85-2.98c-1.07.72-2.44 1.15-4.08 1.15-3.13 0-5.78-2.11-6.73-4.96H1.3v3.08C3.27 21.3 7.31 24 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.27 14.3a7.18 7.18 0 0 1 0-4.6V6.62H1.3a11.99 11.99 0 0 0 0 10.76l3.97-3.08z"
    />
    <path
      fill="#EA4335"
      d="M12 4.74c1.76 0 3.34.61 4.58 1.8l3.43-3.43C17.94 1.19 15.23 0 12 0 7.31 0 3.27 2.7 1.3 6.62l3.97 3.08c.95-2.85 3.6-4.96 6.73-4.96z"
    />
  </svg>
);

const FEATURE_PILLS = [
  {
    title: 'Multi AI Models',
    sub: '(Gemini, GPT, etc.)',
    icon: Zap,
    iconColor: 'text-amber-400',
  },
  {
    title: 'Secure & Private',
    sub: 'Your Data is Safe',
    icon: ShieldCheck,
    iconColor: 'text-sky-300',
  },
  {
    title: 'Fast Response',
    sub: 'In Real-Time',
    icon: Rocket,
    iconColor: 'text-cyan-300',
  },
  {
    title: '100% Free',
    sub: 'Forever',
    icon: InfinityIcon,
    iconColor: 'text-sky-400',
  },
];

const LOGIN_LOCKOUT_LS_KEY = 'loga_login_lockout_v1';
const LOGIN_MAX_FAILED_ATTEMPTS = 5;
const LOGIN_LOCKOUT_MS = 5 * 60 * 1000;

interface LoginLockRecord {
  failedAttempts: number;
  lockedUntil: number;
}

function readLoginLockRecord(): LoginLockRecord {
  try {
    const raw = localStorage.getItem(LOGIN_LOCKOUT_LS_KEY);
    if (!raw) return { failedAttempts: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw) as Partial<LoginLockRecord>;
    return {
      failedAttempts: Number(parsed.failedAttempts || 0),
      lockedUntil: Number(parsed.lockedUntil || 0),
    };
  } catch {
    return { failedAttempts: 0, lockedUntil: 0 };
  }
}

function saveLoginLockRecord(rec: LoginLockRecord): void {
  try {
    localStorage.setItem(LOGIN_LOCKOUT_LS_KEY, JSON.stringify(rec));
  } catch {
    // Ignore storage quota issues
  }
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  siteConfig = DEFAULT_SITE_CONFIG,
  pendingAuthUser,
  onAuthUserReady,
  onCompleteOnboarding,
}) => {
  const [authTab, setAuthTab] = useState<AuthTab>('signin');
  const [step, setStep] = useState<ScreenStep>(
    pendingAuthUser ? 'onboarding-name' : 'auth',
  );
  const [firebaseReady, setFirebaseReady] = useState<boolean>(() => isFirebaseConfigured());

  // Auth form fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busyMode, setBusyMode] = useState<
    'google' | 'biometric' | 'guest' | 'email' | 'reset' | 'onboarding' | null
  >(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [lockoutUntil, setLockoutUntil] = useState<number>(() => {
    const rec = readLoginLockRecord();
    return rec.lockedUntil > Date.now() ? rec.lockedUntil : 0;
  });
  const [lockRemainingSec, setLockRemainingSec] = useState<number>(() => {
    const rec = readLoginLockRecord();
    return rec.lockedUntil > Date.now()
      ? Math.max(1, Math.ceil((rec.lockedUntil - Date.now()) / 1000))
      : 0;
  });

  useEffect(() => {
    if (!lockoutUntil) {
      setLockRemainingSec(0);
      return undefined;
    }
    const tick = () => {
      const rem = Math.ceil((lockoutUntil - Date.now()) / 1000);
      if (rem <= 0) {
        setLockoutUntil(0);
        setLockRemainingSec(0);
        saveLoginLockRecord({ failedAttempts: 0, lockedUntil: 0 });
        setErrorMsg(null);
      } else {
        setLockRemainingSec(rem);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [lockoutUntil]);

  const isLoginLocked = lockRemainingSec > 0;
  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Biometric availability + new-fingerprint enrollment
  const [bioSupport, setBioSupport] = useState<BiometricSupportStatus>({
    checked: false,
    available: false,
    reason: 'unsupported',
    hardwareLabel: 'Fingerprint / Biometric',
    unavailableMessage: '',
  });
  const [registeredBiometricCount, setRegisteredBiometricCount] = useState<number>(() =>
    loadBiometricRegistry().length,
  );
  const [pendingBiometric, setPendingBiometric] = useState<PendingBiometricEnrollment | null>(
    null,
  );
  const [bioLinkEmail, setBioLinkEmail] = useState('');
  const [bioLinkPassword, setBioLinkPassword] = useState('');

  // Onboarding steps ("Enter your name" -> "What is your age?")
  const [userName, setUserName] = useState(pendingAuthUser?.displayName || '');
  const [userAge, setUserAge] = useState('');

  // Inline Firebase config drawer
  const [configOpen, setConfigOpen] = useState(false);
  const [snippetInput, setSnippetInput] = useState('');
  const [configError, setConfigError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void checkBiometricAvailability().then((status) => {
      if (!active) return;
      setBioSupport(status);
      setRegisteredBiometricCount(loadBiometricRegistry().length);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (pendingAuthUser) {
      setStep((prev) =>
        prev === 'auth' || prev === 'biometric-link' ? 'onboarding-name' : prev,
      );
      setUserName((prev) => prev || pendingAuthUser.displayName || '');
    } else {
      setStep((prev) => (prev === 'biometric-link' ? 'biometric-link' : 'auth'));
    }
  }, [pendingAuthUser]);

  const handleGoogleContinue = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    if (!firebaseReady) {
      setConfigOpen(true);
      setErrorMsg('Connect your Firebase Web App config first to sign in with Google.');
      return;
    }
    setBusyMode('google');
    try {
      const user = await loginWithGoogle();
      setUserName((prev) => prev || user.displayName || '');
      onAuthUserReady(user);
      if (user.isNewUser) {
        setStep('onboarding-name');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setBusyMode(null);
    }
  };

  const handleGuestContinue = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setBusyMode('guest');
    try {
      const user = await loginAsGuest();
      setUserName((prev) => prev || user.displayName || '');
      onAuthUserReady(user);
      if (user.isNewUser) {
        setStep('onboarding-name');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not start guest session.');
    } finally {
      setBusyMode(null);
    }
  };

  const handleBiometricContinue = async (mode: 'auto' | 'enroll-new' = 'auto') => {
    setErrorMsg(null);
    setInfoMsg(null);
    if (!bioSupport.available) {
      setErrorMsg(
        bioSupport.unavailableMessage ||
          'Biometric authentication is unavailable on this device.',
      );
      return;
    }

    setBusyMode('biometric');
    try {
      const result = await authenticateWithBiometric(mode);
      if (result.kind === 'matched') {
        const rec = result.record;
        const onboarded = getOnboardingRecord(rec.uid);
        const restoredUser: AuthUserSummary = {
          uid: rec.uid,
          email: rec.email,
          displayName: rec.displayName || onboarded?.name || '',
          photoURL: rec.photoURL,
          providerId: rec.providerId || 'biometric',
          isNewUser: !onboarded?.completed,
        };
        persistActiveBiometricSession(restoredUser);
        setUserName(restoredUser.displayName || '');
        if (onboarded?.age) {
          setUserAge(String(onboarded.age));
        }
        onAuthUserReady(restoredUser);
        if (restoredUser.isNewUser) {
          setStep('onboarding-name');
        }
      } else {
        setPendingBiometric(result.pending);
        setBioLinkEmail('');
        setBioLinkPassword('');
        setRegisteredBiometricCount(loadBiometricRegistry().length);
        setStep('biometric-link');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Biometric authentication could not complete.',
      );
    } finally {
      setBusyMode(null);
    }
  };

  const handleBiometricGoogleLink = async () => {
    if (!pendingBiometric) return;
    setErrorMsg(null);
    setInfoMsg(null);
    if (!firebaseReady) {
      setConfigOpen(true);
      setStep('auth');
      setErrorMsg('Connect your Firebase Web App config first to link Google Sign-In.');
      return;
    }
    setBusyMode('google');
    try {
      const user = await loginWithGoogle();
      const existingOnboard = getOnboardingRecord(user.uid);
      saveBiometricLinkForAccount(pendingBiometric, user);
      persistActiveBiometricSession(user);
      setRegisteredBiometricCount(loadBiometricRegistry().length);
      setUserName(user.displayName || existingOnboard?.name || '');
      if (existingOnboard?.age) {
        setUserAge(String(existingOnboard.age));
      }
      // Keep new-fingerprint flow moving cleanly through Name -> Age onboarding
      const pendingForOnboarding: AuthUserSummary = { ...user, isNewUser: true };
      setPendingBiometric(null);
      onAuthUserReady(pendingForOnboarding);
      setStep('onboarding-name');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setBusyMode(null);
    }
  };

  const handleBiometricEmailLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingBiometric) return;
    setErrorMsg(null);
    setInfoMsg(null);

    const cleanedEmail = bioLinkEmail.trim().toLowerCase();
    if (!cleanedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (bioLinkPassword && bioLinkPassword.length < 6) {
      setErrorMsg('Password must be at least 6 characters long if provided.');
      return;
    }

    setBusyMode('email');
    try {
      let linkedUser: AuthUserSummary;
      if (bioLinkPassword && firebaseReady) {
        try {
          linkedUser = await registerWithEmail(cleanedEmail, bioLinkPassword);
        } catch (regErr) {
          const msg = regErr instanceof Error ? regErr.message : '';
          if (msg.toLowerCase().includes('already exists')) {
            linkedUser = await loginWithEmail(cleanedEmail, bioLinkPassword);
          } else {
            throw regErr;
          }
        }
      } else {
        const uid = await computeEmailBiometricUid(cleanedEmail);
        linkedUser = {
          uid,
          email: cleanedEmail,
          displayName: '',
          photoURL: '',
          providerId: 'biometric',
          isNewUser: true,
        };
      }

      const existingOnboard = getOnboardingRecord(linkedUser.uid);
      saveBiometricLinkForAccount(pendingBiometric, linkedUser);
      persistActiveBiometricSession(linkedUser);
      setRegisteredBiometricCount(loadBiometricRegistry().length);
      setUserName(linkedUser.displayName || existingOnboard?.name || '');
      if (existingOnboard?.age) {
        setUserAge(String(existingOnboard.age));
      }
      setPendingBiometric(null);
      onAuthUserReady({ ...linkedUser, isNewUser: true });
      setStep('onboarding-name');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not link email to fingerprint.');
    } finally {
      setBusyMode(null);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    if (isLoginLocked) return;
    if (!firebaseReady) {
      setConfigOpen(true);
      setErrorMsg('Connect your Firebase Web App config first to sign in.');
      return;
    }
    if (!email.trim() || !password) {
      setErrorMsg('Please enter both your email address and password.');
      return;
    }
    if (authTab === 'signup' && password.length < 6) {
      setErrorMsg('Password must be at least 6 characters long.');
      return;
    }

    setBusyMode('email');
    try {
      const user =
        authTab === 'signin'
          ? await loginWithEmail(email, password)
          : await registerWithEmail(email, password);
      saveLoginLockRecord({ failedAttempts: 0, lockedUntil: 0 });
      setLockoutUntil(0);
      setUserName((prev) => prev || user.displayName || '');
      onAuthUserReady(user);
      if (user.isNewUser) {
        setStep('onboarding-name');
      }
    } catch (err) {
      const baseMsg = err instanceof Error ? err.message : 'Authentication failed.';
      if (authTab === 'signin') {
        const rec = readLoginLockRecord();
        const nextCount = (rec.lockedUntil > Date.now() ? LOGIN_MAX_FAILED_ATTEMPTS : rec.failedAttempts) + 1;
        if (nextCount >= LOGIN_MAX_FAILED_ATTEMPTS) {
          const until = Date.now() + LOGIN_LOCKOUT_MS;
          saveLoginLockRecord({ failedAttempts: nextCount, lockedUntil: until });
          setLockoutUntil(until);
          setErrorMsg('Security Warning: 5 incorrect password attempts detected. Locked for 5 minutes.');
        } else {
          const rem = LOGIN_MAX_FAILED_ATTEMPTS - nextCount;
          saveLoginLockRecord({ failedAttempts: nextCount, lockedUntil: 0 });
          setErrorMsg(`${baseMsg} (${rem} attempt${rem === 1 ? '' : 's'} left before 5-minute lock)`);
        }
      } else {
        setErrorMsg(baseMsg);
      }
    } finally {
      setBusyMode(null);
    }
  };

  const handleResetPassword = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    if (!firebaseReady) {
      setConfigOpen(true);
      setErrorMsg('Connect Firebase first to reset passwords.');
      return;
    }
    if (!email.trim()) {
      setErrorMsg('Enter your email address first, then tap Forgot password.');
      return;
    }
    setBusyMode('reset');
    try {
      await requestPasswordReset(email);
      setInfoMsg(`Password reset email sent to ${email.trim()}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not send reset email.');
    } finally {
      setBusyMode(null);
    }
  };

  const handleNameContinue = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleaned = userName.trim();
    if (cleaned.length < 2) {
      setErrorMsg('Please enter your name (at least 2 characters).');
      return;
    }
    setStep('onboarding-age');
  };

  const handleAgeContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const parsedAge = Number.parseInt(userAge.trim(), 10);
    if (!Number.isFinite(parsedAge) || parsedAge < 13 || parsedAge > 120) {
      setErrorMsg('Please enter a valid age between 13 and 120.');
      return;
    }

    const cleanedName = userName.trim() || pendingAuthUser?.displayName || 'Friend';
    const uid = pendingAuthUser?.uid || 'local';
    setBusyMode('onboarding');
    try {
      saveOnboardingRecord(uid, cleanedName, parsedAge);
      await updateFirebaseDisplayName(cleanedName);
      await onCompleteOnboarding({ uid, name: cleanedName, age: parsedAge });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save your profile.');
    } finally {
      setBusyMode(null);
    }
  };

  const handleSaveFirebaseSnippet = (e: React.FormEvent) => {
    e.preventDefault();
    setConfigError(null);
    const parsed: FirebaseWebConfig | null = parseFirebaseConfigSnippet(snippetInput);
    if (!parsed) {
      setConfigError(
        'Could not find apiKey, authDomain, projectId, and appId. Paste the firebaseConfig object from Firebase Console.',
      );
      return;
    }
    saveFirebaseWebConfig(parsed);
    setFirebaseReady(true);
    setConfigOpen(false);
    setErrorMsg(null);
    setInfoMsg(`Connected Firebase project "${parsed.projectId}".`);
  };

  const activeCfg = getActiveFirebaseConfig();

  return (
    <motion.section
      key="screen-login"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 0.985, filter: 'blur(12px)' }}
      transition={{ duration: 0.38, ease: EASE_COSMIC }}
      className="cosmic-login-bg no-scrollbar relative z-20 flex h-dvh w-full flex-col justify-center gap-2 overflow-x-hidden overflow-y-auto px-3.5 pt-[calc(var(--safe-top)+8px)] pb-[calc(var(--safe-bottom)+10px)] lg:px-8 lg:py-4"
    >
      {/* Animated Starfield & Glowing Cosmic Earth Horizon Backdrop */}
      <img
        src="/loga-earth-bg.jpg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 h-full w-full object-cover object-[50%_62%] opacity-40"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-gradient-to-b from-[#020617]/75 via-[#020617]/35 to-[#020617]/90"
      />
      <div aria-hidden="true" className="cosmic-stars pointer-events-none fixed inset-0 z-0" />

      {/* MOBILE HERO HEADER (< lg, compact so whole login fits comfortably without scrolling) */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: EASE_COSMIC }}
        className="relative z-10 mx-auto w-full max-w-[400px] shrink-0 pt-0.5 pb-1 lg:hidden"
      >
        <div className="relative flex flex-col items-center text-center">
          <div className="relative flex h-[100px] min-[380px]:h-[112px] w-full items-center justify-center overflow-hidden rounded-[22px] border border-sky-400/20">
            <img
              src="/loga-earth-bg.jpg"
              alt="Earth horizon in deep space"
              className="absolute inset-0 h-full w-full object-cover object-[50%_58%]"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#020718]/30 via-transparent to-[#020718]" />

            {step !== 'auth' && (
              <button
                type="button"
                onClick={() => {
                  void signOutFirebase();
                  setPendingBiometric(null);
                  setStep('auth');
                  setErrorMsg(null);
                }}
                className="absolute top-2 right-2 z-20 inline-flex h-8 items-center rounded-full border border-sky-400/30 bg-[#061026]/85 px-2.5 text-[11px] font-medium text-sky-100"
              >
                Switch account
              </button>
            )}

            <motion.img
              src="/loga-ml-mark-clear.png"
              alt="Loga ML AI Logo"
              animate={{ y: [0, -4, 0] }}
              transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
              className="relative z-10 -mt-2 h-[72px] min-[380px]:h-[80px] w-auto object-contain drop-shadow-[0_0_24px_rgba(56,189,248,0.8)]"
            />
          </div>

          <h2 className="-mt-4 relative z-10 text-[23px] font-extrabold italic leading-tight tracking-[-0.03em] text-white drop-shadow-[0_2px_14px_rgba(14,165,233,0.45)]">
            Loga ML{' '}
            <span className="inline-block pr-1.5 bg-gradient-to-r from-[#38BDF8] to-[#0EA5E9] bg-clip-text text-transparent">
              AI
            </span>
          </h2>
          <p className="text-[11px] font-medium italic tracking-[0.01em] text-sky-100/80">
            Your Intelligence. Your AI.{' '}
            <span className="text-sky-400">Your World.</span>
          </p>
        </div>
      </motion.div>

      {/* MAIN GRID: Compact Left Glowing Auth Card + Right Earth Showcase (Desktop lg+) */}
      <div className="relative z-10 mx-auto grid w-full max-w-[1060px] shrink-0 grid-cols-1 items-center gap-6 lg:grid-cols-12">
        {/* LEFT COLUMN: Compact Glowing Electric-Blue Glass Auth Card */}
        <div className="mx-auto w-full max-w-[400px] lg:col-span-5 lg:max-w-[410px]">
          <div className="cosmic-card relative overflow-hidden rounded-[24px] p-4 sm:p-5 lg:px-6 lg:py-5 backdrop-blur-2xl">
            {/* Desktop Card Top Brand Bar */}
            <div className="mb-3.5 hidden items-center justify-between gap-2.5 lg:flex">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-sky-400/40 bg-[#071535]/90 p-1 shadow-[0_0_18px_rgba(56,189,248,0.38)]">
                  <img
                    src="/loga-ml-mark-clear.png"
                    alt="Loga ML Ai logo"
                    className="h-full w-full object-contain drop-shadow-[0_0_10px_rgba(56,189,248,0.6)]"
                  />
                </div>
                <div>
                  <span className="block text-[16px] font-extrabold italic leading-tight tracking-[-0.02em] text-white">
                    Loga ML{' '}
                    <span className="inline-block pr-1 text-[#38BDF8]">AI</span>
                  </span>
                  <span className="block text-[10.5px] italic text-sky-100/65">
                    Your Intelligence. Your AI. Your World.
                  </span>
                </div>
              </div>

              {step !== 'auth' && (
                <button
                  type="button"
                  onClick={() => {
                    void signOutFirebase();
                    setPendingBiometric(null);
                    setStep('auth');
                    setErrorMsg(null);
                  }}
                  className="inline-flex h-8 items-center rounded-full border border-sky-400/30 bg-white/[0.05] px-3 text-[11px] font-medium text-sky-100 hover:bg-white/[0.1]"
                >
                  Switch account
                </button>
              )}
            </div>

            {/* Inline Firebase Web Config Drawer */}
            <AnimatePresence>
              {configOpen && step === 'auth' && (
                <motion.form
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.24, ease: EASE_COSMIC }}
                  onSubmit={handleSaveFirebaseSnippet}
                  className="mb-4 overflow-hidden rounded-2xl border border-sky-400/35 bg-[#06112B]/95 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[12.5px] font-semibold text-white">
                        Firebase Web App Config
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-sky-100/65">
                        Paste <code className="text-sky-300">firebaseConfig</code> or use <code className="text-sky-300">VITE_FIREBASE_*</code> in <code className="text-sky-300">.env</code>.
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label="Close Firebase setup"
                      onClick={() => setConfigOpen(false)}
                      className="rounded-full p-1 text-sky-100/60 hover:bg-white/[0.08] hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {activeCfg && (
                    <div className="mt-2 flex items-center justify-between rounded-xl bg-emerald-500/15 px-3 py-1.5 text-[11px] text-emerald-300">
                      <span>Project: {activeCfg.projectId}</span>
                      <button
                        type="button"
                        onClick={() => {
                          clearStoredFirebaseWebConfig();
                          setFirebaseReady(isFirebaseConfigured());
                          setSnippetInput('');
                        }}
                        className="font-medium text-sky-200 underline hover:text-white"
                      >
                        Reset
                      </button>
                    </div>
                  )}

                  <textarea
                    rows={3}
                    value={snippetInput}
                    onChange={(e) => setSnippetInput(e.target.value)}
                    placeholder={`{ "apiKey": "AIza...", "authDomain": "...", "projectId": "...", "appId": "..." }`}
                    aria-label="Firebase configuration JSON or JS snippet"
                    className="mt-2.5 w-full rounded-xl border border-sky-400/25 bg-black/50 p-2 font-mono text-[11px] text-white placeholder:text-sky-100/30 focus:border-sky-400 focus:outline-none"
                  />

                  {configError && (
                    <p className="mt-1.5 text-[11px] text-rose-300">{configError}</p>
                  )}

                  <div className="mt-2.5 flex justify-end">
                    <button
                      type="submit"
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] px-3.5 text-[12px] font-semibold text-white hover:brightness-110"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>Save Firebase Config</span>
                    </button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>

            {/* Staggered Slide-In Auth & New-User Onboarding */}
            <AnimatePresence mode="wait">
              {step === 'auth' && (
                <motion.div
                  key={`auth-${authTab}`}
                  variants={slideGroupVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  className="space-y-2.5"
                >
                  {/* Heading */}
                  <motion.div variants={itemVariants} className="text-center lg:text-left">
                    <h1 className="text-[22px] sm:text-[24px] lg:text-[26px] font-bold leading-[1.1] tracking-[-0.03em] text-white">
                      {authTab === 'signin' ? (
                        <>
                          Welcome <span className="italic text-[#38BDF8]">Back!</span>
                        </>
                      ) : (
                        <>
                          Create <span className="italic text-[#38BDF8]">Account</span>
                        </>
                      )}
                    </h1>
                    <p className="mt-0.5 text-[12px] lg:text-[12.5px] text-sky-100/70">
                      {authTab === 'signin'
                        ? `Sign in to continue your journey with ${siteConfig.appName}.`
                        : `Join ${siteConfig.appName} with Google, Guest, or email.`}
                    </p>
                  </motion.div>

                  {/* Sliding Pill Switcher */}
                  <motion.div
                    variants={itemVariants}
                    className="grid grid-cols-2 rounded-full border border-sky-400/25 bg-[#040B1B]/90 p-0.5"
                  >
                    {(['signin', 'signup'] as AuthTab[]).map((tab) => {
                      const active = authTab === tab;
                      return (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => {
                            setAuthTab(tab);
                            setErrorMsg(null);
                            setInfoMsg(null);
                          }}
                          className={`relative flex h-9 items-center justify-center gap-1.5 rounded-full text-[12.5px] font-semibold transition-colors ${
                            active ? 'text-white' : 'text-sky-100/65 hover:text-white'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="cosmic-auth-tab"
                              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                              className="absolute inset-0 rounded-full bg-gradient-to-r from-[#0284C7] to-[#2563EB] shadow-[0_0_18px_rgba(14,165,233,0.45)]"
                            />
                          )}
                          <span className="relative z-10 inline-flex items-center gap-1.5">
                            {tab === 'signin' ? (
                              <UserCheck className="h-3.5 w-3.5" />
                            ) : (
                              <PlusCircle className="h-3.5 w-3.5" />
                            )}
                            {tab === 'signin' ? 'Sign In' : 'Create Account'}
                          </span>
                        </button>
                      );
                    })}
                  </motion.div>

                  {/* Google (Hero) + Continue with Biometric + Continue as Guest */}
                  <motion.div variants={itemVariants} className="space-y-1.5">
                    <motion.button
                      type="button"
                      disabled={busyMode !== null}
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.975 }}
                      onClick={() => void handleGoogleContinue()}
                      className="flex h-[39px] lg:h-[40px] w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#0EA5E9] to-[#2563EB] px-4 text-[13px] lg:text-[13.5px] font-semibold text-white shadow-[0_6px_22px_rgba(14,165,233,0.38)] transition-all hover:brightness-110 lg:bg-none lg:bg-[#F7EFEA] lg:text-[#0B1120] lg:shadow-[0_6px_20px_rgba(255,255,255,0.14)] lg:hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {busyMode === 'google' ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white lg:bg-transparent">
                          <GoogleGlyph />
                        </span>
                      )}
                      <span>Continue with Google</span>
                    </motion.button>

                    {/* Biometric (Fingerprint / Touch ID / Face ID / Windows Hello) */}
                    {siteConfig.allowBiometricLogin && (
                      <motion.button
                      type="button"
                      disabled={busyMode !== null}
                      aria-disabled={!bioSupport.available}
                      title={
                        bioSupport.available
                          ? `Authenticate using ${bioSupport.hardwareLabel}`
                          : bioSupport.unavailableMessage || 'Biometric sensor unavailable'
                      }
                      whileHover={bioSupport.available ? { y: -1 } : undefined}
                      whileTap={bioSupport.available ? { scale: 0.98 } : { scale: 0.99 }}
                      onClick={() =>
                        void handleBiometricContinue(authTab === 'signup' ? 'enroll-new' : 'auto')
                      }
                      className={`flex h-[39px] lg:h-[40px] w-full items-center justify-between gap-2 rounded-full border px-3.5 text-[12.5px] lg:text-[13px] font-medium transition-all ${
                        bioSupport.available
                          ? 'border-sky-400/40 bg-gradient-to-r from-[#071936]/95 via-[#0B2249]/95 to-[#071936]/95 text-sky-50 shadow-[0_0_20px_rgba(56,189,248,0.18)] hover:border-sky-300/70 hover:brightness-110 disabled:opacity-60'
                          : 'cursor-not-allowed border-white/[0.1] bg-[#060E20]/70 text-sky-100/50 opacity-80'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {busyMode === 'biometric' ? (
                          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-sky-300" />
                        ) : (
                          <Fingerprint
                            className={`h-4 w-4 shrink-0 ${
                              bioSupport.available ? 'text-sky-300' : 'text-sky-100/35'
                            }`}
                          />
                        )}
                        <span className="truncate">Continue with Biometric</span>
                      </span>

                      {bioSupport.checked && !bioSupport.available ? (
                        <span className="shrink-0 rounded-full border border-rose-400/30 bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-300">
                          Unavailable
                        </span>
                      ) : bioSupport.available ? (
                        <span className="shrink-0 rounded-full border border-sky-400/30 bg-sky-400/15 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                          {authTab === 'signup' || registeredBiometricCount === 0
                            ? 'New'
                            : 'Fingerprint'}
                        </span>
                      ) : null}
                      </motion.button>
                    )}

                    {siteConfig.allowBiometricLogin &&
                      authTab === 'signin' &&
                      bioSupport.available &&
                      registeredBiometricCount > 0 && (
                      <div className="flex justify-end px-1">
                        <button
                          type="button"
                          disabled={busyMode !== null}
                          onClick={() => void handleBiometricContinue('enroll-new')}
                          className="text-[10.5px] font-medium text-sky-300/80 hover:text-sky-200 hover:underline disabled:opacity-50"
                        >
                          + Use new fingerprint
                        </button>
                      </div>
                    )}

                    {siteConfig.allowGuestLogin && authTab === 'signin' && (
                      <motion.button
                        type="button"
                        disabled={busyMode !== null}
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => void handleGuestContinue()}
                        className="flex h-[36px] w-full items-center justify-center gap-2 rounded-full border border-sky-400/25 bg-[#071128]/90 px-4 text-[12.5px] font-medium text-sky-50 transition-colors hover:border-sky-400/55 hover:bg-[#0D1C3D] disabled:opacity-60"
                      >
                        {busyMode === 'guest' ? (
                          <Loader2 className="h-4 w-4 animate-spin text-sky-300" />
                        ) : (
                          <UserRound className="h-3.5 w-3.5 text-sky-400" />
                        )}
                        <span>Continue as Guest</span>
                      </motion.button>
                    )}
                  </motion.div>

                  {/* Divider */}
                  <motion.div variants={itemVariants} className="flex items-center gap-3">
                    <span className="h-px flex-1 bg-sky-400/20" />
                    <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-sky-100/55">
                      OR
                    </span>
                    <span className="h-px flex-1 bg-sky-400/20" />
                  </motion.div>

                  {/* Email & Password Form */}
                  <motion.form
                    variants={itemVariants}
                    onSubmit={(e) => void handleEmailSubmit(e)}
                    className="space-y-1.5"
                  >
                    <div className="relative flex h-[38px] items-center rounded-full border border-sky-400/25 bg-[#050D21]/90 px-3.5 transition-colors focus-within:border-sky-400">
                      <Mail className="h-3.5 w-3.5 shrink-0 text-sky-300/65" />
                      <input
                        id="auth-email"
                        type="email"
                        autoComplete="email"
                        aria-label="Email Address"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Enter your email address"
                        className="ml-2.5 w-full bg-transparent text-[13px] text-white placeholder:text-sky-100/40 focus:outline-none"
                      />
                    </div>

                    <div>
                      <div className="relative flex h-[38px] items-center rounded-full border border-sky-400/25 bg-[#050D21]/90 px-3.5 transition-colors focus-within:border-sky-400">
                        <Lock className="h-3.5 w-3.5 shrink-0 text-sky-300/65" />
                        <input
                          id="auth-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete={authTab === 'signin' ? 'current-password' : 'new-password'}
                          aria-label="Password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter your password"
                          className="ml-2.5 w-full bg-transparent text-[13px] text-white placeholder:text-sky-100/40 focus:outline-none"
                        />
                        <button
                          type="button"
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          onClick={() => setShowPassword((v) => !v)}
                          className="p-1 text-sky-100/55 hover:text-white"
                        >
                          {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                      {authTab === 'signin' && (
                        <div className="mt-0.5 flex justify-end pr-1">
                          <button
                            type="button"
                            onClick={() => void handleResetPassword()}
                            className="text-[11px] font-medium text-sky-400 hover:text-sky-300 hover:underline"
                          >
                            Forgot password?
                          </button>
                        </div>
                      )}
                    </div>

                    {isLoginLocked ? (
                      <div
                        role="alert"
                        className="flex items-start gap-2.5 rounded-2xl border border-amber-400/45 bg-gradient-to-r from-rose-950/90 to-amber-950/75 px-3 py-2 text-[11.5px] text-amber-100"
                      >
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400 animate-pulse" />
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-amber-200">
                            Security Warning · Locked (5 mins)
                          </p>
                          <p className="mt-0.5 text-[11px] text-rose-100/85">
                            5 incorrect password attempts. Try again in{' '}
                            <span className="font-mono font-bold text-amber-300">
                              {formatCountdown(lockRemainingSec)}
                            </span>
                            .
                          </p>
                        </div>
                      </div>
                    ) : errorMsg ? (
                      <div
                        role="alert"
                        className="rounded-2xl border border-rose-400/40 bg-rose-950/75 px-3 py-1.5 text-[11.5px] leading-snug text-rose-200"
                      >
                        {errorMsg}
                      </div>
                    ) : null}

                    {infoMsg && (
                      <div
                        role="status"
                        className="rounded-2xl border border-emerald-400/40 bg-emerald-950/70 px-3 py-1.5 text-[11.5px] leading-snug text-emerald-200"
                      >
                        {infoMsg}
                      </div>
                    )}

                    <motion.button
                      type="submit"
                      disabled={busyMode !== null || (authTab === 'signin' && isLoginLocked)}
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.975 }}
                      className="flex h-[40px] lg:h-[42px] w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#38BDF8] px-4 text-[13.5px] lg:text-[14px] font-semibold text-white shadow-[0_6px_24px_rgba(14,165,233,0.42)] transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {busyMode === 'email' ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : authTab === 'signin' && isLoginLocked ? (
                        <>
                          <Lock className="h-4 w-4" />
                          <span>Locked ({formatCountdown(lockRemainingSec)})</span>
                        </>
                      ) : (
                        <>
                          <LogIn className="h-4 w-4" />
                          <span>{authTab === 'signin' ? 'Sign In' : 'Create Account'}</span>
                        </>
                      )}
                    </motion.button>
                  </motion.form>

                  {/* Bottom Toggle Link */}
                  <motion.p variants={itemVariants} className="text-center text-[11.5px] text-sky-100/70">
                    {authTab === 'signin' ? (
                      <>
                        Don&apos;t have an account?{' '}
                        <button
                          type="button"
                          onClick={() => {
                            setAuthTab('signup');
                            setErrorMsg(null);
                          }}
                          className="font-semibold text-sky-400 hover:text-sky-300 hover:underline"
                        >
                          Create Account →
                        </button>
                      </>
                    ) : (
                      <>
                        Already have an account?{' '}
                        <button
                          type="button"
                          onClick={() => {
                            setAuthTab('signin');
                            setErrorMsg(null);
                          }}
                          className="font-semibold text-sky-400 hover:text-sky-300 hover:underline"
                        >
                          Sign In →
                        </button>
                      </>
                    )}
                  </motion.p>
                </motion.div>
              )}

              {/* STEP 1B: New Fingerprint — Link Email or Continue with Google */}
              {step === 'biometric-link' && (
                <motion.div
                  key="biometric-link"
                  variants={slideGroupVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  className="space-y-3 py-1"
                >
                  <motion.div variants={itemVariants} className="space-y-2">
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-[11.5px] font-semibold text-emerald-300">
                      <Fingerprint className="h-3.5 w-3.5" />
                      <span>New Fingerprint Verified</span>
                    </div>
                    <h1 className="text-[22px] sm:text-[24px] font-bold leading-[1.1] tracking-[-0.03em] text-white">
                      Connect your <span className="italic text-[#38BDF8]">account</span>
                    </h1>
                    <p className="text-[12px] text-sky-100/70">
                      Choose Continue with Google or enter your email to finish biometric setup.
                    </p>
                  </motion.div>

                  <motion.div variants={itemVariants}>
                    <motion.button
                      type="button"
                      disabled={busyMode !== null}
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.975 }}
                      onClick={() => void handleBiometricGoogleLink()}
                      className="flex h-[42px] w-full items-center justify-center gap-2 rounded-full bg-[#F7EFEA] px-4 text-[13.5px] font-semibold text-[#0B1120] shadow-[0_6px_20px_rgba(255,255,255,0.14)] hover:bg-white disabled:opacity-60"
                    >
                      {busyMode === 'google' ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <GoogleGlyph />
                      )}
                      <span>Continue with Google</span>
                    </motion.button>
                  </motion.div>

                  <motion.div variants={itemVariants} className="flex items-center gap-3">
                    <span className="h-px flex-1 bg-sky-400/20" />
                    <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-sky-100/55">
                      OR USE EMAIL
                    </span>
                    <span className="h-px flex-1 bg-sky-400/20" />
                  </motion.div>

                  <motion.form
                    variants={itemVariants}
                    onSubmit={(e) => void handleBiometricEmailLink(e)}
                    className="space-y-2"
                  >
                    <div className="relative flex h-[40px] items-center rounded-full border border-sky-400/25 bg-[#050D21]/90 px-3.5 focus-within:border-sky-400">
                      <Mail className="h-3.5 w-3.5 shrink-0 text-sky-300/65" />
                      <input
                        type="email"
                        autoFocus
                        aria-label="Biometric link email address"
                        value={bioLinkEmail}
                        onChange={(e) => setBioLinkEmail(e.target.value)}
                        placeholder="Enter your email address"
                        className="ml-2.5 w-full bg-transparent text-[13px] text-white placeholder:text-sky-100/40 focus:outline-none"
                      />
                    </div>

                    <div className="relative flex h-[40px] items-center rounded-full border border-sky-400/25 bg-[#050D21]/90 px-3.5 focus-within:border-sky-400">
                      <Lock className="h-3.5 w-3.5 shrink-0 text-sky-300/65" />
                      <input
                        type="password"
                        aria-label="Optional password"
                        value={bioLinkPassword}
                        onChange={(e) => setBioLinkPassword(e.target.value)}
                        placeholder="Password (optional for fingerprint-only)"
                        className="ml-2.5 w-full bg-transparent text-[13px] text-white placeholder:text-sky-100/40 focus:outline-none"
                      />
                    </div>

                    {errorMsg && (
                      <div
                        role="alert"
                        className="rounded-2xl border border-rose-400/40 bg-rose-950/75 px-3 py-1.5 text-[11.5px] text-rose-200"
                      >
                        {errorMsg}
                      </div>
                    )}

                    <div className="flex items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setPendingBiometric(null);
                          setStep('auth');
                          setErrorMsg(null);
                        }}
                        className="inline-flex h-[42px] shrink-0 items-center justify-center gap-1 rounded-full border border-sky-400/30 bg-white/[0.05] px-4 text-[13px] font-medium text-sky-100 hover:bg-white/[0.1]"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>Back</span>
                      </button>

                      <motion.button
                        type="submit"
                        disabled={busyMode !== null}
                        whileHover={{ y: -1 }}
                        whileTap={{ scale: 0.975 }}
                        className="flex h-[42px] flex-1 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#38BDF8] px-4 text-[13.5px] font-semibold text-white shadow-[0_6px_24px_rgba(14,165,233,0.42)] hover:brightness-110 disabled:opacity-60"
                      >
                        {busyMode === 'email' ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <>
                            <span>Continue</span>
                            <ArrowRight className="h-4 w-4" />
                          </>
                        )}
                      </motion.button>
                    </div>
                  </motion.form>
                </motion.div>
              )}

              {/* STEP 2: New User Onboarding — Enter Your Name */}
              {step === 'onboarding-name' && (
                <motion.form
                  key="onboarding-name"
                  variants={slideGroupVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  onSubmit={handleNameContinue}
                  className="space-y-5 py-2"
                >
                  <motion.div variants={itemVariants} className="space-y-3">
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-[12px] font-semibold text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Login Successfully</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="h-1.5 flex-1 rounded-full bg-sky-400" />
                      <span className="h-1.5 flex-1 rounded-full bg-white/[0.14]" />
                    </div>
                    <span className="block text-[11px] font-semibold uppercase tracking-[0.1em] text-sky-300">
                      Step 1 of 2 · Welcome
                    </span>
                  </motion.div>

                  <motion.div variants={itemVariants}>
                    <h1 className="text-[28px] sm:text-[32px] font-bold leading-[1.08] tracking-[-0.03em] text-white">
                      Enter your name
                    </h1>
                    <p className="mt-2 text-[14px] text-sky-100/70">
                      Personalizes your greeting and how Loga ML AI addresses you.
                    </p>
                  </motion.div>

                  <motion.div variants={itemVariants}>
                    <label htmlFor="onboard-name" className="sr-only">
                      Enter your name
                    </label>
                    <div className="relative flex min-h-[52px] items-center rounded-2xl border border-sky-400/35 bg-[#040B1B]/85 px-4 focus-within:border-sky-400">
                      <UserRound className="h-4.5 w-4.5 shrink-0 text-sky-400" />
                      <input
                        id="onboard-name"
                        type="text"
                        autoFocus
                        value={userName}
                        onChange={(e) => setUserName(e.target.value)}
                        placeholder="e.g. Loga"
                        className="ml-3 w-full bg-transparent text-[16px] font-medium text-white placeholder:text-sky-100/35 focus:outline-none"
                      />
                    </div>
                  </motion.div>

                  {errorMsg && (
                    <div
                      role="alert"
                      className="rounded-2xl border border-rose-400/40 bg-rose-950/75 px-3.5 py-2 text-[12.5px] text-rose-200"
                    >
                      {errorMsg}
                    </div>
                  )}

                  <motion.div variants={itemVariants}>
                    <motion.button
                      type="submit"
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.975 }}
                      className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#38BDF8] px-5 text-[15px] font-semibold text-white shadow-[0_8px_28px_rgba(14,165,233,0.42)] hover:brightness-110"
                    >
                      <span>Continue</span>
                      <ArrowRight className="h-4 w-4" />
                    </motion.button>
                  </motion.div>
                </motion.form>
              )}

              {/* STEP 3: New User Onboarding — What is your age? */}
              {step === 'onboarding-age' && (
                <motion.form
                  key="onboarding-age"
                  variants={slideGroupVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  onSubmit={(e) => void handleAgeContinue(e)}
                  className="space-y-5 py-2"
                >
                  <motion.div variants={itemVariants} className="space-y-3">
                    <div className="flex items-center gap-2">
                      <span className="h-1.5 flex-1 rounded-full bg-sky-400" />
                      <span className="h-1.5 flex-1 rounded-full bg-sky-400" />
                    </div>
                    <span className="block text-[11px] font-semibold uppercase tracking-[0.1em] text-sky-300">
                      Step 2 of 2 · Almost ready
                    </span>
                  </motion.div>

                  <motion.div variants={itemVariants}>
                    <h1 className="text-[28px] sm:text-[32px] font-bold leading-[1.08] tracking-[-0.03em] text-white">
                      What is your age?
                    </h1>
                    <p className="mt-2 text-[14px] text-sky-100/70">
                      Helps Loga ML AI adapt explanations and tone for you, {userName.trim() || 'friend'}.
                    </p>
                  </motion.div>

                  <motion.div variants={itemVariants} className="space-y-3">
                    <label htmlFor="onboard-age" className="sr-only">
                      What is your age
                    </label>
                    <input
                      id="onboard-age"
                      type="number"
                      min={13}
                      max={120}
                      inputMode="numeric"
                      autoFocus
                      value={userAge}
                      onChange={(e) => setUserAge(e.target.value)}
                      placeholder="Enter your age (e.g. 22)"
                      className="min-h-[52px] w-full rounded-2xl border border-sky-400/35 bg-[#040B1B]/85 px-4 text-[16px] font-semibold text-white placeholder:font-normal placeholder:text-sky-100/35 focus:border-sky-400 focus:outline-none"
                    />

                    <div className="flex flex-wrap gap-2">
                      {[18, 21, 25, 30, 35].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setUserAge(String(preset))}
                          className={`min-h-[36px] rounded-full border px-3.5 text-[12px] font-medium transition-colors ${
                            userAge === String(preset)
                              ? 'border-sky-400 bg-sky-400/20 text-sky-200'
                              : 'border-sky-400/20 bg-white/[0.04] text-sky-100/75 hover:bg-white/[0.09]'
                          }`}
                        >
                          {preset} yrs
                        </button>
                      ))}
                    </div>
                  </motion.div>

                  {errorMsg && (
                    <div
                      role="alert"
                      className="rounded-2xl border border-rose-400/40 bg-rose-950/75 px-3.5 py-2 text-[12.5px] text-rose-200"
                    >
                      {errorMsg}
                    </div>
                  )}

                  <motion.div variants={itemVariants} className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setStep('onboarding-name');
                      }}
                      className="inline-flex min-h-[50px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-sky-400/30 bg-white/[0.05] px-4 text-[13.5px] font-medium text-sky-100 hover:bg-white/[0.1]"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>Back</span>
                    </button>

                    <motion.button
                      type="submit"
                      disabled={busyMode === 'onboarding'}
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.975 }}
                      className="flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#38BDF8] px-5 text-[15px] font-semibold text-white shadow-[0_8px_28px_rgba(14,165,233,0.42)] hover:brightness-110 disabled:opacity-60"
                    >
                      {busyMode === 'onboarding' ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <>
                          <span>Continue</span>
                          <ArrowRight className="h-4 w-4" />
                        </>
                      )}
                    </motion.button>
                  </motion.div>
                </motion.form>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* RIGHT COLUMN: Loga ML AI Logo floating over Glowing Earth Horizon (Desktop lg+) */}
        <motion.aside
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.55, delay: 0.1, ease: EASE_COSMIC }}
          className="relative hidden lg:col-span-7 lg:flex flex-col items-center justify-center text-center"
        >
          {/* Earth Horizon Backdrop + Floating User Logo */}
          <div className="relative w-full max-w-[540px]">
            <div
              aria-hidden="true"
              className="cosmic-aura-ring pointer-events-none absolute inset-x-10 top-6 bottom-12 rounded-full bg-sky-500/24 blur-3xl"
            />
            <div className="relative flex h-[230px] xl:h-[268px] w-full items-center justify-center overflow-hidden rounded-[28px]">
              <img
                src="/loga-earth-bg.jpg"
                alt="Earth horizon in deep space"
                className="absolute inset-0 h-full w-full object-cover object-[50%_58%]"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#020715] via-transparent to-[#020715]/45" />
              <div className="pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-[#020715] to-transparent" />
              <div className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-[#020715] to-transparent" />
              <motion.img
                src="/loga-ml-mark-clear.png"
                alt="Loga ML AI Logo"
                animate={{ y: [0, -7, 0] }}
                transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
                className="relative z-10 -mt-6 h-[150px] xl:h-[175px] w-auto object-contain drop-shadow-[0_0_36px_rgba(56,189,248,0.8)]"
              />
            </div>

            <div className="-mt-10 relative z-10 flex flex-col items-center">
              <h2 className="text-[38px] xl:text-[44px] font-black italic leading-none tracking-[-0.03em] text-white drop-shadow-[0_4px_24px_rgba(14,165,233,0.45)]">
                Loga ML{' '}
                <span className="inline-block pr-2 bg-gradient-to-r from-[#38BDF8] to-[#0EA5E9] bg-clip-text text-transparent">
                  AI
                </span>
              </h2>
              <p className="mt-1 text-[13.5px] font-medium italic text-sky-100/85">
                Your Intelligence. Your AI.{' '}
                <span className="text-[#38BDF8]">Your World.</span>
              </p>
            </div>
          </div>

          {/* Value Proposition + 4 Feature Badges */}
          <div className="mt-3.5 w-full max-w-[560px] space-y-3">
            <div>
              <h3 className="text-[18px] font-bold tracking-[-0.02em] text-white">
                Powerful <span className="text-[#38BDF8]">AI</span> Chatbot for Everyone
              </h3>
              <p className="mt-0.5 text-[12.5px] font-medium tracking-[0.06em] text-sky-100/65">
                Chat · Learn · Create · Innovate
              </p>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {FEATURE_PILLS.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="flex flex-col items-center rounded-2xl border border-sky-400/22 bg-[#07112A]/80 px-2 py-2.5 text-center backdrop-blur-xl shadow-[0_8px_24px_rgba(2,6,23,0.5)]"
                  >
                    <Icon className={`h-3.5 w-3.5 ${feat.iconColor}`} />
                    <span className="mt-1 text-[11px] font-semibold leading-tight text-white">
                      {feat.title}
                    </span>
                    <span className="mt-0.5 text-[9.5px] leading-tight text-sky-100/55">
                      {feat.sub}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/30 bg-[#061128]/85 px-4 py-1.5 text-[12px] font-medium text-sky-100 shadow-[0_0_24px_rgba(14,165,233,0.2)]">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                <span>Let&apos;s Build a Smarter Tomorrow Together</span>
              </div>
            </div>
          </div>
        </motion.aside>
      </div>
    </motion.section>
  );
};

export default LoginScreen;
