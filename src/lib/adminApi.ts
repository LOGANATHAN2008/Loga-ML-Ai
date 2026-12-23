import {
  AdminOverviewData,
  AppUpdateConfig,
  DEFAULT_SITE_CONFIG,
  GeminiModelInfo,
  ProviderId,
  SiteConfig,
} from '../types/ember';
import { apiUrl } from './apiConfig';
import {
  deleteUserFromFirestore,
  fetchSiteConfigFromFirestore,
  publishAppUpdateToFirestore,
  publishSiteConfigToFirestore,
  upsertUserToFirestore,
} from './realtimeAdmin';

const ADMIN_TOKEN_SS_KEY = 'ember_admin_session_token';

export function getStoredAdminToken(): string {
  try {
    return sessionStorage.getItem(ADMIN_TOKEN_SS_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredAdminToken(token: string): void {
  try {
    if (token) sessionStorage.setItem(ADMIN_TOKEN_SS_KEY, token);
    else sessionStorage.removeItem(ADMIN_TOKEN_SS_KEY);
  } catch {
    // Ignore storage failure
  }
}

export function applySiteConfigToDocument(cfg: SiteConfig, activeTheme?: string): void {
  if (typeof document === 'undefined') return;
  document.title = cfg.appName || DEFAULT_SITE_CONFIG.appName;
  const root = document.documentElement;
  const resolvedTheme = activeTheme || root.getAttribute('data-theme') || 'light';
  const isDefaultBlue =
    !cfg.accentColor || cfg.accentColor.toUpperCase() === '#2563EB';
  if (resolvedTheme === 'ember' && isDefaultBlue) {
    root.style.setProperty('--ember-orange', '#F07A00');
    root.style.setProperty('--ember-core', '#D93A00');
    root.style.setProperty('--ember-red', '#7A0600');
    return;
  }
  root.style.setProperty('--ember-orange', cfg.accentColor || '#2563EB');
  root.style.setProperty('--ember-core', cfg.accentSecondary || '#0EA5E9');
  root.style.setProperty('--ember-red', cfg.glowColor || '#1D4ED8');
}

export async function fetchPublicSiteConfig(): Promise<SiteConfig> {
  const fsCfg = await fetchSiteConfigFromFirestore();
  if (fsCfg) {
    return { ...DEFAULT_SITE_CONFIG, ...fsCfg };
  }
  const res = await fetch(apiUrl('/api/site-config'));
  if (!res.ok) return { ...DEFAULT_SITE_CONFIG };
  const data = (await res.json().catch(() => ({}))) as { siteConfig?: SiteConfig };
  return data.siteConfig ? { ...DEFAULT_SITE_CONFIG, ...data.siteConfig } : { ...DEFAULT_SITE_CONFIG };
}

export class AdminAuthError extends Error {
  locked: boolean;
  lockoutUntil: number;
  remainingSeconds: number;
  attemptsRemaining?: number;

  constructor(
    message: string,
    opts?: {
      locked?: boolean;
      lockoutUntil?: number;
      remainingSeconds?: number;
      attemptsRemaining?: number;
    },
  ) {
    super(message);
    this.name = 'AdminAuthError';
    this.locked = Boolean(opts?.locked);
    this.lockoutUntil = Number(opts?.lockoutUntil || 0);
    this.remainingSeconds = Number(opts?.remainingSeconds || 0);
    this.attemptsRemaining = opts?.attemptsRemaining;
  }
}

export interface AdminAuthStatus {
  authenticated: boolean;
  hasCustomPasscode: boolean;
  hasBiometricRegistered: boolean;
  registeredCredentialIds: string[];
  locked?: boolean;
  lockoutUntil?: number;
  remainingSeconds?: number;
}

export async function fetchAdminStatus(token: string): Promise<AdminAuthStatus> {
  const res = await fetch(apiUrl('/api/admin/status'), {
    headers: token ? { 'x-admin-token': token } : {},
  });
  if (!res.ok) {
    return {
      authenticated: false,
      hasCustomPasscode: false,
      hasBiometricRegistered: false,
      registeredCredentialIds: [],
      locked: false,
      lockoutUntil: 0,
      remainingSeconds: 0,
    };
  }
  return (await res.json()) as AdminAuthStatus;
}

export interface AdminStageResponse {
  ok: boolean;
  stageToken: string;
  email: string;
  hasBiometricRegistered?: boolean;
}

interface LockoutPayload {
  locked?: boolean;
  lockoutUntil?: number;
  remainingSeconds?: number;
  attemptsRemaining?: number;
  error?: string;
}

export async function loginAdminWithEmail(
  email: string,
  password: string,
): Promise<AdminStageResponse> {
  const res = await fetch(apiUrl('/api/admin/auth/email'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<AdminStageResponse> & LockoutPayload;
  if (!res.ok || !data.stageToken) {
    throw new AdminAuthError(data.error || 'Admin email/password sign-in failed.', data);
  }
  return data as AdminStageResponse;
}

export async function loginAdminWithGoogleToken(
  idToken: string,
): Promise<AdminStageResponse> {
  const res = await fetch(apiUrl('/api/admin/auth/google'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken }),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<AdminStageResponse> & LockoutPayload;
  if (!res.ok || !data.stageToken) {
    throw new AdminAuthError(data.error || 'Google Admin verification failed.', data);
  }
  return data as AdminStageResponse;
}

export async function enrollAdminBiometricOnServer(
  stageToken: string,
  credentialIdB64Url: string,
  publicKeySpkiB64?: string,
  deviceLabel?: string,
): Promise<void> {
  const res = await fetch(apiUrl('/api/admin/auth/biometric-enroll'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ stageToken, credentialIdB64Url, publicKeySpkiB64, deviceLabel }),
  });
  const data = (await res.json().catch(() => ({}))) as LockoutPayload;
  if (!res.ok) {
    throw new AdminAuthError(data.error || 'Failed to save admin biometric key.', data);
  }
}

export async function verifyAdminBiometricOnServer(
  credentialIdB64Url: string,
  stageToken?: string,
): Promise<AdminStageResponse> {
  const res = await fetch(apiUrl('/api/admin/auth/biometric-verify'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ credentialIdB64Url, stageToken }),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<AdminStageResponse> & LockoutPayload;
  if (!res.ok || !data.stageToken) {
    throw new AdminAuthError(data.error || 'Biometric admin verification failed.', data);
  }
  return data as AdminStageResponse;
}

export async function verifyAdminSecurePin(
  stageToken: string,
  securePassword: string,
): Promise<{
  token: string;
  hasCustomPasscode: boolean;
}> {
  const res = await fetch(apiUrl('/api/admin/auth/verify-pin'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ stageToken, securePassword }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    token?: string;
    hasCustomPasscode?: boolean;
  } & LockoutPayload;
  if (!res.ok || !data.token) {
    throw new AdminAuthError(data.error || 'Incorrect Secure Password.', data);
  }
  setStoredAdminToken(data.token);
  return { token: data.token, hasCustomPasscode: Boolean(data.hasCustomPasscode) };
}

export async function loginAdminPasscode(passcode: string): Promise<{
  token: string;
  hasCustomPasscode: boolean;
}> {
  const res = await fetch(apiUrl('/api/admin/login'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    token?: string;
    hasCustomPasscode?: boolean;
  } & LockoutPayload;
  if (!res.ok || !data.token) {
    throw new AdminAuthError(data.error || 'Admin sign-in failed.', data);
  }
  setStoredAdminToken(data.token);
  return { token: data.token, hasCustomPasscode: Boolean(data.hasCustomPasscode) };
}

export async function logoutAdminSession(token: string): Promise<void> {
  setStoredAdminToken('');
  await fetch(apiUrl('/api/admin/logout'), {
    method: 'POST',
    headers: token ? { 'x-admin-token': token } : {},
  }).catch(() => {});
}

export async function fetchAdminOverview(token: string): Promise<AdminOverviewData> {
  const res = await fetch(apiUrl('/api/admin/overview'), {
    headers: { 'x-admin-token': token },
  });
  const data = (await res.json().catch(() => ({}))) as AdminOverviewData & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Failed to load admin overview (${res.status}).`);
  }
  return data;
}

export async function saveAdminSiteConfig(
  token: string,
  patch: Partial<SiteConfig>,
): Promise<SiteConfig> {
  const res = await fetch(apiUrl('/api/admin/config'), {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'x-admin-token': token,
    },
    body: JSON.stringify({ siteConfig: patch }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    siteConfig?: SiteConfig;
    error?: string;
  };
  if (!res.ok || !data.siteConfig) {
    throw new Error(data.error || 'Could not save site configuration.');
  }
  void publishSiteConfigToFirestore(data.siteConfig);
  return data.siteConfig;
}

export async function saveAdminAppUpdate(
  token: string,
  patch: Partial<AppUpdateConfig>,
): Promise<{ appUpdate: AppUpdateConfig; cloudSaved: boolean }> {
  const res = await fetch(apiUrl('/api/admin/app-update'), {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'x-admin-token': token,
    },
    body: JSON.stringify({ appUpdate: patch }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    appUpdate?: AppUpdateConfig;
    error?: string;
  };
  if (!res.ok || !data.appUpdate) {
    throw new Error(data.error || 'Could not save app update settings.');
  }
  const cloudSaved = await publishAppUpdateToFirestore(data.appUpdate);
  return { appUpdate: data.appUpdate, cloudSaved };
}

export async function resetAdminSiteConfig(token: string): Promise<SiteConfig> {
  const res = await fetch(apiUrl('/api/admin/reset-config'), {
    method: 'POST',
    headers: { 'x-admin-token': token },
  });
  const data = (await res.json().catch(() => ({}))) as {
    siteConfig?: SiteConfig;
    error?: string;
  };
  if (!res.ok || !data.siteConfig) {
    throw new Error(data.error || 'Could not reset configuration.');
  }
  return data.siteConfig;
}

export async function updateAdminDefaultKey(
  token: string,
  payload: {
    action: 'verify-save' | 'update-model' | 'disable' | 'reset-env';
    provider?: ProviderId;
    apiKey?: string;
    defaultModel?: string;
  },
): Promise<{ overview: AdminOverviewData; models?: GeminiModelInfo[] }> {
  const res = await fetch(apiUrl('/api/admin/default-key'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-admin-token': token,
    },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as {
    overview?: AdminOverviewData;
    models?: GeminiModelInfo[];
    error?: string;
  };
  if (!res.ok || !data.overview) {
    throw new Error(data.error || 'Could not update default API key.');
  }
  return { overview: data.overview, models: data.models };
}

export async function updateAdminPasscode(
  token: string,
  currentPasscode: string,
  newPasscode: string,
): Promise<void> {
  const res = await fetch(apiUrl('/api/admin/password'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-admin-token': token,
    },
    body: JSON.stringify({ currentPasscode, newPasscode }),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Failed to update admin passcode.');
  }
}

export async function deleteAdminShare(token: string, shareId: string): Promise<void> {
  const res = await fetch(apiUrl(`/api/admin/shares/${encodeURIComponent(shareId)}`), {
    method: 'DELETE',
    headers: { 'x-admin-token': token },
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Could not remove shared chat.');
  }
}

export async function deleteAdminUser(token: string, uid: string): Promise<void> {
  void deleteUserFromFirestore(uid);
  const res = await fetch(apiUrl(`/api/admin/users/${encodeURIComponent(uid)}`), {
    method: 'DELETE',
    headers: { 'x-admin-token': token },
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Could not remove user from directory.');
  }
}

export async function syncUserDirectoryRecord(payload: {
  uid: string;
  fullName: string;
  callMe?: string;
  email: string;
  age?: number;
  workType?: string;
  providerId: string;
  chatCount: number;
  messageCount: number;
  isLoginEvent?: boolean;
}): Promise<void> {
  if (!payload.uid || payload.uid === 'anon') return;
  // Write to both Firestore (persistent real-time across Vercel & APKs) and server API
  await Promise.allSettled([
    upsertUserToFirestore(payload),
    fetch(apiUrl('/api/users/sync'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  ]);
}
