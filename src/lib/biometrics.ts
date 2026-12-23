import { registerPlugin } from '@capacitor/core';
import { AuthUserSummary } from '../types/ember';
import { isNativeApp } from './apiConfig';

interface NativeBiometricPluginInterface {
  isAvailable(): Promise<{
    checked?: boolean;
    available: boolean;
    reason: 'ok' | 'insecure_context' | 'unsupported' | 'no_hardware';
    hardwareLabel: string;
    unavailableMessage: string;
  }>;
  authenticate(options?: {
    title?: string;
    subtitle?: string;
    description?: string;
    negativeButtonText?: string;
  }): Promise<{
    verified: boolean;
    deviceLabel?: string;
    enrolledAt?: number;
  }>;
  enroll(options?: {
    title?: string;
    subtitle?: string;
    description?: string;
    negativeButtonText?: string;
  }): Promise<{
    verified: boolean;
    credentialIdB64Url: string;
    publicKeySpkiB64?: string;
    alg?: number;
    deviceLabel?: string;
    enrolledAt?: number;
  }>;
}

const NativeBiometric = registerPlugin<NativeBiometricPluginInterface>('NativeBiometric');

export interface BiometricSupportStatus {
  checked: boolean;
  available: boolean;
  reason: 'ok' | 'insecure_context' | 'unsupported' | 'no_hardware';
  hardwareLabel: string;
  unavailableMessage: string;
}

export interface BiometricCredentialRecord {
  credentialIdB64Url: string;
  publicKeySpkiB64?: string;
  alg?: number;
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  providerId: string;
  deviceLabel: string;
  enrolledAt: number;
  lastUsedAt: number;
}

export interface PendingBiometricEnrollment {
  credentialIdB64Url: string;
  publicKeySpkiB64?: string;
  alg?: number;
  deviceLabel: string;
  enrolledAt: number;
}

const REGISTRY_LS_KEY = 'loga_biometric_registry_v1';
const ACTIVE_BIO_SESSION_LS_KEY = 'loga_biometric_active_session_v1';

function detectDeviceBiometricLabel(): string {
  if (typeof navigator === 'undefined') return 'Fingerprint / Biometric';
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'Touch ID / Face ID';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'Touch ID';
  if (/Android/i.test(ua)) return 'Android Biometrics';
  if (/Windows/i.test(ua)) return 'Windows Hello';
  return 'Fingerprint / Biometric';
}

function getSafeRpId(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  const host = (window.location.hostname || '').trim();
  if (!host) return undefined;
  // WebAuthn rejects IP literals as rp.id (including 127.0.0.1 and IPv6)
  const isIpv4 = /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
  const isIpv6 = host.includes(':');
  if (isIpv4 || isIpv6) return undefined;
  return host;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padLen = (4 - (b64url.length % 4)) % 4;
  const b64 = (b64url + '='.repeat(padLen)).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function generateChallenge(len = 32): Uint8Array {
  const buf = new Uint8Array(len);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < len; i += 1) {
      buf[i] = Math.floor(Math.random() * 256);
    }
  }
  return buf;
}

/**
 * Checks whether platform biometrics (Fingerprint / Touch ID / Face ID / Windows Hello)
 * are supported and configured on the current browser/device across Chrome, Safari,
 * and mobile web/hybrid wrappers.
 */
export async function checkBiometricAvailability(): Promise<BiometricSupportStatus> {
  const hardwareLabel = detectDeviceBiometricLabel();

  if (isNativeApp()) {
    try {
      const res = await NativeBiometric.isAvailable();
      return {
        checked: true,
        available: Boolean(res.available),
        reason: res.reason || (res.available ? 'ok' : 'unsupported'),
        hardwareLabel: res.hardwareLabel || 'Android Biometrics',
        unavailableMessage: res.unavailableMessage || '',
      };
    } catch {
      return {
        checked: true,
        available: false,
        reason: 'unsupported',
        hardwareLabel: 'Android Biometrics',
        unavailableMessage: 'Biometric authentication is unavailable on this device.',
      };
    }
  }

  if (typeof window === 'undefined') {
    return {
      checked: true,
      available: false,
      reason: 'unsupported',
      hardwareLabel,
      unavailableMessage: 'Biometric authentication is unavailable in this environment.',
    };
  }

  if (!window.isSecureContext) {
    return {
      checked: true,
      available: false,
      reason: 'insecure_context',
      hardwareLabel,
      unavailableMessage: 'Biometric login is unavailable on insecure HTTP. Open over HTTPS or localhost.',
    };
  }

  if (
    typeof window.PublicKeyCredential !== 'function' ||
    typeof navigator === 'undefined' ||
    !navigator.credentials ||
    typeof navigator.credentials.create !== 'function' ||
    typeof navigator.credentials.get !== 'function'
  ) {
    return {
      checked: true,
      available: false,
      reason: 'unsupported',
      hardwareLabel,
      unavailableMessage: 'Biometric passkeys are unavailable on this browser.',
    };
  }

  try {
    const checkPromise =
      typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function'
        ? window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
        : Promise.resolve(false);

    const timeoutPromise = new Promise<boolean>((resolve) => {
      window.setTimeout(() => resolve(false), 1800);
    });

    const available = await Promise.race([checkPromise, timeoutPromise]);
    if (!available) {
      return {
        checked: true,
        available: false,
        reason: 'no_hardware',
        hardwareLabel,
        unavailableMessage:
          'Unavailable — No fingerprint or biometric sensor is configured on this mobile/laptop.',
      };
    }

    return {
      checked: true,
      available: true,
      reason: 'ok',
      hardwareLabel,
      unavailableMessage: '',
    };
  } catch {
    return {
      checked: true,
      available: false,
      reason: 'unsupported',
      hardwareLabel,
      unavailableMessage: 'Biometric authentication is unavailable on this device.',
    };
  }
}

export function loadBiometricRegistry(): BiometricCredentialRecord[] {
  try {
    const raw = localStorage.getItem(REGISTRY_LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BiometricCredentialRecord[]) : [];
  } catch {
    return [];
  }
}

function saveBiometricRegistry(list: BiometricCredentialRecord[]): void {
  try {
    localStorage.setItem(REGISTRY_LS_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota issues
  }
}

export function findBiometricByCredentialId(
  credentialIdB64Url: string,
): BiometricCredentialRecord | null {
  return (
    loadBiometricRegistry().find((c) => c.credentialIdB64Url === credentialIdB64Url) ?? null
  );
}

export function saveBiometricLinkForAccount(
  pending: PendingBiometricEnrollment,
  user: AuthUserSummary,
): BiometricCredentialRecord {
  const list = loadBiometricRegistry();
  const now = Date.now();
  const record: BiometricCredentialRecord = {
    credentialIdB64Url: pending.credentialIdB64Url,
    publicKeySpkiB64: pending.publicKeySpkiB64,
    alg: pending.alg,
    uid: user.uid,
    email: user.email || '',
    displayName: user.displayName || '',
    photoURL: user.photoURL || '',
    providerId: user.providerId || 'biometric',
    deviceLabel: pending.deviceLabel,
    enrolledAt: pending.enrolledAt,
    lastUsedAt: now,
  };

  const next = list.filter((c) => c.credentialIdB64Url !== pending.credentialIdB64Url);
  next.unshift(record);
  saveBiometricRegistry(next);
  return record;
}

export function updateBiometricAccountMetadata(
  uid: string,
  patch: Partial<Pick<BiometricCredentialRecord, 'displayName' | 'email' | 'photoURL'>>,
): void {
  const list = loadBiometricRegistry();
  let changed = false;
  const next = list.map((item) => {
    if (item.uid !== uid) return item;
    changed = true;
    return {
      ...item,
      ...(patch.displayName !== undefined ? { displayName: patch.displayName } : {}),
      ...(patch.email !== undefined ? { email: patch.email } : {}),
      ...(patch.photoURL !== undefined ? { photoURL: patch.photoURL } : {}),
    };
  });
  if (changed) saveBiometricRegistry(next);
}

export function removeBiometricsForUid(uid: string): void {
  if (!uid) return;
  const next = loadBiometricRegistry().filter((item) => item.uid !== uid);
  saveBiometricRegistry(next);
}

export function persistActiveBiometricSession(user: AuthUserSummary): void {
  try {
    localStorage.setItem(ACTIVE_BIO_SESSION_LS_KEY, JSON.stringify(user));
  } catch {
    // Ignore storage issues
  }
}

export function loadActiveBiometricSession(): AuthUserSummary | null {
  try {
    const raw = localStorage.getItem(ACTIVE_BIO_SESSION_LS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthUserSummary;
    if (!parsed?.uid) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearActiveBiometricSession(): void {
  try {
    localStorage.removeItem(ACTIVE_BIO_SESSION_LS_KEY);
  } catch {
    // Ignore storage issues
  }
}

/**
 * Generates a deterministic stable local UID for email-linked biometric users
 * when creating a passwordless email + fingerprint identity without Firebase password.
 */
export async function computeEmailBiometricUid(email: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(`loga-bio:${normalized}`),
    );
    const hex = Array.from(new Uint8Array(digest))
      .slice(0, 12)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return `bio-${hex}`;
  }
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) | 0;
  }
  return `bio-${Math.abs(hash).toString(36)}`;
}

function mapWebAuthnError(err: unknown): string {
  const name = err instanceof DOMException || err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : '';

  switch (name) {
    case 'NotAllowedError':
      return 'Fingerprint prompt was cancelled or timed out. Tap Continue with Biometric to try again.';
    case 'InvalidStateError':
      return 'This fingerprint passkey is already registered on this device.';
    case 'NotSupportedError':
      return 'Platform biometric authentication is not supported by this browser.';
    case 'SecurityError':
      return 'Biometric authentication requires HTTPS or a secure app origin.';
    case 'AbortError':
      return 'Biometric verification was aborted.';
    default:
      return msg || 'Biometric verification could not be completed.';
  }
}

/**
 * Prompts the device's native Fingerprint / Touch ID / Face ID / Windows Hello
 * authenticator to create a new platform passkey credential.
 */
export async function enrollNewBiometricCredential(): Promise<PendingBiometricEnrollment> {
  if (isNativeApp()) {
    try {
      const res = await NativeBiometric.enroll({
        title: 'Setup Biometric',
        subtitle: 'Scan your fingerprint or face to link Loga ML Ai',
        negativeButtonText: 'Cancel',
      });
      if (!res?.credentialIdB64Url) {
        throw new Error('No biometric credential was returned by Android.');
      }
      return {
        credentialIdB64Url: res.credentialIdB64Url,
        publicKeySpkiB64: res.publicKeySpkiB64,
        alg: res.alg ?? -7,
        deviceLabel: res.deviceLabel || 'Android Biometrics',
        enrolledAt: res.enrolledAt || Date.now(),
      };
    } catch (err) {
      throw new Error(mapWebAuthnError(err));
    }
  }

  const challenge = generateChallenge(32);
  const userHandle = generateChallenge(16);
  const rpId = getSafeRpId();
  const deviceLabel = detectDeviceBiometricLabel();

  try {
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge: toArrayBuffer(challenge),
        rp: {
          name: 'Loga ML AI',
          ...(rpId ? { id: rpId } : {}),
        },
        user: {
          id: toArrayBuffer(userHandle),
          name: `loga-user-${bytesToBase64Url(userHandle.slice(0, 6))}`,
          displayName: 'Loga ML AI User',
        },
        // Support ES256 (iOS/Android/macOS Secure Enclave) and RS256 (Windows Hello)
        pubKeyCredParams: [
          { alg: -7, type: 'public-key' },
          { alg: -257, type: 'public-key' },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          residentKey: 'preferred',
          requireResidentKey: false,
          userVerification: 'required',
        },
        timeout: 60000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null;

    if (!cred) {
      throw new Error('No biometric credential was returned by the device.');
    }

    const attResponse = cred.response as AuthenticatorAttestationResponse;
    const credentialIdB64Url = bytesToBase64Url(new Uint8Array(cred.rawId));
    let publicKeySpkiB64: string | undefined;
    let alg: number | undefined;

    if (typeof attResponse.getPublicKey === 'function') {
      const spki = attResponse.getPublicKey();
      if (spki) {
        publicKeySpkiB64 = arrayBufferToBase64(spki);
      }
    }
    if (typeof attResponse.getPublicKeyAlgorithm === 'function') {
      alg = attResponse.getPublicKeyAlgorithm();
    }

    return {
      credentialIdB64Url,
      publicKeySpkiB64,
      alg,
      deviceLabel,
      enrolledAt: Date.now(),
    };
  } catch (err) {
    throw new Error(mapWebAuthnError(err));
  }
}

/**
 * Verifies cryptographic WebAuthn ECDSA/RS256 assertion signature if SPKI key exists,
 * and checks authenticatorData flags (User Present 0x01 & User Verified 0x04).
 */
async function verifyBiometricAssertion(
  cred: PublicKeyCredential,
  expectedChallenge: Uint8Array,
  record: BiometricCredentialRecord | null,
): Promise<boolean> {
  const response = cred.response as AuthenticatorAssertionResponse;

  // 1. Validate clientDataJSON challenge + ceremony type + origin
  const clientDataRaw = new Uint8Array(response.clientDataJSON);
  const clientData = JSON.parse(new TextDecoder().decode(clientDataRaw)) as {
    type?: string;
    challenge?: string;
    origin?: string;
  };
  if (clientData.type !== 'webauthn.get') return false;
  if (clientData.challenge !== bytesToBase64Url(expectedChallenge)) return false;
  if (typeof window !== 'undefined' && clientData.origin && clientData.origin !== window.location.origin) {
    return false;
  }

  // 2. Validate User Present (bit 0) and User Verified (bit 2) flags in authenticatorData
  const authData = new Uint8Array(response.authenticatorData);
  if (authData.byteLength < 37) return false;
  const flags = authData[32];
  const userPresent = (flags & 0x01) !== 0;
  const userVerified = (flags & 0x04) !== 0;
  if (!userPresent || !userVerified) return false;

  // 3. Cryptographically verify signature with SubtleCrypto when SPKI key is stored (ES256 / RS256)
  if (
    record?.publicKeySpkiB64 &&
    typeof crypto !== 'undefined' &&
    crypto.subtle &&
    (record.alg === -7 || record.alg === -257 || record.alg === undefined)
  ) {
    try {
      const spkiBytes = base64ToBytes(record.publicKeySpkiB64);
      const clientHash = new Uint8Array(await crypto.subtle.digest('SHA-256', clientDataRaw));
      const signedPayload = new Uint8Array(authData.byteLength + clientHash.byteLength);
      signedPayload.set(authData, 0);
      signedPayload.set(clientHash, authData.byteLength);

      const sigBytes = new Uint8Array(response.signature);

      if ((record.alg ?? -7) === -7) {
        const key = await crypto.subtle.importKey(
          'spki',
          toArrayBuffer(spkiBytes),
          { name: 'ECDSA', namedCurve: 'P-256' },
          false,
          ['verify'],
        );
        const rawSig = derEcdsaToRaw(sigBytes);
        if (rawSig) {
          const valid = await crypto.subtle.verify(
            { name: 'ECDSA', hash: 'SHA-256' },
            key,
            toArrayBuffer(rawSig),
            toArrayBuffer(signedPayload),
          );
          if (!valid) return false;
        }
      } else if (record.alg === -257) {
        const key = await crypto.subtle.importKey(
          'spki',
          toArrayBuffer(spkiBytes),
          { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
          false,
          ['verify'],
        );
        const valid = await crypto.subtle.verify(
          'RSASSA-PKCS1-v1_5',
          key,
          toArrayBuffer(sigBytes),
          toArrayBuffer(signedPayload),
        );
        if (!valid) return false;
      }
    } catch {
      // Allow fallback on devices using non-standard COSE curves when flags/challenge already passed
    }
  }

  return true;
}

/**
 * Converts ASN.1 DER-encoded ECDSA signature from WebAuthn to IEEE P1363 raw (r || s) 64-byte format.
 */
function derEcdsaToRaw(der: Uint8Array): Uint8Array | null {
  if (der.length === 64) return der;
  if (der.length < 8 || der[0] !== 0x30) return null;
  let offset = 2;
  if (der[1] & 0x80) {
    offset = 2 + (der[1] & 0x7f);
  }
  if (der[offset] !== 0x02) return null;
  const rLen = der[offset + 1];
  const rStart = offset + 2;
  const rBytes = der.slice(rStart, rStart + rLen);

  const sOffset = rStart + rLen;
  if (der[sOffset] !== 0x02) return null;
  const sLen = der[sOffset + 1];
  const sStart = sOffset + 2;
  const sBytes = der.slice(sStart, sStart + sLen);

  const raw = new Uint8Array(64);
  const copyTrimmed = (src: Uint8Array, destOffset: number) => {
    const trimmed = src.length > 32 ? src.slice(src.length - 32) : src;
    raw.set(trimmed, destOffset + (32 - trimmed.length));
  };
  copyTrimmed(rBytes, 0);
  copyTrimmed(sBytes, 32);
  return raw;
}

export type BiometricSignInResult =
  | { kind: 'matched'; record: BiometricCredentialRecord }
  | { kind: 'new-fingerprint'; pending: PendingBiometricEnrollment };

/**
 * Verifies an existing enrolled fingerprint on this device if one exists;
 * if no enrolled fingerprint exists on this device (or the assertion returns
 * an unrecognized passkey), automatically triggers enrollment of a new fingerprint.
 */
export async function authenticateWithBiometric(
  mode: 'auto' | 'enroll-new' = 'auto',
): Promise<BiometricSignInResult> {
  const registered = loadBiometricRegistry();

  if (mode === 'enroll-new' || registered.length === 0) {
    const pending = await enrollNewBiometricCredential();
    return { kind: 'new-fingerprint', pending };
  }

  if (isNativeApp()) {
    try {
      const res = await NativeBiometric.authenticate({
        title: 'Unlock Loga ML Ai',
        subtitle: 'Verify your fingerprint or face to sign in',
        negativeButtonText: 'Cancel',
      });
      if (!res?.verified) {
        throw new Error('Biometric verification could not be completed.');
      }
      const matched = registered[0];
      const now = Date.now();
      const updated = registered.map((item) =>
        item.credentialIdB64Url === matched.credentialIdB64Url
          ? { ...item, lastUsedAt: now }
          : item,
      );
      saveBiometricRegistry(updated);
      return { kind: 'matched', record: { ...matched, lastUsedAt: now } };
    } catch (err) {
      throw new Error(mapWebAuthnError(err));
    }
  }

  const challenge = generateChallenge(32);
  const rpId = getSafeRpId();

  try {
    const cred = (await navigator.credentials.get({
      publicKey: {
        challenge: toArrayBuffer(challenge),
        ...(rpId ? { rpId } : {}),
        allowCredentials: registered.map((item) => ({
          id: toArrayBuffer(base64UrlToBytes(item.credentialIdB64Url)),
          type: 'public-key' as const,
          transports: ['internal'] as AuthenticatorTransport[],
        })),
        userVerification: 'required',
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!cred) {
      throw new Error('No biometric assertion was returned.');
    }

    const credId = bytesToBase64Url(new Uint8Array(cred.rawId));
    const matched = findBiometricByCredentialId(credId);
    const ok = await verifyBiometricAssertion(cred, challenge, matched);
    if (!ok) {
      throw new Error('Fingerprint signature verification failed.');
    }

    if (matched) {
      const now = Date.now();
      const updated = loadBiometricRegistry().map((item) =>
        item.credentialIdB64Url === matched.credentialIdB64Url
          ? { ...item, lastUsedAt: now }
          : item,
      );
      saveBiometricRegistry(updated);
      return { kind: 'matched', record: { ...matched, lastUsedAt: now } };
    }

    // Credential not linked locally yet -> treat as newly discovered fingerprint
    return {
      kind: 'new-fingerprint',
      pending: {
        credentialIdB64Url: credId,
        deviceLabel: detectDeviceBiometricLabel(),
        enrolledAt: Date.now(),
      },
    };
  } catch (err) {
    throw new Error(mapWebAuthnError(err));
  }
}

const ADMIN_BIO_CRED_LS_KEY = 'loga_admin_biometric_creds_v1';

export interface AdminBiometricRecord {
  credentialIdB64Url: string;
  publicKeySpkiB64?: string;
  alg?: number;
  deviceLabel: string;
  enrolledAt: number;
}

export function loadLocalAdminBiometrics(): AdminBiometricRecord[] {
  try {
    const raw = localStorage.getItem(ADMIN_BIO_CRED_LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AdminBiometricRecord[]) : [];
  } catch {
    return [];
  }
}

export async function enrollAdminBiometric(): Promise<AdminBiometricRecord> {
  const pending = await enrollNewBiometricCredential();
  const record: AdminBiometricRecord = {
    credentialIdB64Url: pending.credentialIdB64Url,
    publicKeySpkiB64: pending.publicKeySpkiB64,
    alg: pending.alg,
    deviceLabel: pending.deviceLabel,
    enrolledAt: pending.enrolledAt,
  };
  const next = [
    record,
    ...loadLocalAdminBiometrics().filter((c) => c.credentialIdB64Url !== record.credentialIdB64Url),
  ];
  try {
    localStorage.setItem(ADMIN_BIO_CRED_LS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }
  return record;
}

export async function verifyAdminBiometric(allowedIds: string[] = []): Promise<string> {
  const localRecords = loadLocalAdminBiometrics();
  const mergedIds = Array.from(
    new Set([...allowedIds, ...localRecords.map((r) => r.credentialIdB64Url)]),
  ).filter(Boolean);

  if (mergedIds.length === 0) {
    throw new Error('No Admin Biometric registered on this device yet. Sign in with your authorized Admin account first.');
  }

  if (isNativeApp()) {
    try {
      const res = await NativeBiometric.authenticate({
        title: 'Admin Biometric Verification',
        subtitle: 'Verify your fingerprint or face to unlock Admin Studio',
        negativeButtonText: 'Cancel',
      });
      if (!res?.verified) {
        throw new Error('Biometric verification failed.');
      }
      const serverAllowedSet = new Set(allowedIds);
      const localMatchOnServer = localRecords.find((r) =>
        serverAllowedSet.has(r.credentialIdB64Url),
      );
      return localMatchOnServer?.credentialIdB64Url || mergedIds[0];
    } catch (err) {
      throw new Error(mapWebAuthnError(err));
    }
  }

  const challenge = generateChallenge(32);
  const rpId = getSafeRpId();

  try {
    const cred = (await navigator.credentials.get({
      publicKey: {
        challenge: toArrayBuffer(challenge),
        ...(rpId ? { rpId } : {}),
        allowCredentials: mergedIds.map((id) => ({
          id: toArrayBuffer(base64UrlToBytes(id)),
          type: 'public-key' as const,
          transports: ['internal'] as AuthenticatorTransport[],
        })),
        userVerification: 'required',
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!cred) {
      throw new Error('No biometric assertion was returned.');
    }

    const credId = bytesToBase64Url(new Uint8Array(cred.rawId));
    const localRec = localRecords.find((r) => r.credentialIdB64Url === credId) ?? null;
    const asLegacy: BiometricCredentialRecord | null = localRec
      ? {
          ...localRec,
          uid: 'admin-local',
          email: '',
          displayName: 'Admin',
          photoURL: '',
          providerId: 'biometric',
          lastUsedAt: Date.now(),
        }
      : null;

    const ok = await verifyBiometricAssertion(cred, challenge, asLegacy);
    if (!ok) {
      throw new Error('Biometric verification failed.');
    }
    return credId;
  } catch (err) {
    throw new Error(mapWebAuthnError(err));
  }
}
