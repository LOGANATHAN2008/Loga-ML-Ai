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
  Rocket,
  ShieldAlert,
  ShieldCheck,
  Star,
  Zap,
} from 'lucide-react';
import {
  BiometricSupportStatus,
  checkBiometricAvailability,
  enrollAdminBiometric,
  loadLocalAdminBiometrics,
  verifyAdminBiometric,
} from '../lib/biometrics';
import {
  getCurrentFirebaseIdToken,
  isFirebaseConfigured,
  loginWithGoogle,
  signOutFirebase,
} from '../lib/firebase';
import {
  AdminAuthError,
  AdminAuthStatus,
  enrollAdminBiometricOnServer,
  loginAdminWithEmail,
  loginAdminWithGoogleToken,
  verifyAdminBiometricOnServer,
  verifyAdminSecurePin,
} from '../lib/adminApi';
import { DEFAULT_SITE_CONFIG, SiteConfig } from '../types/ember';

interface AdminLoginScreenProps {
  siteConfig?: SiteConfig;
  adminStatus: AdminAuthStatus;
  onAuthenticated: (token: string, hasCustomPasscode: boolean) => Promise<void> | void;
  onExitAdmin: () => void;
}

type AdminStep = 'login' | 'biometric' | 'secure-pin';

const EASE_COSMIC: [number, number, number, number] = [0.22, 1, 0.36, 1];

const FEATURE_PILLS = [
  { icon: Zap, title: 'Live Controls', sub: 'Theme & Branding', iconColor: 'text-amber-400' },
  { icon: ShieldCheck, title: '3-Step Security', sub: 'Google + Bio + PIN', iconColor: 'text-sky-400' },
  { icon: Rocket, title: 'API Key Control', sub: 'Swap Keys Live', iconColor: 'text-rose-400' },
  { icon: InfinityIcon, title: 'Full Custom', sub: 'Real-Time Sync', iconColor: 'text-cyan-400' },
];

const slideGroupVariants: Variants = {
  initial: { opacity: 0, x: 24 },
  animate: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.36, ease: EASE_COSMIC, staggerChildren: 0.045 },
  },
  exit: {
    opacity: 0,
    x: -24,
    transition: { duration: 0.22, ease: EASE_COSMIC },
  },
};

const itemVariants: Variants = {
  initial: { opacity: 0, y: 10 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.34, ease: EASE_COSMIC },
  },
};

function GoogleGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 5.04c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.95 2.04 14.68 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.34 2.59C6.31 6.99 8.93 5.04 12 5.04z"
      />
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#FBBC05"
        d="M5.52 14.34a6.62 6.62 0 0 1 0-4.68V7.07H2.18a10.97 10.97 0 0 0 0 9.86l3.34-2.59z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-3.07 0-5.69-1.95-6.48-4.62H2.18v2.59C3.99 20.53 7.7 23 12 23z"
      />
    </svg>
  );
}

export const AdminLoginScreen: React.FC<AdminLoginScreenProps> = ({
  siteConfig = DEFAULT_SITE_CONFIG,
  adminStatus,
  onAuthenticated,
  onExitAdmin,
}) => {
  const [step, setStep] = useState<AdminStep>('login');
  const [stageToken, setStageToken] = useState('');
  const [verifiedEmail, setVerifiedEmail] = useState('');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [securePin, setSecurePin] = useState('');
  const [showPin, setShowPin] = useState(false);

  const [bioVerifiedInFlow, setBioVerifiedInFlow] = useState(false);
  const [busyMode, setBusyMode] = useState<'google' | 'biometric' | 'email' | 'pin' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [lockoutUntil, setLockoutUntil] = useState<number>(() =>
    adminStatus.locked && adminStatus.lockoutUntil ? adminStatus.lockoutUntil : 0,
  );
  const [lockRemainingSec, setLockRemainingSec] = useState<number>(() =>
    adminStatus.locked && adminStatus.remainingSeconds ? adminStatus.remainingSeconds : 0,
  );

  useEffect(() => {
    if (adminStatus.locked && adminStatus.lockoutUntil && adminStatus.lockoutUntil > Date.now()) {
      setLockoutUntil(adminStatus.lockoutUntil);
    }
  }, [adminStatus.locked, adminStatus.lockoutUntil]);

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
        setErrorMsg(null);
      } else {
        setLockRemainingSec(rem);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [lockoutUntil]);

  const isLocked = lockRemainingSec > 0;
  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const applyAdminAuthError = (err: unknown, fallback: string) => {
    if (err instanceof AdminAuthError && err.locked) {
      const until =
        err.lockoutUntil > Date.now()
          ? err.lockoutUntil
          : Date.now() + Math.max(1, err.remainingSeconds || 300) * 1000;
      setLockoutUntil(until);
      setStageToken('');
      setStep('login');
      setErrorMsg(
        err.message ||
          'Security Warning: 5 incorrect attempts detected. Locked for 5 minutes.',
      );
      return;
    }
    setErrorMsg(err instanceof Error ? err.message : fallback);
  };

  const [bioSupport, setBioSupport] = useState<BiometricSupportStatus>({
    checked: false,
    available: false,
    reason: 'unsupported',
    hardwareLabel: 'Fingerprint / Biometric',
    unavailableMessage: '',
  });
  const [localBioCount, setLocalBioCount] = useState(() => loadLocalAdminBiometrics().length);

  useEffect(() => {
    let active = true;
    void checkBiometricAvailability().then((status) => {
      if (active) setBioSupport(status);
    });
    return () => {
      active = false;
    };
  }, []);

  const hasEnrolledAdminBiometric =
    adminStatus.hasBiometricRegistered || localBioCount > 0;

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    if (isLocked) return;
    if (!email.trim() || !password) {
      setErrorMsg('Enter your admin email and password.');
      return;
    }
    setBusyMode('email');
    try {
      const res = await loginAdminWithEmail(email, password);
      setStageToken(res.stageToken);
      setVerifiedEmail(res.email);
      setBioVerifiedInFlow(false);
      setStatusMsg('Login Successfully');
      setStep('biometric');
    } catch (err) {
      applyAdminAuthError(err, 'Admin sign-in failed.');
    } finally {
      setBusyMode(null);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    if (isLocked) return;
    if (!isFirebaseConfigured()) {
      setErrorMsg('Firebase is not configured yet. Sign in with your admin email & password below.');
      return;
    }
    setBusyMode('google');
    try {
      await loginWithGoogle();
      const idToken = await getCurrentFirebaseIdToken();
      if (!idToken) {
        throw new Error('Could not read verified Google ID token. Please try again.');
      }
      const res = await loginAdminWithGoogleToken(idToken);
      setStageToken(res.stageToken);
      setVerifiedEmail(res.email);
      setBioVerifiedInFlow(false);
      setStatusMsg('Login Successfully');
      setStep('biometric');
    } catch (err) {
      await signOutFirebase().catch(() => {});
      applyAdminAuthError(err, 'Access denied. This account is not authorized for Admin access.');
    } finally {
      setBusyMode(null);
    }
  };

  const handleQuickBiometricSignIn = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    if (!bioSupport.available) {
      setErrorMsg(
        bioSupport.unavailableMessage ||
          'Unavailable — No fingerprint/biometric sensor detected on this device.',
      );
      return;
    }
    if (!hasEnrolledAdminBiometric) {
      setErrorMsg(
        'No Admin Biometric enrolled yet. Sign in with your authorized Admin account first, then add Biometric.',
      );
      return;
    }
    setBusyMode('biometric');
    try {
      const credId = await verifyAdminBiometric(adminStatus.registeredCredentialIds);
      const res = await verifyAdminBiometricOnServer(credId);
      setStageToken(res.stageToken);
      setVerifiedEmail(res.email);
      setBioVerifiedInFlow(true);
      setStatusMsg('Biometric Verified');
      setStep('secure-pin');
    } catch (err) {
      applyAdminAuthError(err, 'Biometric verification failed.');
    } finally {
      setBusyMode(null);
    }
  };

  const handleAddOrVerifyBiometricStep = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    if (!bioSupport.available) {
      setErrorMsg(
        bioSupport.unavailableMessage ||
          'Unavailable — No fingerprint/biometric sensor detected on this device.',
      );
      return;
    }
    setBusyMode('biometric');
    try {
      const enrolled = await enrollAdminBiometric();
      await enrollAdminBiometricOnServer(
        stageToken,
        enrolled.credentialIdB64Url,
        enrolled.publicKeySpkiB64,
        enrolled.deviceLabel,
      );
      setLocalBioCount(loadLocalAdminBiometrics().length);
      setBioVerifiedInFlow(true);
      setStatusMsg('Biometric added & verified!');
      setStep('secure-pin');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not add biometric.');
    } finally {
      setBusyMode(null);
    }
  };

  const handleVerifySecurePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (isLocked) return;
    if (!securePin.trim()) {
      setErrorMsg('Enter your Secure Password.');
      return;
    }
    setBusyMode('pin');
    try {
      const res = await verifyAdminSecurePin(stageToken, securePin);
      setSecurePin('');
      await onAuthenticated(res.token, res.hasCustomPasscode);
    } catch (err) {
      applyAdminAuthError(err, 'Incorrect Secure Password.');
    } finally {
      setBusyMode(null);
    }
  };

  return (
    <motion.section
      key="admin-cosmic-login"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 0.985, filter: 'blur(12px)' }}
      transition={{ duration: 0.36, ease: EASE_COSMIC }}
      className="cosmic-login-bg no-scrollbar relative z-20 flex h-dvh w-full flex-col justify-center gap-2 overflow-x-hidden overflow-y-auto px-3.5 pt-[calc(var(--safe-top)+8px)] pb-[calc(var(--safe-bottom)+10px)] lg:px-8 lg:py-4"
    >
      {/* Cosmic Starfield & Earth Horizon Backdrop */}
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

      {/* Mobile Header (< lg) */}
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

            <button
              type="button"
              onClick={onExitAdmin}
              className="absolute top-2 left-2 z-20 inline-flex h-8 items-center gap-1 rounded-full border border-sky-400/30 bg-[#061026]/85 px-2.5 text-[11px] font-medium text-sky-100"
            >
              <ArrowLeft className="h-3 w-3" />
              <span>App</span>
            </button>

            <motion.img
              src="/loga-ml-mark-clear.png"
              alt={`${siteConfig.appName} Logo`}
              animate={{ y: [0, -4, 0] }}
              transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
              className="relative z-10 -mt-2 h-[72px] min-[380px]:h-[80px] w-auto object-contain drop-shadow-[0_0_24px_rgba(56,189,248,0.8)]"
            />
          </div>

          <h2 className="-mt-4 relative z-10 text-[23px] font-extrabold italic leading-tight tracking-[-0.03em] text-white drop-shadow-[0_2px_14px_rgba(14,165,233,0.45)]">
            {siteConfig.appName}{' '}
            <span className="inline-block pr-1.5 bg-gradient-to-r from-[#38BDF8] to-[#0EA5E9] bg-clip-text text-transparent">
              Admin
            </span>
          </h2>
          <p className="text-[11px] font-medium italic tracking-[0.01em] text-sky-100/80">
            Authorized Admin Access Only
          </p>
        </div>
      </motion.div>

      {/* Main Grid: Left Cosmic Auth Card + Right Earth Showcase */}
      <div className="relative z-10 mx-auto grid w-full max-w-[1060px] shrink-0 grid-cols-1 items-center gap-6 lg:grid-cols-12">
        <div className="mx-auto w-full max-w-[400px] lg:col-span-5 lg:max-w-[410px]">
          <div className="cosmic-card relative overflow-hidden rounded-[24px] p-4 sm:p-5 lg:px-6 lg:py-5 backdrop-blur-2xl">
            {/* Desktop Top Brand Bar */}
            <div className="mb-3.5 hidden items-center justify-between gap-2.5 lg:flex">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-sky-400/40 bg-[#071535]/90 p-1 shadow-[0_0_18px_rgba(56,189,248,0.38)]">
                  <img
                    src="/loga-ml-mark-clear.png"
                    alt={`${siteConfig.appName} logo`}
                    className="h-full w-full object-contain drop-shadow-[0_0_10px_rgba(56,189,248,0.6)]"
                  />
                </div>
                <div>
                  <span className="block text-[16px] font-extrabold italic leading-tight tracking-[-0.02em] text-white">
                    {siteConfig.appName}{' '}
                    <span className="inline-block pr-1 text-[#38BDF8]">Admin</span>
                  </span>
                  <span className="block text-[10.5px] italic text-sky-100/65">
                    Authorized Control Center
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={onExitAdmin}
                className="inline-flex h-8 items-center gap-1 rounded-full border border-sky-400/30 bg-white/[0.05] px-3 text-[11px] font-medium text-sky-100 hover:bg-white/[0.1]"
              >
                <ArrowLeft className="h-3 w-3" />
                <span>App</span>
              </button>
            </div>

            <AnimatePresence mode="wait">
              {/* STEP 1: ADMIN SIGN IN (Google / Biometric / Email+Password — no Guest) */}
              {step === 'login' && (
                <motion.div
                  key="admin-step-login"
                  variants={slideGroupVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  className="space-y-3"
                >
                  <motion.div variants={itemVariants} className="text-center lg:text-left">
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-400/12 px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-sky-300">
                      <ShieldCheck className="h-3 w-3" />
                      <span>Admin Sign In</span>
                    </div>
                    <h1 className="mt-2 text-[22px] sm:text-[24px] lg:text-[26px] font-bold leading-[1.1] tracking-[-0.03em] text-white">
                      Welcome <span className="italic text-[#38BDF8]">Back!</span>
                    </h1>
                    <p className="mt-0.5 text-[12px] lg:text-[12.5px] text-sky-100/70">
                      Sign in with your authorized Admin account to continue.
                    </p>
                  </motion.div>

                  {/* Continue with Google + Continue with Biometric */}
                  <motion.div variants={itemVariants} className="space-y-2">
                    <motion.button
                      type="button"
                      disabled={busyMode !== null || isLocked}
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.975 }}
                      onClick={() => void handleGoogleSignIn()}
                      className="flex h-[40px] w-full items-center justify-center gap-2 rounded-full bg-[#F7EFEA] px-4 text-[13px] lg:text-[13.5px] font-semibold text-[#0B1120] shadow-[0_6px_20px_rgba(255,255,255,0.14)] transition-all hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {busyMode === 'google' ? (
                        <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
                      ) : (
                        <GoogleGlyph />
                      )}
                      <span>Continue with Google</span>
                    </motion.button>

                    <motion.button
                      type="button"
                      disabled={busyMode !== null || isLocked}
                      aria-disabled={!bioSupport.available || isLocked}
                      title={
                        bioSupport.available
                          ? `Unlock with ${bioSupport.hardwareLabel}`
                          : bioSupport.unavailableMessage || 'Biometric sensor unavailable'
                      }
                      whileHover={bioSupport.available ? { y: -1 } : undefined}
                      whileTap={bioSupport.available ? { scale: 0.98 } : { scale: 0.99 }}
                      onClick={() => void handleQuickBiometricSignIn()}
                      className={`flex h-[40px] w-full items-center justify-between gap-2 rounded-full border px-3.5 text-[12.5px] lg:text-[13px] font-medium transition-all ${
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
                          {hasEnrolledAdminBiometric ? 'Fingerprint' : 'Setup'}
                        </span>
                      ) : null}
                    </motion.button>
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
                    onSubmit={(e) => void handleEmailSignIn(e)}
                    className="space-y-2"
                  >
                    <div className="relative flex h-[40px] items-center rounded-full border border-sky-400/25 bg-[#050D21]/90 px-3.5 transition-colors focus-within:border-sky-400">
                      <Mail className="h-3.5 w-3.5 shrink-0 text-sky-300/65" />
                      <input
                        id="admin-email-input"
                        type="email"
                        autoComplete="email"
                        aria-label="Admin Email Address"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Enter admin email address"
                        className="ml-2.5 w-full bg-transparent text-[13px] text-white placeholder:text-sky-100/40 focus:outline-none"
                      />
                    </div>

                    <div className="relative flex h-[40px] items-center rounded-full border border-sky-400/25 bg-[#050D21]/90 px-3.5 transition-colors focus-within:border-sky-400">
                      <Lock className="h-3.5 w-3.5 shrink-0 text-sky-300/65" />
                      <input
                        id="admin-password-input"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        aria-label="Admin Password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter admin password"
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

                    {isLocked ? (
                      <div
                        role="alert"
                        className="flex items-start gap-2.5 rounded-2xl border border-amber-400/45 bg-gradient-to-r from-rose-950/90 to-amber-950/75 px-3.5 py-2.5 text-[12px] text-amber-100 shadow-[0_6px_22px_rgba(244,63,94,0.2)]"
                      >
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400 animate-pulse" />
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-amber-200">
                            Security Warning · Locked (5 mins)
                          </p>
                          <p className="mt-0.5 text-[11.5px] text-rose-100/85">
                            Too many incorrect password attempts. Try again in{' '}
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

                    <motion.button
                      type="submit"
                      disabled={busyMode !== null || isLocked}
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.975 }}
                      className="flex h-[42px] w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#38BDF8] px-4 text-[13.5px] lg:text-[14px] font-semibold text-white shadow-[0_6px_24px_rgba(14,165,233,0.42)] transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {busyMode === 'email' ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : isLocked ? (
                        <>
                          <Lock className="h-4 w-4" />
                          <span>Locked ({formatCountdown(lockRemainingSec)})</span>
                        </>
                      ) : (
                        <>
                          <LogIn className="h-4 w-4" />
                          <span>Sign In</span>
                        </>
                      )}
                    </motion.button>
                  </motion.form>
                </motion.div>
              )}

              {/* STEP 2: LOGIN SUCCESSFULLY -> ADD BIOMETRIC */}
              {step === 'biometric' && (
                <motion.div
                  key="admin-step-biometric"
                  variants={slideGroupVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  className="space-y-4 py-1"
                >
                  <motion.div variants={itemVariants} className="space-y-2">
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-[12px] font-semibold text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Login Successfully</span>
                    </div>
                    <h1 className="text-[24px] font-bold leading-[1.1] tracking-[-0.03em] text-white">
                      Add <span className="italic text-[#38BDF8]">Biometric</span>
                    </h1>
                    <p className="text-[12.5px] text-sky-100/75">
                      Verified <strong className="text-white">{verifiedEmail}</strong>. Enroll your{' '}
                      {bioSupport.hardwareLabel} to secure Admin Studio.
                    </p>
                  </motion.div>

                  <motion.div variants={itemVariants} className="space-y-2.5">
                    <motion.button
                      type="button"
                      disabled={busyMode !== null || isLocked}
                      aria-disabled={!bioSupport.available || isLocked}
                      whileHover={bioSupport.available ? { y: -1 } : undefined}
                      whileTap={bioSupport.available ? { scale: 0.98 } : undefined}
                      onClick={() => void handleAddOrVerifyBiometricStep()}
                      className={`flex h-[48px] w-full items-center justify-between gap-2 rounded-full border px-4 text-[13.5px] font-semibold transition-all ${
                        bioSupport.available
                          ? 'border-sky-400/50 bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#38BDF8] text-white shadow-[0_8px_26px_rgba(14,165,233,0.4)] hover:brightness-110 disabled:opacity-60'
                          : 'cursor-not-allowed border-white/[0.12] bg-[#060E20]/80 text-sky-100/55'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        {busyMode === 'biometric' ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Fingerprint className="h-5 w-5" />
                        )}
                        <span>Add Biometric</span>
                      </span>

                      {bioSupport.checked && !bioSupport.available ? (
                        <span className="rounded-full border border-rose-400/35 bg-rose-500/15 px-2.5 py-0.5 text-[10.5px] font-semibold text-rose-300">
                          Unavailable
                        </span>
                      ) : (
                        <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[10.5px]">
                          Fingerprint
                        </span>
                      )}
                    </motion.button>

                    {errorMsg && (
                      <div
                        role="alert"
                        className="rounded-2xl border border-rose-400/40 bg-rose-950/75 px-3 py-2 text-[12px] text-rose-200"
                      >
                        {errorMsg}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setStep('login');
                          setStageToken('');
                          setErrorMsg(null);
                          setStatusMsg(null);
                        }}
                        className="inline-flex h-10 items-center gap-1 rounded-full border border-sky-400/25 bg-white/[0.04] px-3.5 text-[12px] font-medium text-sky-100/80 hover:bg-white/[0.1]"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>Switch account</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setErrorMsg(null);
                          setStep('secure-pin');
                        }}
                        className="inline-flex h-10 items-center gap-1 rounded-full border border-sky-400/30 bg-sky-400/12 px-4 text-[12.5px] font-semibold text-sky-200 hover:bg-sky-400/20"
                      >
                        <span>Continue to Secure Password</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </motion.div>
                </motion.div>
              )}

              {/* STEP 3: SECURE PASSWORD (1453) */}
              {step === 'secure-pin' && (
                <motion.form
                  key="admin-step-pin"
                  variants={slideGroupVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  onSubmit={(e) => void handleVerifySecurePin(e)}
                  className="space-y-4 py-1"
                >
                  <motion.div variants={itemVariants} className="space-y-2">
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-[11.5px] font-semibold text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>
                        {bioVerifiedInFlow
                          ? `${verifiedEmail} · Biometric Verified`
                          : statusMsg || `Verified · ${verifiedEmail}`}
                      </span>
                    </div>
                    <h1 className="text-[24px] font-bold leading-[1.1] tracking-[-0.03em] text-white">
                      Secure <span className="italic text-[#38BDF8]">Password</span>
                    </h1>
                    <p className="text-[12.5px] text-sky-100/75">
                      Enter your Admin Secure Password to unlock {siteConfig.appName} Control Center.
                    </p>
                  </motion.div>

                  <motion.div variants={itemVariants}>
                    <label htmlFor="admin-secure-pin" className="sr-only">
                      Admin Secure Password
                    </label>
                    <div className="flex h-[48px] items-center rounded-full border border-sky-400/35 bg-[#040B1B]/90 px-4 focus-within:border-sky-400">
                      <KeyRound className="h-4 w-4 shrink-0 text-[#38BDF8]" />
                      <input
                        id="admin-secure-pin"
                        type={showPin ? 'text' : 'password'}
                        inputMode="numeric"
                        autoFocus
                        value={securePin}
                        onChange={(e) => setSecurePin(e.target.value)}
                        placeholder="Enter secure password…"
                        className="ml-3 flex-1 bg-transparent text-[15px] font-semibold tracking-[0.12em] text-white placeholder:font-normal placeholder:tracking-normal placeholder:text-sky-100/40 focus:outline-none"
                      />
                      <button
                        type="button"
                        aria-label={showPin ? 'Hide secure password' : 'Show secure password'}
                        onClick={() => setShowPin((v) => !v)}
                        className="p-1 text-sky-100/55 hover:text-white"
                      >
                        {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </motion.div>

                  {errorMsg && (
                    <div
                      role="alert"
                      className="rounded-2xl border border-rose-400/40 bg-rose-950/75 px-3 py-2 text-[12px] text-rose-200"
                    >
                      {errorMsg}
                    </div>
                  )}

                  <motion.div variants={itemVariants} className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setStep('login');
                        setStageToken('');
                      }}
                      className="inline-flex h-[46px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-sky-400/30 bg-white/[0.05] px-4 text-[13px] font-medium text-sky-100 hover:bg-white/[0.1]"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>Back</span>
                    </button>

                    <motion.button
                      type="submit"
                      disabled={busyMode === 'pin' || !securePin.trim()}
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.975 }}
                      className="flex h-[46px] flex-1 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#38BDF8] px-5 text-[14px] font-semibold text-white shadow-[0_8px_28px_rgba(14,165,233,0.42)] hover:brightness-110 disabled:opacity-60"
                    >
                      {busyMode === 'pin' ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          <ShieldCheck className="h-4 w-4" />
                          <span>Unlock Admin</span>
                        </>
                      )}
                    </motion.button>
                  </motion.div>
                </motion.form>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* RIGHT COLUMN: Cosmic Earth Showcase (matches main login page) */}
        <motion.aside
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.55, delay: 0.1, ease: EASE_COSMIC }}
          className="relative hidden lg:col-span-7 lg:flex flex-col items-center justify-center text-center"
        >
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
                alt={`${siteConfig.appName} Logo`}
                animate={{ y: [0, -7, 0] }}
                transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
                className="relative z-10 -mt-6 h-[150px] xl:h-[175px] w-auto object-contain drop-shadow-[0_0_36px_rgba(56,189,248,0.8)]"
              />
            </div>

            <div className="-mt-10 relative z-10 flex flex-col items-center">
              <h2 className="text-[38px] xl:text-[44px] font-black italic leading-none tracking-[-0.03em] text-white drop-shadow-[0_4px_24px_rgba(14,165,233,0.45)]">
                {siteConfig.appName}{' '}
                <span className="inline-block pr-2 bg-gradient-to-r from-[#38BDF8] to-[#0EA5E9] bg-clip-text text-transparent">
                  Admin
                </span>
              </h2>
              <p className="mt-1 text-[13.5px] font-medium italic text-sky-100/85">
                Command Center · Branding ·{' '}
                <span className="text-[#38BDF8]">API Key Control</span>
              </p>
            </div>
          </div>

          <div className="mt-3.5 w-full max-w-[560px] space-y-3">
            <div>
              <h3 className="text-[18px] font-bold tracking-[-0.02em] text-white">
                Complete <span className="text-[#38BDF8]">Admin</span> Studio
              </h3>
              <p className="mt-0.5 text-[12.5px] font-medium tracking-[0.06em] text-sky-100/65">
                Customize Everything · Live Sync · Zero Downtime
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
                <span>Protected by Google Auth, Biometric &amp; Secure Password</span>
              </div>
            </div>
          </div>
        </motion.aside>
      </div>
    </motion.section>
  );
};
