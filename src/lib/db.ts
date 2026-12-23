import {
  AccountProfile,
  ActiveSession,
  AppSettings,
  ConversationThread,
  DEFAULT_ACCOUNT_PROFILE,
  DEFAULT_SETTINGS,
  MemoryItem,
  ModelUsageEntry,
  ProviderId,
  TwoFactorConfig,
} from '../types/ember';

const DB_PREFIX = 'ember-assistant-db';
const DB_VERSION = 2;
const STORE_CONVERSATIONS = 'conversations';
const STORE_SETTINGS = 'settings';
const STORE_MEMORIES = 'memories';
const STORE_USAGE = 'usage';
const STORE_SESSIONS = 'sessions';

const SETTINGS_KEY = 'user-settings';
const ACCOUNT_KEY = 'account-profile';
const TWO_FACTOR_KEY = 'two-factor-config';
const SESSION_TAB_KEY = 'ember_current_session_id';

let activeDbScope = 'anon';

export function setDbScope(uid: string): void {
  const clean = (uid || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  activeDbScope = clean || 'anon';
}

function getDbName(): string {
  return `${DB_PREFIX}-${activeDbScope}`;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(getDbName(), DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_CONVERSATIONS)) {
        const convStore = db.createObjectStore(STORE_CONVERSATIONS, { keyPath: 'id' });
        convStore.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS);
      }
      if (!db.objectStoreNames.contains(STORE_MEMORIES)) {
        db.createObjectStore(STORE_MEMORIES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_USAGE)) {
        db.createObjectStore(STORE_USAGE, { keyPath: 'modelId' });
      }
      if (!db.objectStoreNames.contains(STORE_SESSIONS)) {
        db.createObjectStore(STORE_SESSIONS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getAllConversations(): Promise<ConversationThread[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_CONVERSATIONS, 'readonly');
    const req = tx.objectStore(STORE_CONVERSATIONS).getAll();
    req.onsuccess = () => {
      const rows = (req.result as ConversationThread[]) ?? [];
      rows.sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(rows);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveConversation(thread: ConversationThread): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_CONVERSATIONS, 'readwrite');
    tx.objectStore(STORE_CONVERSATIONS).put(thread);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteConversation(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_CONVERSATIONS, 'readwrite');
    tx.objectStore(STORE_CONVERSATIONS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllConversations(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_CONVERSATIONS, 'readwrite');
    tx.objectStore(STORE_CONVERSATIONS).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadSettings(
  defaults?: Partial<AppSettings>,
): Promise<AppSettings> {
  const baseDefaults: AppSettings = { ...DEFAULT_SETTINGS, ...(defaults ?? {}) };
  const db = await openDb();
  const resolved = await new Promise<AppSettings>((resolve, reject) => {
    const tx = db.transaction(STORE_SETTINGS, 'readonly');
    const req = tx.objectStore(STORE_SETTINGS).get(SETTINGS_KEY);
    req.onsuccess = () => {
      const saved = req.result as Partial<AppSettings> | undefined;
      if (saved && saved.themeDefaultBlueV1 !== true && saved.theme === 'ember') {
        resolve({ ...baseDefaults, ...saved, theme: 'light', themeDefaultBlueV1: true });
        return;
      }
      resolve({ ...baseDefaults, ...(saved ?? {}), themeDefaultBlueV1: true });
    };
    req.onerror = () => reject(req.error);
  });
  return resolved;
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SETTINGS, 'readwrite');
    tx.objectStore(STORE_SETTINGS).put(settings, SETTINGS_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadAccountProfile(): Promise<AccountProfile> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SETTINGS, 'readonly');
    const req = tx.objectStore(STORE_SETTINGS).get(ACCOUNT_KEY);
    req.onsuccess = () => {
      const saved = req.result as Partial<AccountProfile> | undefined;
      resolve({ ...DEFAULT_ACCOUNT_PROFILE, ...(saved ?? {}) });
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveAccountProfile(profile: AccountProfile): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SETTINGS, 'readwrite');
    tx.objectStore(STORE_SETTINGS).put(profile, ACCOUNT_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadTwoFactorConfig(): Promise<TwoFactorConfig> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SETTINGS, 'readonly');
    const req = tx.objectStore(STORE_SETTINGS).get(TWO_FACTOR_KEY);
    req.onsuccess = () => {
      const saved = req.result as TwoFactorConfig | undefined;
      resolve(saved ?? { enabled: false, secretBase32: '' });
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveTwoFactorConfig(config: TwoFactorConfig): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SETTINGS, 'readwrite');
    tx.objectStore(STORE_SETTINGS).put(config, TWO_FACTOR_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// Memory management
export async function getAllMemories(): Promise<MemoryItem[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_MEMORIES, 'readonly');
    const req = tx.objectStore(STORE_MEMORIES).getAll();
    req.onsuccess = () => {
      const rows = (req.result as MemoryItem[]) ?? [];
      rows.sort((a, b) => b.createdAt - a.createdAt);
      resolve(rows);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveMemoryItem(item: MemoryItem): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_MEMORIES, 'readwrite');
    tx.objectStore(STORE_MEMORIES).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteMemoryItem(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_MEMORIES, 'readwrite');
    tx.objectStore(STORE_MEMORIES).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllMemories(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_MEMORIES, 'readwrite');
    tx.objectStore(STORE_MEMORIES).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function extractMemoriesFromPrompt(prompt: string): string[] {
  const patterns = [
    /\bremember(?: that)?\s+(.{6,140})/i,
    /\b(?:i am|i'm)\s+(?:a|an)\s+([A-Za-z][^.!?\n]{3,90})/i,
    /\bi work (?:as|at|on)\s+([^.!?\n]{3,90})/i,
    /\bmy (?:favorite|preferred|goal|project|stack|name)\s+(?:is|are)\s+([^.!?\n]{2,90})/i,
    /\bi prefer\s+([^.!?\n]{3,90})/i,
    /\bi live in\s+([^.!?\n]{2,60})/i,
  ];
  const found: string[] = [];
  for (const re of patterns) {
    const match = re.exec(prompt);
    if (match?.[0]) {
      const cleaned = match[0].trim().replace(/[.;,]+$/, '');
      if (cleaned.length >= 8 && !found.some((f) => f.toLowerCase() === cleaned.toLowerCase())) {
        found.push(cleaned);
      }
    }
  }
  return found.slice(0, 2);
}

// Usage tracking
export async function getAllUsage(): Promise<ModelUsageEntry[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_USAGE, 'readonly');
    const req = tx.objectStore(STORE_USAGE).getAll();
    req.onsuccess = () => {
      const rows = (req.result as ModelUsageEntry[]) ?? [];
      rows.sort((a, b) => b.lastUsedAt - a.lastUsedAt);
      resolve(rows);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function recordModelUsage(entry: {
  modelId: string;
  displayName: string;
  provider: ProviderId;
  inputTokens: number;
  outputTokens: number;
}): Promise<ModelUsageEntry[]> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_USAGE, 'readwrite');
    const store = tx.objectStore(STORE_USAGE);
    const req = store.get(entry.modelId);
    req.onsuccess = () => {
      const existing = req.result as ModelUsageEntry | undefined;
      const updated: ModelUsageEntry = {
        modelId: entry.modelId,
        displayName: entry.displayName,
        provider: entry.provider,
        messages: (existing?.messages ?? 0) + 1,
        inputTokens: (existing?.inputTokens ?? 0) + Math.max(0, entry.inputTokens),
        outputTokens: (existing?.outputTokens ?? 0) + Math.max(0, entry.outputTokens),
        lastUsedAt: Date.now(),
      };
      store.put(updated);
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return getAllUsage();
}

export async function clearAllUsage(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_USAGE, 'readwrite');
    tx.objectStore(STORE_USAGE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// Browser Sessions tracking
function describeBrowserEnvironment(): { deviceLabel: string; browserLabel: string } {
  if (typeof navigator === 'undefined') {
    return { deviceLabel: 'Unknown device', browserLabel: 'Web Browser' };
  }
  const ua = navigator.userAgent;
  const os = /Windows/i.test(ua)
    ? 'Windows'
    : /Macintosh|Mac OS/i.test(ua)
      ? 'macOS'
      : /iPhone|iPad/i.test(ua)
        ? 'iOS'
        : /Android/i.test(ua)
          ? 'Android'
          : /Linux/i.test(ua)
            ? 'Linux'
            : 'Desktop';
  const browser = /Edg\//i.test(ua)
    ? 'Microsoft Edge'
    : /Chrome\//i.test(ua)
      ? 'Chrome'
      : /Firefox\//i.test(ua)
        ? 'Firefox'
        : /Safari\//i.test(ua)
          ? 'Safari'
          : 'Browser';
  return { deviceLabel: `This ${os} device`, browserLabel: `${browser} on ${os}` };
}

export function getCurrentSessionId(): string {
  if (typeof window === 'undefined') return 'session-default';
  const key = `${SESSION_TAB_KEY}_${activeDbScope}`;
  let id = window.sessionStorage.getItem(key);
  if (!id) {
    id = `sess-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    window.sessionStorage.setItem(key, id);
  }
  return id;
}

export async function registerCurrentSession(): Promise<ActiveSession[]> {
  const db = await openDb();
  const currentId = getCurrentSessionId();
  const { deviceLabel, browserLabel } = describeBrowserEnvironment();
  const now = Date.now();

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_SESSIONS, 'readwrite');
    const store = tx.objectStore(STORE_SESSIONS);
    const req = store.get(currentId);
    req.onsuccess = () => {
      const existing = req.result as ActiveSession | undefined;
      store.put({
        id: currentId,
        deviceLabel,
        browserLabel,
        createdAt: existing?.createdAt ?? now,
        lastActiveAt: now,
      });
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return getActiveSessions();
}

export async function getActiveSessions(): Promise<ActiveSession[]> {
  const db = await openDb();
  const currentId = getCurrentSessionId();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SESSIONS, 'readonly');
    const req = tx.objectStore(STORE_SESSIONS).getAll();
    req.onsuccess = () => {
      const rows = (req.result as ActiveSession[]) ?? [];
      rows.sort((a, b) => b.lastActiveAt - a.lastActiveAt);
      resolve(rows.map((r) => ({ ...r, isCurrent: r.id === currentId })));
    };
    req.onerror = () => reject(req.error);
  });
}

export async function revokeSessionById(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SESSIONS, 'readwrite');
    tx.objectStore(STORE_SESSIONS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllSessions(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SESSIONS, 'readwrite');
    tx.objectStore(STORE_SESSIONS).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllLocalDbData(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const stores = [
      STORE_CONVERSATIONS,
      STORE_SETTINGS,
      STORE_MEMORIES,
      STORE_USAGE,
      STORE_SESSIONS,
    ];
    const tx = db.transaction(stores, 'readwrite');
    for (const s of stores) {
      tx.objectStore(s).clear();
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
