import { getApp, getApps } from 'firebase/app';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  setDoc,
  type Firestore,
} from 'firebase/firestore';
import { AccountProfile, AuthUserSummary, ConversationThread, MemoryItem } from '../types/ember';
import { apiUrl } from './apiConfig';
import { getCurrentFirebaseIdToken, getFirebaseAuthInstance } from './firebase';

export interface CloudSyncStatus {
  state: 'idle' | 'syncing' | 'synced' | 'local-only' | 'error';
  backend?: 'firestore' | 'server' | 'none';
  lastSyncedAt: number;
  message?: string;
}

export interface SyncPayload {
  threads: ConversationThread[];
  deletedThreadIds: string[];
  memories: MemoryItem[];
  profile: AccountProfile | null;
}

const DELETED_LS_PREFIX = 'loga_deleted_threads_v1_';

export function loadDeletedThreadIds(uid: string): string[] {
  try {
    const raw = localStorage.getItem(`${DELETED_LS_PREFIX}${uid || 'anon'}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as string[]) : [];
  } catch {
    return [];
  }
}

export function recordDeletedThreadId(uid: string, threadId: string): string[] {
  const next = Array.from(new Set([...loadDeletedThreadIds(uid), threadId])).slice(-300);
  try {
    localStorage.setItem(`${DELETED_LS_PREFIX}${uid || 'anon'}`, JSON.stringify(next));
  } catch {
    // Ignore storage issues
  }
  return next;
}

function getFirestoreSafe(): Firestore | null {
  try {
    if (getApps().length === 0) return null;
    return getFirestore(getApp());
  } catch {
    return null;
  }
}

/**
 * Strips oversized inline base64 attachments (> 140 KB) for cloud document safety
 * so large PDFs or photos never hit Firestore's 1 MB per-document limit.
 */
function sanitizeThreadForCloud(thread: ConversationThread): ConversationThread {
  return {
    ...thread,
    messages: (thread.messages ?? []).map((m) => ({
      ...m,
      attachments: m.attachments?.map((a) => {
        if (a.dataUrl && a.dataUrl.length > 140_000) {
          return { ...a, dataUrl: undefined };
        }
        return a;
      }),
    })),
  };
}

function sanitizeProfileForCloud(profile: AccountProfile): AccountProfile {
  if (profile.avatarDataUrl && profile.avatarDataUrl.length > 120_000) {
    return { ...profile, avatarDataUrl: '' };
  }
  return profile;
}

function stripUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function mergeThreads(
  local: ConversationThread[],
  remote: ConversationThread[],
  deletedIds: string[],
): ConversationThread[] {
  const deletedSet = new Set(deletedIds);
  const map = new Map<string, ConversationThread>();
  for (const t of remote) {
    if (!t?.id || deletedSet.has(t.id)) continue;
    map.set(t.id, t);
  }
  for (const t of local) {
    if (!t?.id || deletedSet.has(t.id)) continue;
    const prev = map.get(t.id);
    if (!prev || (t.updatedAt ?? 0) >= (prev.updatedAt ?? 0)) {
      map.set(t.id, t);
    }
  }
  return Array.from(map.values()).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
}

export function mergeMemories(local: MemoryItem[], remote: MemoryItem[]): MemoryItem[] {
  const map = new Map<string, MemoryItem>();
  for (const m of remote) {
    if (m?.id) map.set(m.id, m);
  }
  for (const m of local) {
    if (m?.id) map.set(m.id, m);
  }
  return Array.from(map.values()).sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

function getAuthenticatedCloudUid(authUser: AuthUserSummary | null): string | null {
  const fbAuth = getFirebaseAuthInstance();
  if (fbAuth?.currentUser && !fbAuth.currentUser.isAnonymous) {
    return fbAuth.currentUser.uid;
  }
  if (authUser?.providerId === 'google.com' || authUser?.providerId === 'password') {
    return fbAuth?.currentUser?.uid || null;
  }
  return null;
}

async function pullFromFirestore(cloudUid: string): Promise<SyncPayload | null> {
  const db = getFirestoreSafe();
  if (!db) return null;
  try {
    const [threadsSnap, memoriesSnap, profileSnap, metaSnap] = await Promise.all([
      getDocs(collection(db, 'users', cloudUid, 'threads')),
      getDocs(collection(db, 'users', cloudUid, 'memories')),
      getDoc(doc(db, 'users', cloudUid, 'meta', 'profile')),
      getDoc(doc(db, 'users', cloudUid, 'meta', 'sync')),
    ]);

    const threads = threadsSnap.docs.map((d) => d.data() as ConversationThread);
    const memories = memoriesSnap.docs.map((d) => d.data() as MemoryItem);
    const profile = profileSnap.exists() ? (profileSnap.data() as AccountProfile) : null;
    const deletedRaw = metaSnap.exists() ? metaSnap.data()?.deletedThreadIds : [];
    const deletedThreadIds = Array.isArray(deletedRaw) ? (deletedRaw as string[]) : [];

    return { threads, deletedThreadIds, memories, profile };
  } catch {
    return null;
  }
}

async function pushToFirestore(
  cloudUid: string,
  payload: SyncPayload,
  changedThreadIds?: string[],
): Promise<boolean> {
  const db = getFirestoreSafe();
  if (!db) return false;
  try {
    const toPush = changedThreadIds
      ? payload.threads.filter((t) => changedThreadIds.includes(t.id))
      : payload.threads.slice(0, 60);

    await Promise.all([
      ...toPush.map((t) =>
        setDoc(
          doc(db, 'users', cloudUid, 'threads', t.id),
          stripUndefined(sanitizeThreadForCloud(t)),
        ),
      ),
      ...payload.memories
        .slice(0, 80)
        .map((m) => setDoc(doc(db, 'users', cloudUid, 'memories', m.id), stripUndefined(m))),
      ...(payload.profile
        ? [
            setDoc(
              doc(db, 'users', cloudUid, 'meta', 'profile'),
              stripUndefined(sanitizeProfileForCloud(payload.profile)),
            ),
          ]
        : []),
      setDoc(
        doc(db, 'users', cloudUid, 'meta', 'sync'),
        stripUndefined({
          deletedThreadIds: payload.deletedThreadIds.slice(-300),
          updatedAt: Date.now(),
        }),
      ),
    ]);
    return true;
  } catch {
    return false;
  }
}

export async function deleteThreadFromCloud(
  authUser: AuthUserSummary | null,
  threadId: string,
): Promise<void> {
  const cloudUid = getAuthenticatedCloudUid(authUser);
  if (!cloudUid) return;

  const db = getFirestoreSafe();
  if (db) {
    await deleteDoc(doc(db, 'users', cloudUid, 'threads', threadId)).catch(() => {});
  }
  const idToken = await getCurrentFirebaseIdToken();
  if (idToken) {
    await fetch(apiUrl('/api/sync/push'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ deletedThreadIds: [threadId] }),
    }).catch(() => {});
  }
}

async function pullFromServerApi(): Promise<SyncPayload | null> {
  const idToken = await getCurrentFirebaseIdToken();
  if (!idToken) return null;
  try {
    const res = await fetch(apiUrl('/api/sync/pull'), {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<SyncPayload>;
    return {
      threads: Array.isArray(data.threads) ? data.threads : [],
      deletedThreadIds: Array.isArray(data.deletedThreadIds) ? data.deletedThreadIds : [],
      memories: Array.isArray(data.memories) ? data.memories : [],
      profile: data.profile ?? null,
    };
  } catch {
    return null;
  }
}

async function pushToServerApi(payload: SyncPayload): Promise<SyncPayload | null> {
  const idToken = await getCurrentFirebaseIdToken();
  if (!idToken) return null;
  try {
    const res = await fetch(apiUrl('/api/sync/push'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        threads: payload.threads.slice(0, 100).map(sanitizeThreadForCloud),
        deletedThreadIds: payload.deletedThreadIds.slice(-300),
        memories: payload.memories.slice(0, 100),
        profile: payload.profile ? sanitizeProfileForCloud(payload.profile) : null,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<SyncPayload>;
    return {
      threads: Array.isArray(data.threads) ? data.threads : [],
      deletedThreadIds: Array.isArray(data.deletedThreadIds) ? data.deletedThreadIds : [],
      memories: Array.isArray(data.memories) ? data.memories : [],
      profile: data.profile ?? null,
    };
  } catch {
    return null;
  }
}

/**
 * Bidirectional merge sync across Website & Android App.
 * Uses Firebase Firestore first (persistent across Vercel & APK) and falls back
 * to /api/sync when Firestore isn't enabled yet.
 */
export async function syncWorkspaceWithCloud(
  authUser: AuthUserSummary | null,
  local: SyncPayload,
  changedThreadIds?: string[],
): Promise<{ merged: SyncPayload; status: CloudSyncStatus }> {
  const cloudUid = getAuthenticatedCloudUid(authUser);
  if (!cloudUid) {
    return {
      merged: local,
      status: {
        state: 'local-only',
        backend: 'none',
        lastSyncedAt: 0,
        message: 'Sign in with Google or Email to sync history across devices.',
      },
    };
  }

  // Try Firebase Firestore first
  const fsRemote = await pullFromFirestore(cloudUid);
  if (fsRemote) {
    const deletedIds = Array.from(
      new Set([...local.deletedThreadIds, ...fsRemote.deletedThreadIds]),
    ).slice(-300);
    const mergedThreads = mergeThreads(local.threads, fsRemote.threads, deletedIds);
    const mergedMemories = mergeMemories(local.memories, fsRemote.memories);
    const mergedProfile =
      fsRemote.profile &&
      (!local.profile || (fsRemote.profile.updatedAt ?? 0) > (local.profile.updatedAt ?? 0))
        ? { ...local.profile, ...fsRemote.profile }
        : local.profile;

    const merged: SyncPayload = {
      threads: mergedThreads,
      deletedThreadIds: deletedIds,
      memories: mergedMemories,
      profile: mergedProfile,
    };

    const pushed = await pushToFirestore(cloudUid, merged, changedThreadIds);
    // Also mirror best-effort to backend server
    void pushToServerApi(merged);

    if (pushed) {
      return {
        merged,
        status: {
          state: 'synced',
          backend: 'firestore',
          lastSyncedAt: Date.now(),
          message: 'Synced via cloud',
        },
      };
    }
  }

  // Fallback to server /api/sync
  const srvRemote = await pullFromServerApi();
  if (srvRemote) {
    const deletedIds = Array.from(
      new Set([...local.deletedThreadIds, ...srvRemote.deletedThreadIds]),
    ).slice(-300);
    const mergedThreads = mergeThreads(local.threads, srvRemote.threads, deletedIds);
    const mergedMemories = mergeMemories(local.memories, srvRemote.memories);
    const mergedProfile =
      srvRemote.profile &&
      (!local.profile || (srvRemote.profile.updatedAt ?? 0) > (local.profile.updatedAt ?? 0))
        ? { ...local.profile, ...srvRemote.profile }
        : local.profile;

    const merged: SyncPayload = {
      threads: mergedThreads,
      deletedThreadIds: deletedIds,
      memories: mergedMemories,
      profile: mergedProfile,
    };

    await pushToServerApi(merged);
    return {
      merged,
      status: {
        state: 'synced',
        backend: 'server',
        lastSyncedAt: Date.now(),
        message: 'Synced via server',
      },
    };
  }

  return {
    merged: local,
    status: {
      state: 'local-only',
      backend: 'none',
      lastSyncedAt: 0,
      message: 'Cloud sync unavailable right now (saved locally on device).',
    },
  };
}
