import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Check,
  ChevronDown,
  FileText,
  Image as ImageIcon,
  KeyRound,
  Mic,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { ChatErrorCode, GeminiModelInfo, PROVIDER_MAP } from '../types/ember';

interface ModelPickerProps {
  models: GeminiModelInfo[];
  selectedModelId: string;
  onSelectModel: (id: string) => void;
  loading: boolean;
  error: string | null;
  errorCode?: ChatErrorCode;
  onRetryLoad: () => void;
  onOpenApiKeys: () => void;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  align?: 'bottom-left' | 'top-center';
  compact?: boolean;
}

export const ModelPicker: React.FC<ModelPickerProps> = ({
  models,
  selectedModelId,
  onSelectModel,
  loading,
  error,
  onRetryLoad,
  onOpenApiKeys,
  open,
  onToggle,
  onClose,
  align = 'bottom-left',
  compact = false,
}) => {
  const activeModel = models.find((m) => m.id === selectedModelId);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  const label = loading
    ? 'Loading…'
    : activeModel?.displayName || (models.length === 0 ? 'Add API key' : 'Select model');

  return (
    <div className="relative min-w-0">
      <motion.button
        type="button"
        whileTap={{ scale: 0.95 }}
        onClick={onToggle}
        aria-label="Select AI model"
        className={`inline-flex max-w-full items-center gap-1.5 rounded-full bg-white/[0.06] font-medium text-[#F7EFEA]/90 ring-1 ring-white/[0.08] transition-colors hover:bg-white/[0.12] ${
          compact
            ? 'min-h-[44px] lg:min-h-[36px] px-2.5 sm:px-3.5 lg:px-3 text-[12px]'
            : 'min-h-[44px] px-3.5 text-[13px]'
        }`}
      >
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
            error || models.length === 0 ? 'bg-[#FF6B4A]' : 'bg-[#F07A00]'
          }`}
        />
        <span className={`${compact ? 'max-w-[144px] sm:max-w-[172px]' : 'max-w-[176px]'} truncate`}>
          {label}
        </span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#F7EFEA]/55" />
      </motion.button>

      <AnimatePresence>
        {open && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 z-40 bg-black/45 sm:bg-transparent backdrop-blur-[2px] sm:backdrop-blur-none"
              onClick={onClose}
            />
            <motion.div
              initial={{ opacity: 0, y: align === 'top-center' ? -10 : 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: align === 'top-center' ? -8 : 10, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 390, damping: 32 }}
              className={`ember-shadow-deep fixed inset-x-4 z-50 mx-auto max-w-[360px] rounded-[24px] border border-white/[0.14] bg-[#120201]/[0.98] p-2.5 backdrop-blur-2xl sm:absolute sm:inset-x-auto sm:mx-0 sm:w-[308px] sm:p-2 ${
                align === 'top-center'
                  ? 'top-[calc(var(--safe-top)+68px)] sm:top-[calc(100%+8px)] sm:left-1/2 sm:-translate-x-1/2'
                  : 'bottom-[calc(var(--safe-bottom)+92px)] sm:bottom-[calc(100%+10px)] sm:left-0'
              }`}
            >
              <div className="flex items-center justify-between px-3 py-2">
                <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#F7EFEA]/45">
                  Your Key&apos;s Models
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenApiKeys();
                    }}
                    className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10.5px] font-medium text-[#F07A00] hover:bg-white/[0.12]"
                  >
                    Keys
                  </button>
                  <button
                    type="button"
                    onClick={onRetryLoad}
                    aria-label="Refresh models"
                    className="rounded-full p-1 text-[#F7EFEA]/55 hover:bg-white/[0.08] hover:text-[#F7EFEA]"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {loading && models.length === 0 ? (
                <div className="space-y-2 p-2">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="ember-skeleton h-12 rounded-[16px]" />
                  ))}
                </div>
              ) : error ? (
                <div className="m-1 rounded-[16px] border border-white/[0.1] bg-[#240502]/90 p-3 text-xs text-[#F7EFEA]/85">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF7B54]" />
                    <div>
                      <p className="font-medium text-[#F7EFEA]">Could not load models</p>
                      <p className="mt-0.5 text-[#F7EFEA]/65">{error}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={onRetryLoad}
                          className="inline-flex items-center gap-1 rounded-full bg-white/[0.1] px-2.5 py-1 text-[11px] font-medium text-[#F7EFEA] hover:bg-white/[0.16]"
                        >
                          <RefreshCw className="h-3 w-3" />
                          Retry
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenApiKeys();
                          }}
                          className="inline-flex items-center gap-1 rounded-full bg-[#F07A00] px-2.5 py-1 text-[11px] font-medium text-[#050000]"
                        >
                          <KeyRound className="h-3 w-3" />
                          API Keys
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : models.length === 0 ? (
                <div className="px-3 py-4 text-center">
                  <p className="text-xs text-[#F7EFEA]/60">
                    Verify an API key to fetch models from Gemini, OpenAI, Anthropic, Groq, or OpenRouter.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenApiKeys();
                    }}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#F07A00] px-3.5 py-1.5 text-xs font-medium text-[#050000]"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Add API Key
                  </button>
                </div>
              ) : (
                <div className="no-scrollbar max-h-[280px] space-y-1 overflow-y-auto pr-0.5">
                  {models.map((m) => {
                    const active = m.id === selectedModelId;
                    const providerName = PROVIDER_MAP[m.provider]?.name || m.provider;
                    const ctxLabel =
                      m.inputTokenLimit >= 1000000
                        ? '1M ctx'
                        : m.inputTokenLimit > 0
                          ? `${Math.round(m.inputTokenLimit / 1024)}K ctx`
                          : '';
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          onSelectModel(m.id);
                          onClose();
                        }}
                        className={`flex w-full items-start justify-between rounded-[16px] px-3 py-2 text-left transition-colors ${
                          active
                            ? 'bg-[#F07A00]/18 ring-1 ring-[#F07A00]/45'
                            : 'hover:bg-white/[0.06]'
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-[13px] font-medium text-[#F7EFEA]">
                              {m.displayName}
                            </span>
                            <span className="rounded-full bg-white/[0.08] px-1.5 py-0.5 text-[9.5px] font-medium text-[#F7EFEA]/65">
                              {providerName}
                            </span>
                            {m.thinking && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-[#F07A00]/15 px-1.5 py-0.5 text-[9.5px] font-medium text-[#F07A00]">
                                <Sparkles className="h-2.5 w-2.5" />
                                Think
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex items-center gap-2 text-[10.5px] text-[#F7EFEA]/45">
                            <span
                              className={`inline-flex items-center gap-0.5 ${
                                m.capabilities.images ? 'text-[#F7EFEA]/70' : 'line-through opacity-40'
                              }`}
                            >
                              <ImageIcon className="h-2.5 w-2.5" /> Img
                            </span>
                            <span
                              className={`inline-flex items-center gap-0.5 ${
                                m.capabilities.pdf ? 'text-[#F7EFEA]/70' : 'line-through opacity-40'
                              }`}
                            >
                              <FileText className="h-2.5 w-2.5" /> PDF
                            </span>
                            <span
                              className={`inline-flex items-center gap-0.5 ${
                                m.capabilities.voice ? 'text-[#F7EFEA]/70' : 'line-through opacity-40'
                              }`}
                            >
                              <Mic className="h-2.5 w-2.5" /> Voice
                            </span>
                            {ctxLabel && <span className="tabular-nums">· {ctxLabel}</span>}
                          </div>
                        </div>
                        {active && <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#F07A00]" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};
