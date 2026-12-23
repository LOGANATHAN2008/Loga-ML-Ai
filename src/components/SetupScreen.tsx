import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Loader2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { PrivacyPolicyContent } from './PrivacyPolicyContent';
import { ChatErrorCode, PROVIDERS, PROVIDER_MAP, ProviderId } from '../types/ember';

interface SetupScreenProps {
  open: boolean;
  onVerifyKey: (
    provider: ProviderId,
    rawKey: string,
  ) => Promise<{ ok: boolean; count?: number; error?: string; errorCode?: ChatErrorCode }>;
  onDismiss: () => void;
  onOpenSettingsKeys: () => void;
}

const EASE_EMBER: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const SetupScreen: React.FC<SetupScreenProps> = ({
  open,
  onVerifyKey,
  onDismiss,
  onOpenSettingsKeys,
}) => {
  const [selectedProvider, setSelectedProvider] = useState<ProviderId>('gemini');
  const [keyInput, setKeyInput] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  const activeMeta = PROVIDER_MAP[selectedProvider];

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyInput.trim() || verifying) return;
    setVerifying(true);
    setErrorMsg(null);
    const res = await onVerifyKey(selectedProvider, keyInput);
    setVerifying(false);
    if (res.ok) {
      setKeyInput('');
      onDismiss();
    } else {
      setErrorMsg(res.error || 'Could not verify API key.');
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25, ease: EASE_EMBER }}
          className="fixed inset-0 z-[75] flex items-center justify-center overflow-y-auto bg-[#050000]/82 p-4 backdrop-blur-xl"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Bring Your Own Key Setup"
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.32, ease: EASE_EMBER }}
            className="ember-shadow-deep my-auto max-h-[calc(100dvh-24px)] w-full max-w-[540px] overflow-y-auto no-scrollbar rounded-[28px] border border-white/[0.12] bg-[#120201]/96 p-4 sm:p-6"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-[70px] sm:h-14 sm:w-[84px] shrink-0 items-center justify-center overflow-hidden rounded-[14px] border border-white/[0.2] bg-white p-1.5 shadow-md">
                  <img
                    src="/loga-ml-logo.png"
                    alt="Loga ML Ai logo"
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#F07A00]">
                    Loga ML Ai
                  </div>
                  <h2 className="text-[18px] sm:text-[20px] font-medium tracking-[-0.02em] text-[#F7EFEA]">
                    Bring Your Own Key
                  </h2>
                  <p className="text-[12px] text-[#F7EFEA]/55">
                    Unlimited messages · Keys stored only in browser
                  </p>
                </div>
              </div>

              <button
                type="button"
                aria-label="Close setup"
                onClick={onDismiss}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-[#F7EFEA]/70 hover:bg-white/[0.12] hover:text-[#F7EFEA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 3 Quick Steps */}
            <div className="mt-4 grid grid-cols-3 gap-2">
              <div className="rounded-[16px] border border-white/[0.08] bg-white/[0.03] p-2.5 sm:p-3">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#F07A00]/20 text-[11px] font-semibold text-[#F07A00]">
                  1
                </span>
                <p className="mt-1 text-[12px] font-medium text-[#F7EFEA]">
                  Pick provider
                </p>
                <p className="mt-0.5 hidden sm:block text-[11px] leading-snug text-[#F7EFEA]/55">
                  Get a key from any official portal below.
                </p>
              </div>
              <div className="rounded-[16px] border border-white/[0.08] bg-white/[0.03] p-2.5 sm:p-3">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#F07A00]/20 text-[11px] font-semibold text-[#F07A00]">
                  2
                </span>
                <p className="mt-1 text-[12px] font-medium text-[#F7EFEA]">
                  Paste &amp; Verify
                </p>
                <p className="mt-0.5 hidden sm:block text-[11px] leading-snug text-[#F7EFEA]/55">
                  Loga ML Ai loads real models unlocked by your key.
                </p>
              </div>
              <div className="rounded-[16px] border border-white/[0.08] bg-white/[0.03] p-2.5 sm:p-3">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#F07A00]/20 text-[11px] font-semibold text-[#F07A00]">
                  3
                </span>
                <p className="mt-1 text-[12px] font-medium text-[#F7EFEA]">
                  Chat privately
                </p>
                <p className="mt-0.5 hidden sm:block text-[11px] leading-snug text-[#F7EFEA]/55">
                  Keys stay local in your browser per account.
                </p>
              </div>
            </div>

            {/* Provider Links Directory + Quick Verify */}
            <div className="mt-5">
              <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#F7EFEA]/45">
                Get an API key
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {PROVIDERS.map((p) => {
                  const active = p.id === selectedProvider;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedProvider(p.id);
                        setErrorMsg(null);
                      }}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-colors ${
                        active
                          ? 'bg-[#F07A00] text-[#050000]'
                          : 'bg-white/[0.06] text-[#F7EFEA]/80 ring-1 ring-white/[0.08] hover:bg-white/[0.12]'
                      }`}
                    >
                      <span>{p.name}</span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 rounded-[20px] border border-white/[0.08] bg-[#0A0101]/90 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[13.5px] font-medium text-[#F7EFEA]">
                      {activeMeta.name} Key Setup
                    </p>
                    <p className="mt-0.5 text-[12px] text-[#F7EFEA]/55">
                      {activeMeta.setupStep}
                    </p>
                  </div>
                  <a
                    href={activeMeta.keyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full bg-white/[0.08] px-3 py-1.5 text-[12px] font-medium text-[#F07A00] ring-1 ring-white/[0.1] hover:bg-white/[0.14]"
                  >
                    <span>Get {activeMeta.name} key</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>

                {/* All 5 quick links always accessible at a glance */}
                <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 border-t border-white/[0.06] pt-2.5 text-[11px] text-[#F7EFEA]/55">
                  <span>All key portals:</span>
                  {PROVIDERS.map((p) => (
                    <a
                      key={p.id}
                      href={p.keyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 text-[#F7EFEA]/75 underline decoration-white/[0.2] underline-offset-2 hover:text-[#F07A00]"
                    >
                      {p.name}
                    </a>
                  ))}
                </div>

                <form onSubmit={(e) => void handleVerify(e)} className="mt-3 flex flex-col gap-2.5 sm:flex-row">
                  <div className="relative flex flex-1 items-center rounded-[14px] border border-white/[0.12] bg-black/50 px-3 focus-within:border-[#F07A00]/65">
                    <KeyRound className="h-4 w-4 shrink-0 text-[#F7EFEA]/40" />
                    <input
                      type="password"
                      value={keyInput}
                      onChange={(e) => setKeyInput(e.target.value)}
                      autoComplete="off"
                      spellCheck={false}
                      placeholder={`Paste ${activeMeta.name} key (${activeMeta.placeholder})`}
                      aria-label={`${activeMeta.name} API key`}
                      className="min-h-[44px] w-full bg-transparent px-2.5 text-[13.5px] text-[#F7EFEA] placeholder:text-[#F7EFEA]/35 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!keyInput.trim() || verifying}
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-[14px] bg-[#F07A00] px-4 text-[13.5px] font-medium text-[#050000] transition-brightness hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {verifying ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Verifying…</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Verify Key</span>
                      </>
                    )}
                  </button>
                </form>

                {errorMsg && (
                  <div
                    role="alert"
                    className="mt-3 flex items-start gap-2 rounded-[14px] border border-rose-500/35 bg-rose-500/10 px-3 py-2.5 text-[12px] text-[var(--ember-text)]"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                    <div className="space-y-1.5">
                      <p>{errorMsg}</p>
                      {selectedProvider === 'gemini' &&
                        /free tier|limit:\s*0|quota/i.test(errorMsg) && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedProvider('groq');
                              setKeyInput('');
                              setErrorMsg(null);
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
            </div>

            {/* Expandable Privacy Notice */}
            <div className="mt-4">
              <button
                type="button"
                onClick={() => setPrivacyOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#F7EFEA]/70 hover:text-[#F07A00]"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#F07A00]" />
                <span>{privacyOpen ? 'Hide Privacy & Key Policy' : 'How Loga ML Ai protects your API keys'}</span>
              </button>
              {privacyOpen && (
                <div className="mt-2.5 max-h-[190px] overflow-y-auto pr-1">
                  <PrivacyPolicyContent />
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-4">
              <button
                type="button"
                onClick={() => {
                  onDismiss();
                  onOpenSettingsKeys();
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 text-[13px] font-medium text-[#F7EFEA]/80 hover:text-[#F07A00]"
              >
                <span>Open Settings → API Keys</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={onDismiss}
                className="min-h-[40px] rounded-full bg-white/[0.08] px-4 py-1.5 text-[13px] font-medium text-[#F7EFEA]/85 hover:bg-white/[0.14]"
              >
                Skip for now
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
