import { registerPlugin } from '@capacitor/core';
import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  GoogleAuthProvider,
  User,
  UserCredential,
  createUserWithEmailAndPassword,
  getAdditionalUserInfo,
  getAuth,
  getRedirectResult,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInAnonymously,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { AuthUserSummary } from '../types/ember';
import { isNativeApp } from './apiConfig';
import {
  clearActiveBiometricSession,
  loadActiveBiometricSession,
} from './biometrics';

interface NativeGoogleAuthPluginInterface {
  getConfiguration(options?: { serverClientId?: string }): Promise<{
    configured: boolean;
    source: 'js' | 'google_services' | 'none';
  }>;
  signIn(options?: { serverClientId?: string }): Promise<{
    idToken: string;
    email?: string;
    displayName?: string;
    photoUrl?: string;
  }>;
  signOut(): Promise<void>;
}

const NativeGoogleAuth = registerPlugin<NativeGoogleAuthPluginInterface>('NativeGoogleAuth');

function readGoogleWebClientId(): string {
  return (import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID || '').trim();
}

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

export interface OnboardingRecord {
  completed: boolean;
  name: string;
  age: number;
  completedAt: number;
}

const CONFIG_LS_KEY = 'loga_firebase_web_config_v1';
const ONBOARDING_PREFIX = 'loga_onboarding_v1_';
const GUEST_LS_KEY = 'loga_guest_session_v1';

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;

function readEnvConfig(): Partial<FirebaseWebConfig> {
  return {
    apiKey: (import.meta.env.VITE_FIREBASE_API_KEY || '').trim(),
    authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '').trim(),
    projectId: (import.meta.env.VITE_FIREBASE_PROJECT_ID || '').trim(),
    storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '').trim(),
    messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim(),
    appId: (import.meta.env.VITE_FIREBASE_APP_ID || '').trim(),
  };
}

export function loadStoredFirebaseConfig(): FirebaseWebConfig | null {
  try {
    const raw = localStorage.getItem(CONFIG_LS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FirebaseWebConfig>;
    if (parsed.apiKey && parsed.authDomain && parsed.projectId && parsed.appId) {
      return parsed as FirebaseWebConfig;
    }
  } catch {
    // Ignore malformed local storage
  }
  return null;
}

export function getActiveFirebaseConfig(): FirebaseWebConfig | null {
  const env = readEnvConfig();
  if (env.apiKey && env.authDomain && env.projectId && env.appId) {
    return env as FirebaseWebConfig;
  }
  return loadStoredFirebaseConfig();
}

export function isFirebaseConfigured(): boolean {
  return Boolean(getActiveFirebaseConfig());
}

/**
 * Extracts Firebase config keys from either JSON or a Firebase Console JS snippet:
 * `const firebaseConfig = { apiKey: "...", authDomain: "...", ... };`
 */
export function parseFirebaseConfigSnippet(input: string): FirebaseWebConfig | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  try {
    const jsonParsed = JSON.parse(trimmed) as Partial<FirebaseWebConfig>;
    if (jsonParsed.apiKey && jsonParsed.authDomain && jsonParsed.projectId && jsonParsed.appId) {
      return {
        apiKey: jsonParsed.apiKey.trim(),
        authDomain: jsonParsed.authDomain.trim(),
        projectId: jsonParsed.projectId.trim(),
        storageBucket: jsonParsed.storageBucket?.trim(),
        messagingSenderId: jsonParsed.messagingSenderId?.trim(),
        appId: jsonParsed.appId.trim(),
      };
    }
  } catch {
    // Fallback to regex extraction from JS object literal
  }

  const pick = (key: keyof FirebaseWebConfig): string => {
    const re = new RegExp(`["']?${key}["']?\\s*:\\s*["'\`]([^"'\`]+)["'\`]`, 'i');
    return trimmed.match(re)?.[1]?.trim() || '';
  };

  const apiKey = pick('apiKey');
  const authDomain = pick('authDomain');
  const projectId = pick('projectId');
  const appId = pick('appId');
  if (!apiKey || !authDomain || !projectId || !appId) {
    return null;
  }

  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket: pick('storageBucket') || undefined,
    messagingSenderId: pick('messagingSenderId') || undefined,
    appId,
  };
}

export function saveFirebaseWebConfig(config: FirebaseWebConfig): void {
  localStorage.setItem(CONFIG_LS_KEY, JSON.stringify(config));
  cachedApp = null;
  cachedAuth = null;
}

export function clearStoredFirebaseWebConfig(): void {
  localStorage.removeItem(CONFIG_LS_KEY);
  cachedApp = null;
  cachedAuth = null;
}

export function getFirebaseAuthInstance(): Auth | null {
  const cfg = getActiveFirebaseConfig();
  if (!cfg) return null;

  if (cachedAuth) return cachedAuth;

  try {
    if (getApps().length > 0) {
      cachedApp = getApp();
    } else {
      cachedApp = initializeApp(cfg);
    }
    cachedAuth = getAuth(cachedApp);
    return cachedAuth;
  } catch {
    return null;
  }
}

export function mapFirebaseUser(user: User, isNewUser?: boolean): AuthUserSummary {
  return {
    uid: user.uid,
    email: user.email || '',
    displayName: user.displayName || '',
    photoURL: user.photoURL || '',
    providerId: user.providerData[0]?.providerId || 'password',
    isNewUser,
  };
}

export function getOnboardingRecord(uid: string): OnboardingRecord | null {
  if (!uid) return null;
  try {
    const raw = localStorage.getItem(`${ONBOARDING_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OnboardingRecord;
    return parsed?.completed ? parsed : null;
  } catch {
    return null;
  }
}

export function saveOnboardingRecord(uid: string, name: string, age: number): OnboardingRecord {
  const record: OnboardingRecord = {
    completed: true,
    name: name.trim(),
    age,
    completedAt: Date.now(),
  };
  if (uid) {
    localStorage.setItem(`${ONBOARDING_PREFIX}${uid}`, JSON.stringify(record));
  }
  return record;
}

export function clearOnboardingRecord(uid: string): void {
  if (!uid) return;
  try {
    localStorage.removeItem(`${ONBOARDING_PREFIX}${uid}`);
  } catch {
    // Ignore storage removal errors
  }
}

export function mapFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const msg = err instanceof Error ? err.message : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before finishing.';
    case 'auth/cancelled-popup-request':
      return 'Sign-in request was cancelled. Please try again.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by the browser. Redirecting to Google Sign-In…';
    case 'auth/unauthorized-domain':
      return 'Add this domain (e.g. localhost) under Firebase Console → Authentication → Settings → Authorized domains.';
    case 'auth/operation-not-allowed':
      return 'Enable this sign-in provider (Google, GitHub, Microsoft, or Email) under Firebase Console → Authentication → Sign-in method.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in provider. Try signing in with Google or Email instead.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Double-check your credentials or create an account.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Switch to Sign In instead.';
    case 'auth/weak-password':
      return 'Password should be at least 6 characters long.';
    case 'auth/too-many-requests':
      return 'Too many sign-in attempts. Please wait a minute and try again.';
    case 'auth/network-request-failed':
      return 'Network error while connecting to Firebase. Check your internet connection.';
    case 'auth/invalid-api-key':
      return 'Firebase API key is invalid. Check your Firebase config and try again.';
    default:
      return msg || 'Authentication failed. Please try again.';
  }
}

export async function loginWithGoogle(): Promise<AuthUserSummary> {
  const auth = getFirebaseAuthInstance();
  if (!auth) {
    throw new Error('Firebase is not configured yet.');
  }

  if (isNativeApp()) {
    try {
      const nativeResult = await NativeGoogleAuth.signIn({
        serverClientId: readGoogleWebClientId(),
      });
      if (!nativeResult?.idToken) {
        throw new Error('Google did not return a valid ID token. Please try again.');
      }
      const credential = GoogleAuthProvider.credential(nativeResult.idToken);
      const cred: UserCredential = await signInWithCredential(auth, credential);
      const info = getAdditionalUserInfo(cred);
      const isNew = Boolean(info?.isNewUser) || !getOnboardingRecord(cred.user.uid);
      return mapFirebaseUser(cred.user, isNew);
    } catch (err) {
      throw new Error(mapFirebaseAuthError(err));
    }
  }

  const provider = new GoogleAuthProvider();
  provider.addScope('profile');
  provider.addScope('email');
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    const cred: UserCredential = await signInWithPopup(auth, provider);
    const info = getAdditionalUserInfo(cred);
    const isNew = Boolean(info?.isNewUser) || !getOnboardingRecord(cred.user.uid);
    return mapFirebaseUser(cred.user, isNew);
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    if (code === 'auth/popup-blocked') {
      await signInWithRedirect(auth, provider);
    }
    throw new Error(mapFirebaseAuthError(err));
  }
}

export function loadGuestSession(): AuthUserSummary | null {
  try {
    const raw = localStorage.getItem(GUEST_LS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthUserSummary;
    if (!parsed?.uid) return null;
    return {
      ...parsed,
      isNewUser: !getOnboardingRecord(parsed.uid),
    };
  } catch {
    return null;
  }
}

function createLocalGuestSession(): AuthUserSummary {
  const existing = loadGuestSession();
  if (existing) return existing;
  const guest: AuthUserSummary = {
    uid: `guest-${Date.now().toString(36)}`,
    email: '',
    displayName: '',
    photoURL: '',
    providerId: 'guest',
    isNewUser: true,
  };
  localStorage.setItem(GUEST_LS_KEY, JSON.stringify(guest));
  return guest;
}

export async function loginAsGuest(): Promise<AuthUserSummary> {
  const auth = getFirebaseAuthInstance();
  if (auth) {
    try {
      const cred = await signInAnonymously(auth);
      const isNew = Boolean(getAdditionalUserInfo(cred)?.isNewUser) || !getOnboardingRecord(cred.user.uid);
      return {
        ...mapFirebaseUser(cred.user, isNew),
        providerId: 'anonymous',
      };
    } catch {
      // Fallback gracefully if Anonymous provider is not yet enabled in Firebase Console
      return createLocalGuestSession();
    }
  }
  return createLocalGuestSession();
}

export async function checkGoogleRedirectResult(): Promise<AuthUserSummary | null> {
  if (isNativeApp()) return null;
  const auth = getFirebaseAuthInstance();
  if (!auth) return null;
  try {
    const cred = await getRedirectResult(auth);
    if (!cred?.user) return null;
    const info = getAdditionalUserInfo(cred);
    const isNew = Boolean(info?.isNewUser) || !getOnboardingRecord(cred.user.uid);
    return mapFirebaseUser(cred.user, isNew);
  } catch {
    return null;
  }
}

export async function loginWithEmail(email: string, password: string): Promise<AuthUserSummary> {
  const auth = getFirebaseAuthInstance();
  if (!auth) {
    throw new Error('Firebase is not configured yet.');
  }
  try {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    const isNew = !getOnboardingRecord(cred.user.uid);
    return mapFirebaseUser(cred.user, isNew);
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function registerWithEmail(email: string, password: string): Promise<AuthUserSummary> {
  const auth = getFirebaseAuthInstance();
  if (!auth) {
    throw new Error('Firebase is not configured yet.');
  }
  try {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    return mapFirebaseUser(cred.user, true);
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function requestPasswordReset(email: string): Promise<void> {
  const auth = getFirebaseAuthInstance();
  if (!auth) {
    throw new Error('Firebase is not configured yet.');
  }
  try {
    await sendPasswordResetEmail(auth, email.trim());
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function updateFirebaseDisplayName(name: string): Promise<void> {
  const auth = getFirebaseAuthInstance();
  if (!auth?.currentUser) return;
  try {
    await updateProfile(auth.currentUser, { displayName: name.trim() });
  } catch {
    // Non-fatal if offline or mocked
  }
}

export async function signOutFirebase(): Promise<void> {
  clearActiveBiometricSession();
  try {
    localStorage.removeItem(GUEST_LS_KEY);
  } catch {
    // Ignore storage errors
  }
  if (isNativeApp()) {
    await NativeGoogleAuth.signOut().catch(() => {});
  }
  const auth = getFirebaseAuthInstance();
  if (!auth) return;
  try {
    await signOut(auth);
  } catch {
    // Ignore errors during sign out cleanup
  }
}

export async function getCurrentFirebaseIdToken(): Promise<string | null> {
  const auth = getFirebaseAuthInstance();
  if (!auth?.currentUser) return null;
  try {
    return await auth.currentUser.getIdToken(true);
  } catch {
    return null;
  }
}

export function subscribeFirebaseAuth(
  onUser: (user: AuthUserSummary | null) => void,
): () => void {
  const auth = getFirebaseAuthInstance();
  const fallbackSession = () => loadActiveBiometricSession() ?? loadGuestSession();
  if (!auth) {
    onUser(fallbackSession());
    return () => {};
  }
  return onAuthStateChanged(auth, (fbUser) => {
    if (!fbUser) {
      onUser(fallbackSession());
      return;
    }
    const hasDone = Boolean(getOnboardingRecord(fbUser.uid));
    onUser(mapFirebaseUser(fbUser, !hasDone));
  });
}
