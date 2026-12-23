import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  AppSettings,
  ChatErrorCode,
  GeminiModelInfo,
  PROVIDER_MAP,
  PROVIDERS,
  ProviderId,
  StoredProviderKey,
} from '../../types/ember';

interface ApiKeysSectionProps {
  settings: AppSettings;
  models: GeminiModelInfo[];
  hasDefaultServerKey?: boolean;
  allowByok?: boolean;
  storedKeys: Partial<Record<ProviderId, StoredProviderKey>>;
  onVerifyProviderKey: (
    provider: ProviderId,
    rawKey: string,
  ) => Promise<{ ok: boolean; count?: number; error?: string; errorCode?: ChatErrorCode }>;
  onRefreshProviderModels: (provider: ProviderId) => Promise<void>;
  onRemoveProviderKey: (provider: ProviderId) => void;
  onUpdateSettings: (patch: Partial<AppSettings>, toast?: string) => void;
}

export const ApiKeysSection: React.FC<ApiKeysSectionProps> = ({
  settings,
  models,
  hasDefaultServerKey = false,
  allowByok = true,
  storedKeys,
  onVerifyProviderKey,
  onRefreshProviderModels,
  onRemoveProviderKey,
  onUpdateSettings,
}) => {
  const [selectedProvider, setSelectedProvider] = useState<ProviderId>('gemini');
  const [keyDraft, setKeyDraft] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState<{
    kind: 'ok' | 'err';
    code?: ChatErrorCode;
    message: string;
  } | null>(null);
  const [refreshingProvider, setRefreshingProvider] = useState<ProviderId | null>(null);

  const activeProviderMeta = PROVIDER_MAP[selectedProvider];
  const savedKeyEntries = Object.values(storedKeys).filter(
    (entry): entry is StoredProviderKey => Boolean(entry),
  );

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyDraft.trim() || verifying) return;
    setVerifying(true);
    setVerifyFeedback(null);
    const result = await onVerifyProviderKey(selectedProvider, keyDraft);
    setVerifying(false);
    if (result.ok) {
      setKeyDraft('');
      setVerifyFeedback({
        kind: 'ok',
        message: `${activeProviderMeta.name} key verified · ${result.count ?? 0} model${
          result.count === 1 ? '' : 's'
        } loaded into selector.`,
      });
    } else {
      setVerifyFeedback({
        kind: 'err',
        code: result.errorCode,
        message: result.error || 'Could not verify this API key.',
      });
    }
  };

  const handleRefreshProvider = async (provider: ProviderId) => {
    setRefreshingProvider(provider);
    await onRefreshProviderModels(provider);
    setRefreshingProvider(null);
  };

  return (
    <div className="space-y-5">
      {hasDefaultServerKey && (
        <div className="flex items-start gap-2.5 rounded-[18px] border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-[12px] text-[var(--ember-text)]">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
          <div>
            <p className="font-semibold text-emerald-600">
              Default Groq API Key Active (All Accounts)
            </p>
            <p className="mt-0.5 text-[var(--ember-text-muted)]">
              Secured on server for every user (key is never exposed to browsers). You can also add your own personal key below anytime.
            </p>
          </div>
        </div>
      )}

      {!allowByok ? (
        <div className="rounded-[20px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] p-4 text-[13px] text-[var(--ember-text-muted)]">
          Personal API keys (BYOK) are currently disabled by the admin. The shared platform key is used automatically.
        </div>
      ) : (
      <div className="rounded-[20px] border border-white/[0.08] bg-white/[0.03] p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12px] font-medium uppercase tracking-[0.08em] text-[#F7EFEA]/50">
            Select Provider
          </span>
          <a
            href={activeProviderMeta.keyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[12px] font-medium text-[#F07A00] hover:underline"
          >
            <span>Get {activeProviderMeta.name} key</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {PROVIDERS.map((p) => {
            const selected = p.id === selectedProvider;
            const verified = Boolean(storedKeys[p.id]);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setSelectedProvider(p.id);
                  setVerifyFeedback(null);
                }}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
                  selected
                    ? 'bg-[#F07A00] text-[#050000]'
                    : 'bg-white/[0.06] text-[#F7EFEA]/80 ring-1 ring-white/[0.08] hover:bg-white/[0.12]'
                }`}
              >
                <span>{p.name}</span>
                {verified && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      selected ? 'bg-[#050000]' : 'bg-[#F07A00]'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>

        <p className="mt-2.5 text-[11.5px] text-[#F7EFEA]/50">
          {activeProviderMeta.setupStep}
        </p>

        <form onSubmit={(e) => void handleVerifySubmit(e)} className="mt-3 flex gap-2">
          <input
            type="password"
            value={keyDraft}
            onChange={(e) => setKeyDraft(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            placeholder={`Paste ${activeProviderMeta.name} API key (${activeProviderMeta.placeholder})`}
            aria-label="Paste provider API key"
            className="min-h-[44px] min-w-0 flex-1 rounded-[14px] border border-white/[0.12] bg-black/50 px-3 text-[13px] text-[#F7EFEA] placeholder:text-[#F7EFEA]/35 focus:border-[#F07A00]/65 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!keyDraft.trim() || verifying}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[14px] bg-[#F07A00] px-4 text-[13px] font-medium text-[#050000] transition-brightness hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {verifying ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Verifying…</span>
              </>
            ) : (
              <span>Verify</span>
            )}
          </button>
        </form>

        {verifyFeedback && (
          <div
            role={verifyFeedback.kind === 'err' ? 'alert' : 'status'}
            className={`mt-3 flex items-start gap-2 rounded-[14px] border px-3 py-2.5 text-[12px] ${
              verifyFeedback.kind === 'ok'
                ? 'border-emerald-500/35 bg-emerald-500/10 text-[var(--ember-text)]'
                : 'border-rose-500/35 bg-rose-500/10 text-[var(--ember-text)]'
            }`}
          >
            {verifyFeedback.kind === 'ok' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
            )}
            <div className="space-y-1.5">
              {verifyFeedback.kind === 'err' && verifyFeedback.code && (
                <p className="font-semibold text-rose-500">
                  {verifyFeedback.code === 'INVALID_KEY'
                    ? 'Invalid API Key'
                    : verifyFeedback.code === 'QUOTA_EXHAUSTED'
                      ? 'Quota Finished'
                      : verifyFeedback.code === 'RATE_LIMIT'
                        ? 'Rate Limit Reached'
                        : 'Verification Error'}
                </p>
              )}
              <p>{verifyFeedback.message}</p>
              {verifyFeedback.kind === 'err' &&
                verifyFeedback.code === 'QUOTA_EXHAUSTED' &&
                selectedProvider === 'gemini' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProvider('groq');
                      setKeyDraft('');
                      setVerifyFeedback(null);
                    }}
                    className="ember-on-accent inline-flex items-center gap-1 rounded-full bg-[var(--ember-orange)] px-3 py-1 text-[11px] font-semibold text-white hover:brightness-110"
                  >
                    Switch to Groq (100% Free, No Card) →
                  </button>
                )}
            </div>
          </div>
        )}
      </div>
      )}

      {/* Default Model Picker (never hardcoded; built strictly from verified key models) */}
      <div className="rounded-[20px] border border-white/[0.08] bg-white/[0.03] p-4">
        <label
          htmlFor="ember-default-model"
          className="block text-[13.5px] font-medium text-[#F7EFEA]"
        >
          Default model
        </label>
        <p className="mt-0.5 text-[12px] text-[#F7EFEA]/50">
          Used automatically whenever you start a new chat or refresh Loga ML Ai.
        </p>
        <select
          id="ember-default-model"
          disabled={models.length === 0}
          value={
            models.some((m) => m.id === settings.defaultModelId)
              ? settings.defaultModelId
              : ''
          }
          onChange={(e) =>
            onUpdateSettings({ defaultModelId: e.target.value }, 'Default model saved')
          }
          className="mt-2.5 min-h-[44px] w-full rounded-[14px] border border-white/[0.1] bg-[#080101]/95 px-3 text-[13.5px] text-[#F7EFEA] focus:border-[#F07A00]/65 focus:outline-none disabled:cursor-not-allowed disabled:opacity-45"
        >
          {models.length === 0 ? (
            <option value="">Verify an API key above to load available models</option>
          ) : (
            <>
              <option value="">First available verified model</option>
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {PROVIDER_MAP[m.provider]?.name} — {m.displayName}
                </option>
              ))}
            </>
          )}
        </select>
      </div>

      {/* Saved Masked Keys List */}
      <div className="rounded-[20px] border border-white/[0.08] bg-white/[0.03] p-4">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-medium uppercase tracking-[0.08em] text-[#F7EFEA]/50">
            Saved Browser Keys ({savedKeyEntries.length})
          </span>
          <span className="text-[11px] text-[#F7EFEA]/45">Browser only · Never logged</span>
        </div>

        {savedKeyEntries.length === 0 ? (
          <p className="mt-3 rounded-[14px] border border-dashed border-white/[0.1] px-4 py-5 text-center text-[12.5px] text-[#F7EFEA]/50">
            No keys stored yet. Add a key above to start chatting.
          </p>
        ) : (
          <div className="mt-3 space-y-2">
            {savedKeyEntries.map((entry) => {
              const meta = PROVIDER_MAP[entry.provider];
              const isRefreshing = refreshingProvider === entry.provider;
              return (
                <div
                  key={entry.provider}
                  className="flex items-center justify-between gap-2 rounded-[16px] border border-white/[0.1] bg-black/35 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-medium text-[#F7EFEA]">
                        {meta.name}
                      </span>
                      <span className="rounded-full bg-[#F07A00]/15 px-2 py-0.5 text-[10px] font-medium text-[#F07A00]">
                        {entry.models.length} model{entry.models.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[12px] text-[#F7EFEA]/55 tabular-nums">
                      {entry.maskedKey}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={`Refresh ${meta.name} models`}
                      onClick={() => void handleRefreshProvider(entry.provider)}
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.06] text-[#F7EFEA]/75 hover:bg-white/[0.12] hover:text-[#F7EFEA]"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveProviderKey(entry.provider)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/12 px-3 text-[11.5px] font-medium text-rose-500 hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Remove key</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
