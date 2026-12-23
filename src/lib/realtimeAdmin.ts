import { getApp, getApps } from 'firebase/app';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  type Firestore,
} from 'firebase/firestore';
import { AdminUserRecord, AppUpdateConfig, SiteConfig } from '../types/ember';
import { getFirebaseAuthInstance } from './firebase';

export interface AdminActivityEntry {
  id: string;
  action: string;
  detail: string;
  category: 'update' | 'config' | 'key' | 'users' | 'security';
  createdAt: number;
}

function getFirestoreInstance(): Firestore | null {
  try {
    // Ensure Firebase app is initialized when config exists
    getFirebaseAuthInstance();
    if (getApps().length === 0) return null;
    return getFirestore(getApp());
  } catch {
    return null;
  }
}

function stripUndefined<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

/* ============================================================================
 * 1. REAL-TIME USERS DIRECTORY (`admin_users/{uid}`)
 * ============================================================================ */

export async function upsertUserToFirestore(payload: {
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
}): Promise<boolean> {
  const cleanUid = (payload.uid || '').trim().replace(/[^a-zA-Z0-9_.:@-]/g, '');
  if (!cleanUid || cleanUid === 'anon') return false;
  const db = getFirestoreInstance();
  if (!db) return false;

  try {
    const ref = doc(db, 'admin_users', cleanUid);
    const snap = await getDoc(ref).catch(() => null);
    const existing = snap && snap.exists() ? (snap.data() as Partial<AdminUserRecord>) : null;
    const now = Date.now();
    const providerId: AdminUserRecord['providerId'] =
      payload.providerId === 'google.com' ||
      payload.providerId === 'password' ||
      payload.providerId === 'anonymous' ||
      payload.providerId === 'biometric'
        ? payload.providerId
        : 'unknown';

    const record: AdminUserRecord = {
      uid: cleanUid,
      fullName: (payload.fullName || existing?.fullName || 'User').slice(0, 80),
      callMe: (payload.callMe || existing?.callMe || '').slice(0, 40),
      email: (payload.email || existing?.email || '').slice(0, 120),
      age:
        typeof payload.age === 'number' && Number.isFinite(payload.age)
          ? payload.age
          : existing?.age,
      workType: (payload.workType || existing?.workType || '').slice(0, 60),
      providerId: providerId !== 'unknown' ? providerId : existing?.providerId || 'unknown',
      chatCount: Math.max(0, Number(payload.chatCount) || 0),
      messageCount: Math.max(0, Number(payload.messageCount) || 0),
      createdAt: Number(existing?.createdAt) || now,
      lastLoginAt: payload.isLoginEvent ? now : Number(existing?.lastLoginAt) || now,
      lastActiveAt: now,
    };

    await setDoc(ref, stripUndefined(record), { merge: true });
    return true;
  } catch {
    return false;
  }
}

export async function fetchUsersFromFirestore(): Promise<AdminUserRecord[] | null> {
  const db = getFirestoreInstance();
  if (!db) return null;
  try {
    const snap = await getDocs(collection(db, 'admin_users'));
    const rows = snap.docs
      .map((d) => d.data() as AdminUserRecord)
      .filter((u) => Boolean(u?.uid));
    rows.sort((a, b) => (b.lastActiveAt || b.lastLoginAt || 0) - (a.lastActiveAt || a.lastLoginAt || 0));
    return rows;
  } catch {
    return null;
  }
}

export function subscribeAdminUsersRealtime(
  onUsers: (users: AdminUserRecord[]) => void,
  onError?: () => void,
): () => void {
  const db = getFirestoreInstance();
  if (!db) {
    onError?.();
    return () => {};
  }
  try {
    return onSnapshot(
      collection(db, 'admin_users'),
      (snap) => {
        const rows = snap.docs
          .map((d) => d.data() as AdminUserRecord)
          .filter((u) => Boolean(u?.uid));
        rows.sort(
          (a, b) => (b.lastActiveAt || b.lastLoginAt || 0) - (a.lastActiveAt || a.lastLoginAt || 0),
        );
        onUsers(rows);
      },
      () => {
        onError?.();
      },
    );
  } catch {
    onError?.();
    return () => {};
  }
}

export async function deleteUserFromFirestore(uid: string): Promise<boolean> {
  const db = getFirestoreInstance();
  if (!db || !uid) return false;
  try {
    await deleteDoc(doc(db, 'admin_users', uid));
    return true;
  } catch {
    return false;
  }
}

/* ============================================================================
 * 2. REAL-TIME APP UPDATE (`app_config/app_update`)
 * ============================================================================ */

export async function publishAppUpdateToFirestore(update: AppUpdateConfig): Promise<boolean> {
  const db = getFirestoreInstance();
  if (!db) return false;
  try {
    await setDoc(
      doc(db, 'app_config', 'app_update'),
      stripUndefined({ ...update, publishedAt: Date.now() }),
    );
    return true;
  } catch {
    return false;
  }
}

export async function fetchAppUpdateFromFirestore(): Promise<AppUpdateConfig | null> {
  const db = getFirestoreInstance();
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, 'app_config', 'app_update'));
    if (!snap.exists()) return null;
    return snap.data() as AppUpdateConfig;
  } catch {
    return null;
  }
}

export function subscribeAppUpdateRealtime(
  onUpdate: (update: AppUpdateConfig | null) => void,
): () => void {
  const db = getFirestoreInstance();
  if (!db) return () => {};
  try {
    return onSnapshot(
      doc(db, 'app_config', 'app_update'),
      (snap) => {
        if (!snap.exists()) {
          onUpdate(null);
          return;
        }
        onUpdate(snap.data() as AppUpdateConfig);
      },
      () => {
        // Silent fallback to server polling/fetch
      },
    );
  } catch {
    return () => {};
  }
}

/* ============================================================================
 * 3. REAL-TIME SITE CONFIG (`app_config/site_config`)
 * ============================================================================ */

export async function publishSiteConfigToFirestore(cfg: SiteConfig): Promise<boolean> {
  const db = getFirestoreInstance();
  if (!db) return false;
  try {
    await setDoc(
      doc(db, 'app_config', 'site_config'),
      stripUndefined({ ...cfg, updatedAt: Date.now() }),
    );
    return true;
  } catch {
    return false;
  }
}

export async function fetchSiteConfigFromFirestore(): Promise<Partial<SiteConfig> | null> {
  const db = getFirestoreInstance();
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, 'app_config', 'site_config'));
    if (!snap.exists()) return null;
    return snap.data() as Partial<SiteConfig>;
  } catch {
    return null;
  }
}

export function subscribeSiteConfigRealtime(
  onConfig: (cfg: Partial<SiteConfig>) => void,
): () => void {
  const db = getFirestoreInstance();
  if (!db) return () => {};
  try {
    return onSnapshot(
      doc(db, 'app_config', 'site_config'),
      (snap) => {
        if (snap.exists()) {
          onConfig(snap.data() as Partial<SiteConfig>);
        }
      },
      () => {
        // Silent fallback
      },
    );
  } catch {
    return () => {};
  }
}

/* ============================================================================
 * 4. REAL-TIME ADMIN ACTIVITY LOG (`admin_activity`)
 * ============================================================================ */

export async function logAdminActivity(entry: Omit<AdminActivityEntry, 'id' | 'createdAt'>): Promise<void> {
  const db = getFirestoreInstance();
  if (!db) return;
  try {
    await addDoc(collection(db, 'admin_activity'), {
      ...entry,
      createdAt: Date.now(),
    });
  } catch {
    // Non-fatal
  }
}

export function subscribeAdminActivityRealtime(
  onEntries: (entries: AdminActivityEntry[]) => void,
): () => void {
  const db = getFirestoreInstance();
  if (!db) return () => {};
  try {
    const q = query(
      collection(db, 'admin_activity'),
      orderBy('createdAt', 'desc'),
      limit(18),
    );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AdminActivityEntry, 'id'>),
        }));
        onEntries(list);
      },
      () => {
        // Non-fatal if rules not yet published
      },
    );
  } catch {
    return () => {};
  }
}
