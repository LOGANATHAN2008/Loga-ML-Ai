import { GeminiModelInfo, ProviderId, StoredProviderKey } from '../types/ember';

const KEYS_PREFIX = 'ember_byok_keys_v1';
const SETUP_DISMISSED_PREFIX = 'ember_setup_dismissed_v1';
const SELECTED_MODEL_PREFIX = 'ember_selected_model_v1';

let activeKeyScope = 'anon';

export function setKeyStoreScope(uid: string): void {
  const clean = (uid || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  activeKeyScope = clean || 'anon';
}

function keysStorageKey(): string {
  return `${KEYS_PREFIX}_${activeKeyScope}`;
}

function setupDismissedKey(): string {
  return `${SETUP_DISMISSED_PREFIX}_${activeKeyScope}`;
}

function selectedModelKey(): string {
  return `${SELECTED_MODEL_PREFIX}_${activeKeyScope}`;
}

type VaultRecord = Partial<Record<ProviderId, StoredProviderKey>>;

export function maskApiKey(raw: string): string {
  const clean = raw.trim();
  if (!clean) return '';
  if (clean.length <= 8) {
    return `${clean.slice(0, 2)}${'•'.repeat(Math.max(4, clean.length - 4))}${clean.slice(-2)}`;
  }
  const prefixMatch = /^(sk-or-v1-|sk-ant-|sk-proj-|sk-|AIza|gsk_)/.exec(clean);
  const prefixLen = prefixMatch ? prefixMatch[0].length : 4;
  const safePrefixLen = Math.min(prefixLen + 2, Math.max(2, clean.length - 6));
  const prefix = clean.slice(0, safePrefixLen);
  const suffix = clean.slice(-4);
  return `${prefix}••••••••${suffix}`;
}

const DEPRECATED_GROQ_MODEL_RE = /^groq:.*(allam|orpheus|whisper|playai|guard)/i;

function groqRank(rawId: string): number {
  if (rawId === 'openai/gpt-oss-120b') return 1;
  if (rawId === 'llama-3.3-70b-versatile') return 2;
  if (/^qwen\//i.test(rawId)) return 3;
  if (/llama-3\.3|llama-3\.1|llama-4/i.test(rawId)) return 4;
  if (rawId === 'openai/gpt-oss-20b') return 5;
  return 10;
}

export function loadVault(): VaultRecord {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(keysStorageKey());
    if (!raw) return {};
    const parsed = JSON.parse(raw) as VaultRecord;
    if (!parsed || typeof parsed !== 'object') return {};

    // Scrub stale audio/guard/Arabic-only Groq entries from legacy cached vaults
    if (parsed.groq && Array.isArray(parsed.groq.models)) {
      const cleaned = parsed.groq.models
        .filter((m) => !DEPRECATED_GROQ_MODEL_RE.test(m.id))
        .sort((a, b) => {
          const d = groqRank(a.rawId || a.id) - groqRank(b.rawId || b.id);
          return d !== 0 ? d : a.displayName.localeCompare(b.displayName);
        });
      if (cleaned.length !== parsed.groq.models.length) {
        parsed.groq = { ...parsed.groq, models: cleaned };
        window.localStorage.setItem(keysStorageKey(), JSON.stringify(parsed));
      }
    }
    return parsed;
  } catch {
    return {};
  }
}

function writeVault(vault: VaultRecord): void {
  if (typeof window === 'undefined') return;
  try {
    const entries = Object.keys(vault);
    if (entries.length === 0) {
      window.localStorage.removeItem(keysStorageKey());
    } else {
      window.localStorage.setItem(keysStorageKey(), JSON.stringify(vault));
    }
  } catch {
    // Ignore storage quota exceptions cleanly
  }
}

export function saveVerifiedProviderKey(
  provider: ProviderId,
  rawApiKey: string,
  models: GeminiModelInfo[],
): VaultRecord {
  const vault = loadVault();
  const cleanKey = rawApiKey.trim();
  vault[provider] = {
    provider,
    apiKey: cleanKey,
    maskedKey: maskApiKey(cleanKey),
    verifiedAt: Date.now(),
    models,
  };
  writeVault(vault);
  return vault;
}

export function updateProviderModels(
  provider: ProviderId,
  models: GeminiModelInfo[],
): VaultRecord {
  const vault = loadVault();
  const existing = vault[provider];
  if (!existing) return vault;
  vault[provider] = {
    ...existing,
    verifiedAt: Date.now(),
    models,
  };
  writeVault(vault);
  return vault;
}

export function removeProviderKey(provider: ProviderId): VaultRecord {
  const vault = loadVault();
  delete vault[provider];
  writeVault(vault);
  return vault;
}

export function clearAllBrowserKeys(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(keysStorageKey());
  window.localStorage.removeItem(selectedModelKey());
  window.localStorage.removeItem(setupDismissedKey());
}

export function loadSelectedModelId(): string {
  if (typeof window === 'undefined') return '';
  return window.localStorage.getItem(selectedModelKey()) || '';
}

export function saveSelectedModelId(modelId: string): void {
  if (typeof window === 'undefined') return;
  if (modelId) {
    window.localStorage.setItem(selectedModelKey(), modelId);
  } else {
    window.localStorage.removeItem(selectedModelKey());
  }
}

export function isSetupDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(setupDismissedKey()) === '1';
}

export function setSetupDismissed(dismissed: boolean): void {
  if (typeof window === 'undefined') return;
  if (dismissed) {
    window.localStorage.setItem(setupDismissedKey(), '1');
  } else {
    window.localStorage.removeItem(setupDismissedKey());
  }
}
