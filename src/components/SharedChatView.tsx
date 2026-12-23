import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  Copy,
  Globe,
  Loader2,
  Sparkles,
  User,
} from 'lucide-react';
import { DEFAULT_SITE_CONFIG, SharedChatSnapshot, SiteConfig, ThemeMode } from '../types/ember';
import { MoltenBackground } from './MoltenBackground';
import { MarkdownMessage } from './MarkdownMessage';
import { AttachmentStrip } from './AttachmentPreview';
import { extractFollowUpOptions } from './FollowUpSelectorCard';
import { buildPublicShareUrl, copyTextSafely, fetchSharedChat } from '../lib/shareApi';
import { isNativeApp } from '../lib/apiConfig';

interface SharedChatViewProps {
  shareId: string;
  siteConfig?: SiteConfig;
  theme?: ThemeMode;
  isAuthenticated: boolean;
  onContinueConversation: (snapshot: SharedChatSnapshot) => void;
  onGoHome: () => void;
}

const EASE_EMBER: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const SharedChatView: React.FC<SharedChatViewProps> = ({
  shareId,
  siteConfig = DEFAULT_SITE_CONFIG,
  theme = 'ember',
  isAuthenticated,
  onContinueConversation,
  onGoHome,
}) => {
  const [snapshot, setSnapshot] = useState<SharedChatSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);
    fetchSharedChat(shareId)
      .then((data) => {
        if (!cancelled) {
          setSnapshot(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Shared chat not found.');
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [shareId]);

  const handleCopyLink = async () => {
    const ok = await copyTextSafely(buildPublicShareUrl(shareId));
    if (ok) {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const handleCopyMessage = async (id: string, text: string) => {
    const ok = await copyTextSafely(text);
    if (ok) {
      setCopiedMsgId(id);
      window.setTimeout(() => setCopiedMsgId((curr) => (curr === id ? null : curr)), 1600);
    }
  };

  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-[var(--ember-canvas-bg)]">
      <MoltenBackground mode="chat" theme={theme} />

      {/* Top Glass Header */}
      <header className="relative z-10 mx-auto flex w-full max-w-[920px] shrink-0 items-center justify-between gap-3 px-4 sm:px-6 pt-[calc(var(--safe-top)+14px)] pb-3">
        <button
          type="button"
          onClick={onGoHome}
          className="flex min-h-[44px] items-center gap-2.5 rounded-full pr-2 text-left transition-opacity hover:opacity-90"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/95 p-1 ring-1 ring-white/40 shadow-[0_4px_14px_rgba(240,122,0,0.28)]">
            <img
              src={siteConfig.logoUrl || '/loga-ml-mark.png'}
              alt={siteConfig.appName}
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <span className="block text-[15px] font-semibold tracking-[-0.02em] text-[#F7EFEA]">
              {siteConfig.appName}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#F7EFEA]/55">
              <Globe className="h-3 w-3 text-[#F07A00]" />
              Shared conversation
            </span>
          </div>
        </button>

        <div className="flex items-center gap-2">
          {!isNativeApp() && (
            <a
              href={`in.loganathanm.ai://share/${encodeURIComponent(shareId)}`}
              className="ember-on-accent inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[var(--ember-orange)] px-3.5 text-[12.5px] font-semibold text-white transition-brightness hover:brightness-110 sm:hidden"
            >
              <span>Open in App</span>
            </a>
          )}

          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="ember-glass inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium text-[#F7EFEA]/90 transition-colors hover:bg-white/[0.12]"
          >
            {copiedLink ? (
              <Check className="h-3.5 w-3.5 text-[#34D399]" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-[#F07A00]" />
            )}
            <span>{copiedLink ? 'Copied' : 'Copy link'}</span>
          </button>

          <button
            type="button"
            onClick={onGoHome}
            className="ember-glass inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium text-[#F7EFEA]/90 transition-colors hover:bg-white/[0.12]"
          >
            <span>{isAuthenticated ? 'Open App' : 'Sign in'}</span>
          </button>
        </div>
      </header>

      {/* Main Scrollable Content */}
      <main className="no-scrollbar relative z-10 flex-1 overflow-y-auto px-4 sm:px-6 pb-28">
        <div className="mx-auto w-full max-w-[820px] pt-2">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-24 text-center">
              <Loader2 className="h-7 w-7 animate-spin text-[#F07A00]" />
              <p className="mt-3 text-[14px] text-[#F7EFEA]/65">Loading shared chat…</p>
            </div>
          ) : errorMsg || !snapshot ? (
            <div className="mx-auto mt-12 max-w-[460px] rounded-[24px] border border-white/[0.1] bg-[#1D0502]/85 p-6 text-center shadow-[0_20px_60px_rgba(0,0,0,0.6)]">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#D93A00]/20 text-[#FF8559] ring-1 ring-[#D93A00]/40">
                <AlertTriangle className="h-6 w-6" />
              </span>
              <h1 className="mt-4 text-[19px] font-semibold text-[#F7EFEA]">
                Shared chat unavailable
              </h1>
              <p className="mt-2 text-[13.5px] leading-relaxed text-[#F7EFEA]/65">
                {errorMsg || 'This link may have expired or been removed by its creator.'}
              </p>
              <button
                type="button"
                onClick={onGoHome}
                className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-gradient-to-r from-[#F07A00] to-[#FF9436] px-6 text-[13.5px] font-semibold text-[#050000] transition-transform active:scale-95"
              >
                <span>Go to Loga ML Ai</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <>
              {/* Snapshot Title Banner */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, ease: EASE_EMBER }}
                className="mb-7 rounded-[24px] border border-white/[0.09] bg-white/[0.03] px-5 py-4 backdrop-blur-xl"
              >
                <h1 className="text-[22px] sm:text-[26px] font-semibold leading-tight tracking-[-0.02em] text-[#F7EFEA]">
                  {snapshot.title}
                </h1>
                <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-[#F7EFEA]/55">
                  <span className="inline-flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5 text-[#F07A00]" />
                    {snapshot.authorName ? `Shared by ${snapshot.authorName}` : 'Shared anonymously'}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-[#F07A00]" />
                    {new Date(snapshot.updatedAt).toLocaleDateString(undefined, {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                    })}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-black/40 px-2.5 py-0.5 text-[11px] text-[#F7EFEA]/75">
                    <Sparkles className="h-3 w-3 text-[#F07A00]" />
                    {snapshot.modelLabel || snapshot.modelId || 'Loga ML Ai'}
                  </span>
                </div>
              </motion.div>

              {/* Conversation Thread */}
              <div className="space-y-6">
                {snapshot.messages.map((msg) => {
                  if (msg.role === 'user') {
                    return (
                      <div key={msg.id} className="group flex flex-col items-end">
                        {msg.attachments && msg.attachments.length > 0 && (
                          <div className="mb-2">
                            <AttachmentStrip attachments={msg.attachments} align="right" />
                          </div>
                        )}
                        <div
                          className="ember-shadow-soft ember-on-accent max-w-[85%] md:max-w-[72%] rounded-[24px] rounded-br-[8px] px-4 py-3 text-[15px] leading-[1.45] text-white"
                          style={{
                            background:
                              'linear-gradient(135deg, var(--ember-orange, #2563EB) 0%, var(--ember-core, #0EA5E9) 100%)',
                            boxShadow:
                              '0 10px 28px color-mix(in srgb, var(--ember-orange, #2563EB) 26%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.28)',
                          }}
                        >
                          <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                        </div>
                      </div>
                    );
                  }

                  const { cleanMarkdown } = extractFollowUpOptions(msg.content, false);
                  const displayMd = cleanMarkdown || msg.content;

                  return (
                    <div key={msg.id} className="w-full">
                      <MarkdownMessage content={displayMd} isStreaming={false} />
                      <div className="mt-1.5 flex items-center gap-1">
                        <button
                          type="button"
                          aria-label="Copy response"
                          onClick={() => void handleCopyMessage(msg.id, displayMd)}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-2.5 text-[12px] text-[#F7EFEA]/50 transition-colors hover:bg-white/[0.08] hover:text-[#F7EFEA]"
                        >
                          {copiedMsgId === msg.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-[#F07A00]" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </main>

      {/* Bottom Sticky Continue CTA (like ChatGPT shared chat footer) */}
      {snapshot && !loading && !errorMsg && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center bg-gradient-to-t from-[var(--ember-canvas-bg)] via-[var(--ember-canvas-bg)]/85 to-transparent px-4 pt-8 pb-[calc(var(--safe-bottom)+16px)]">
          <div className="pointer-events-auto ember-shadow-deep flex w-full max-w-[540px] items-center justify-between gap-3 rounded-full border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)]/95 p-1.5 pl-4 backdrop-blur-2xl">
            <span className="hidden sm:inline text-[12.5px] font-medium text-[var(--ember-text-muted)]">
              Want to ask follow-ups?
            </span>
            <div className="flex flex-1 sm:flex-initial items-center justify-end gap-2">
              <button
                type="button"
                onClick={onGoHome}
                className="min-h-[40px] rounded-full px-3.5 text-[12.5px] font-medium text-[var(--ember-text)] transition-colors hover:bg-[var(--ember-pill-bg)]"
              >
                New chat
              </button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => onContinueConversation(snapshot)}
                className="ember-on-accent inline-flex min-h-[40px] flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-full px-5 text-[13px] font-semibold text-white shadow-[0_6px_20px_color-mix(in_srgb,var(--ember-orange)_35%,transparent)] transition-brightness hover:brightness-110"
                style={{
                  background:
                    'linear-gradient(135deg, var(--ember-orange, #2563EB) 0%, var(--ember-core, #0EA5E9) 100%)',
                }}
              >
                <span>Continue this conversation</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </motion.button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
