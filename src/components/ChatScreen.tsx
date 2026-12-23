import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowDown,
  Check,
  Copy,
  Pencil,
  RefreshCw,
  Share,
  SquarePen,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AppSettings,
  ChatErrorCode,
  ChatMessage,
  FeedbackRating,
  GeminiModelInfo,
  PromptBarSendMeta,
  PromptEffort,
  ProviderId,
  SiteConfig,
} from '../types/ember';
import { MarkdownMessage } from './MarkdownMessage';
import { extractFollowUpOptions, FollowUpSelectorCard } from './FollowUpSelectorCard';
import { AttachmentStrip } from './AttachmentPreview';
import { PromptBar } from './PromptBar';
import { TwoBarMenuIcon } from './HomeScreen';
import { speakText, stopSpeaking } from '../lib/speech';

interface ChatScreenProps {
  siteConfig: SiteConfig;
  messages: ChatMessage[];
  isWorking: boolean;
  streamingMessageId: string | null;
  models: GeminiModelInfo[];
  selectedModel: GeminiModelInfo | null;
  selectedModelId: string;
  hasVerifiedKey: boolean;
  onSelectModel: (id: string) => void;
  modelsLoading: boolean;
  modelsError: string | null;
  modelsErrorCode?: ChatErrorCode;
  onRetryModels: () => void;
  onOpenApiKeys: () => void;
  effort: PromptEffort;
  onSelectEffort: (effort: PromptEffort) => void;
  activeSources: string[];
  onToggleSource: (sourceKey: string) => void;
  settings: AppSettings;
  onClose: () => void;
  onNewChat: () => void;
  onShareChat?: () => void;
  onOpenHistory: () => void;
  onOpenVoice: () => void;
  sttProvider?: ProviderId;
  sttApiKey?: string;
  onSendMessage: (text: string, meta?: PromptBarSendMeta) => void;
  onStopGenerating: () => void;
  onRegenerate: (assistantMessageId: string) => void;
  onEditAndResend: (userMessageId: string, newContent: string) => void;
  onSetFeedback: (messageId: string, feedback: FeedbackRating) => void;
}

const EASE_EMBER: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const ChatScreen: React.FC<ChatScreenProps> = ({
  siteConfig,
  messages,
  isWorking,
  streamingMessageId,
  models,
  selectedModel,
  selectedModelId,
  hasVerifiedKey,
  onSelectModel,
  modelsLoading,
  modelsError,
  modelsErrorCode,
  onRetryModels,
  onOpenApiKeys,
  effort,
  onSelectEffort,
  activeSources,
  onToggleSource,
  settings,
  onClose,
  onNewChat,
  onShareChat,
  onOpenHistory,
  onOpenVoice,
  sttProvider,
  sttApiKey,
  onSendMessage,
  onStopGenerating,
  onRegenerate,
  onEditAndResend,
  onSetFeedback,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [composerCompact, setComposerCompact] = useState(false);

  const listRef = useRef<HTMLDivElement | null>(null);
  const pinnedBottomRef = useRef(true);
  const lastScrollTopRef = useRef(0);
  const suppressAutoScrollRef = useRef(0);

  const voiceAllowed = siteConfig.allowVoiceMode && hasVerifiedKey && Boolean(selectedModel);
  const voiceDisabledReason = !siteConfig.allowVoiceMode
    ? 'Voice mode is disabled by the admin.'
    : !hasVerifiedKey
      ? 'Voice disabled — verify an API key first.'
      : 'Select a model to start Voice mode.';

  const scrollToBottom = (smooth = true) => {
    const el = listRef.current;
    if (!el) return;
    suppressAutoScrollRef.current = Date.now() + 260;
    if (smooth) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    } else {
      el.scrollTop = el.scrollHeight;
    }
    pinnedBottomRef.current = true;
    setShowScrollBottom(false);
  };

  useEffect(() => {
    if (messages.length === 0) {
      setComposerCompact(false);
      lastScrollTopRef.current = 0;
    }
  }, [messages.length]);

  useEffect(() => {
    if (!pinnedBottomRef.current) return;
    const raf = window.requestAnimationFrame(() => {
      scrollToBottom(!isWorking);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [messages, isWorking]);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const handleScroll = () => {
    const el = listRef.current;
    if (!el) return;
    const currTop = el.scrollTop;
    const prevTop = lastScrollTopRef.current;
    lastScrollTopRef.current = currTop;

    const distanceFromBottom = el.scrollHeight - currTop - el.clientHeight;
    const atBottom = distanceFromBottom < 80;
    pinnedBottomRef.current = atBottom;
    setShowScrollBottom(distanceFromBottom > 120);

    if (Date.now() < suppressAutoScrollRef.current) return;
    const hasScrollableRoom = el.scrollHeight > el.clientHeight + 48;
    const delta = currTop - prevTop;
    if (hasScrollableRoom && delta > 6 && currTop > 16) {
      setComposerCompact(true);
    } else if (currTop <= 8) {
      setComposerCompact(false);
    }
  };

  const handleCopyMessage = async (id: string, text: string) => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600);
    }
  };

  const handleReadAloud = (msg: ChatMessage) => {
    if (speakingId === msg.id) {
      stopSpeaking();
      setSpeakingId(null);
      return;
    }
    setSpeakingId(msg.id);
    speakText(msg.content, {
      voiceName: settings.voiceName,
      voicePersonaId: settings.voicePersonaId,
      rate: settings.voiceRate,
      emotionMode: settings.voiceEmotion,
      expressive: settings.voiceExpressiveMode !== false,
      onEnd: () => setSpeakingId((curr) => (curr === msg.id ? null : curr)),
      onError: () => setSpeakingId((curr) => (curr === msg.id ? null : curr)),
    });
  };

  return (
    <motion.section
      key="screen-chat"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{
        opacity: 0,
        scale: 0.99,
        transition: { duration: 0.24, ease: EASE_EMBER },
      }}
      className="absolute inset-0 z-10 flex min-h-0 flex-col pt-[calc(var(--safe-top)+12px)] sm:pt-[calc(var(--safe-top)+16px)] pb-[calc(var(--safe-bottom)+14px)] sm:pb-[calc(var(--safe-bottom)+24px)]"
    >
      {/* Top Bar: Native ChatGPT/Claude header (Two-Bar Menu left, Close pill center, New chat compose right) */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.48, ease: EASE_EMBER }}
        className="mx-auto flex w-full max-w-[968px] shrink-0 items-center justify-between gap-2 px-4 min-[375px]:px-6 pb-3 sm:pb-4"
      >
        <motion.button
          type="button"
          aria-label="Open chat history"
          whileTap={{ scale: 0.94 }}
          onClick={onOpenHistory}
          className="ember-glass ember-shadow-soft flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#F7EFEA]/90 transition-colors hover:bg-white/[0.12] hover:text-[#F7EFEA] lg:hidden"
        >
          <TwoBarMenuIcon className="h-[18px] w-[18px]" />
        </motion.button>

        <div className="hidden lg:block w-[84px] shrink-0" />

        <div className="flex items-center justify-center">
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={onClose}
            className="ember-glass ember-shadow-soft inline-flex min-h-[44px] lg:min-h-[36px] shrink-0 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium text-[#F7EFEA]/90 transition-colors hover:bg-white/[0.12] hover:text-[#F7EFEA]"
          >
            <X className="h-3.5 w-3.5 text-[#F7EFEA]/70" strokeWidth={2} />
            <span>Close chat</span>
          </motion.button>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {siteConfig.allowChatSharing && onShareChat && messages.length > 0 && (
            <motion.button
              type="button"
              aria-label="Share chat"
              title="Share chat link"
              whileTap={{ scale: 0.94 }}
              disabled={isWorking}
              onClick={onShareChat}
              className="ember-glass ember-shadow-soft flex h-11 w-11 lg:h-9 lg:w-9 shrink-0 items-center justify-center rounded-full text-[#F7EFEA]/85 transition-colors hover:bg-white/[0.12] hover:text-[#F7EFEA] disabled:opacity-45"
            >
              <Share className="h-[16px] w-[16px]" strokeWidth={1.9} />
            </motion.button>
          )}
          <motion.button
            type="button"
            aria-label="New chat"
            title="Start new chat"
            whileTap={{ scale: 0.94 }}
            onClick={onNewChat}
            className="ember-glass ember-shadow-soft flex h-11 w-11 lg:h-9 lg:w-9 shrink-0 items-center justify-center rounded-full text-[#F7EFEA]/85 transition-colors hover:bg-white/[0.12] hover:text-[#F7EFEA]"
          >
            <SquarePen className="h-[17px] w-[17px]" strokeWidth={1.9} />
          </motion.button>
        </div>
      </motion.div>

      {/* Scrollable Message Thread: full-screen ChatGPT app reading flow */}
      <div
        ref={listRef}
        onScroll={handleScroll}
        className="no-scrollbar relative flex-1 min-h-0 overflow-y-auto px-4 min-[375px]:px-5 sm:px-6 pt-2 pb-4"
      >
        <div className="mx-auto w-full max-w-[920px] space-y-6">
          {messages.map((msg, msgIdx) => {
            const isUser = msg.role === 'user';
            const isThisStreaming = msg.id === streamingMessageId;
            const isWaitingFirstChunk =
              isThisStreaming && msg.content.trim().length === 0 && !msg.error;
            const isLastMessage = msgIdx === messages.length - 1;

            if (isUser) {
              const isEditingThis = editingId === msg.id;

              return (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 16, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.48, ease: EASE_EMBER }}
                  className="group flex flex-col items-end"
                >
                  {msg.attachments && msg.attachments.length > 0 && (
                    <div className="mb-2">
                      <AttachmentStrip attachments={msg.attachments} align="right" />
                    </div>
                  )}

                  {isEditingThis ? (
                    <div className="w-full max-w-[85%] rounded-[24px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] p-4 ember-shadow-soft">
                      <textarea
                        autoFocus
                        rows={3}
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            const trimmed = editDraft.trim();
                            if (trimmed) {
                              setEditingId(null);
                              onEditAndResend(msg.id, trimmed);
                            }
                          }
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        className="w-full resize-none bg-transparent text-[15px] text-[var(--ember-text)] focus:outline-none"
                      />
                      <div className="mt-3 flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-full bg-[var(--ember-pill-bg)] px-3.5 py-1.5 text-xs font-medium text-[var(--ember-text)] hover:brightness-95"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const trimmed = editDraft.trim();
                            if (trimmed) {
                              setEditingId(null);
                              onEditAndResend(msg.id, trimmed);
                            }
                          }}
                          className="ember-on-accent rounded-full bg-[var(--ember-orange)] px-4 py-1.5 text-xs font-medium text-white hover:brightness-110"
                        >
                          Save &amp; Resend
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div
                        className={`ember-shadow-soft ember-on-accent max-w-[82%] md:max-w-[70%] rounded-[24px] rounded-br-[8px] px-4 py-3 text-[15px] leading-[1.45] text-[#F7EFEA] ${siteConfig.userBubbleStyle === 'glass'
                          ? 'border border-white/[0.14] bg-white/[0.08] backdrop-blur-xl'
                          : ''
                          }`}
                        style={
                          siteConfig.userBubbleStyle === 'glass'
                            ? undefined
                            : siteConfig.userBubbleStyle === 'solid'
                              ? { backgroundColor: siteConfig.accentColor || 'var(--ember-orange, #2563EB)', color: '#FFFFFF' }
                              : {
                                background: `linear-gradient(135deg, ${siteConfig.accentColor || 'var(--ember-orange, #2563EB)'} 0%, ${siteConfig.accentSecondary || 'var(--ember-core, #0EA5E9)'} 100%)`,
                                color: '#FFFFFF',
                                boxShadow:
                                  '0 10px 28px color-mix(in srgb, var(--ember-orange, #2563EB) 26%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.28)',
                              }
                        }
                      >
                        <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                      </div>

                      <div className="mt-2 flex items-center gap-1 opacity-85 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100 transition-opacity">
                        <button
                          type="button"
                          aria-label="Copy prompt"
                          onClick={() => handleCopyMessage(msg.id, msg.content)}
                          className="flex min-h-[44px] min-w-[44px] lg:min-h-[32px] lg:min-w-[32px] items-center justify-center rounded-full p-2 text-[#F7EFEA]/50 hover:bg-white/[0.08] hover:text-[#F7EFEA]"
                        >
                          {copiedId === msg.id ? (
                            <Check className="h-3.5 w-3.5 text-[#F07A00]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                        {!isWorking && (
                          <button
                            type="button"
                            aria-label="Edit and resend prompt"
                            onClick={() => {
                              setEditingId(msg.id);
                              setEditDraft(msg.content);
                            }}
                            className="flex min-h-[44px] min-w-[44px] lg:min-h-[32px] lg:min-w-[32px] items-center justify-center rounded-full p-2 text-[#F7EFEA]/50 hover:bg-white/[0.08] hover:text-[#F7EFEA]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </motion.div>
              );
            }

            const { cleanMarkdown, spec: followUpSpec } = extractFollowUpOptions(
              msg.content,
              isThisStreaming,
            );

            return (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, ease: EASE_EMBER }}
                className="group w-full"
              >
                <div className="min-w-0 w-full">
                  <div className="w-full py-0.5 sm:py-1">
                    {isWaitingFirstChunk ? (
                      <div className="flex items-center gap-2 py-0.5">
                        <span className="ember-shimmer-text text-[14px] font-medium tracking-[-0.01em]">
                          {siteConfig.workingLabel || `${siteConfig.appName} is working…`}
                        </span>
                      </div>
                    ) : (
                      <>
                        {cleanMarkdown ? (
                          <MarkdownMessage
                            content={cleanMarkdown}
                            isStreaming={isThisStreaming}
                          />
                        ) : (
                          !msg.error && (
                            <p className="text-[13px] italic text-[#F7EFEA]/45">
                              {isThisStreaming ? 'Loga ML Ai is working…' : 'Generation stopped.'}
                            </p>
                          )
                        )}

                        {followUpSpec && !isThisStreaming && isLastMessage && !msg.error && (
                          <FollowUpSelectorCard
                            spec={followUpSpec}
                            disabled={isWorking}
                            onSubmit={(summaryText) => {
                              pinnedBottomRef.current = true;
                              onSendMessage(summaryText, {
                                effort,
                                activeSources,
                              });
                            }}
                          />
                        )}

                        {msg.error && (
                          <div
                            role="alert"
                            className="mt-2 rounded-[16px] border border-rose-500/35 bg-rose-500/10 p-4 text-[13.5px] text-[var(--ember-text)]"
                          >
                            <div className="flex items-start gap-3">
                              <AlertTriangle className="mt-0.5 h-[18px] w-[18px] shrink-0 text-rose-500" />
                              <div className="min-w-0 flex-1">
                                <p className="font-semibold text-rose-500">
                                  {msg.error.code === 'MISSING_KEY'
                                    ? 'API Key Missing'
                                    : msg.error.code === 'INVALID_KEY'
                                      ? 'Invalid API Key'
                                      : msg.error.code === 'QUOTA_EXHAUSTED' ||
                                        msg.error.code === 'BILLING_REQUIRED'
                                        ? 'Quota Finished'
                                        : msg.error.code === 'RATE_LIMIT'
                                          ? 'Rate Limit Reached'
                                          : msg.error.code === 'NO_INTERNET'
                                            ? 'Connection Lost'
                                            : msg.error.code === 'UNSUPPORTED_FEATURE'
                                              ? 'Unsupported Model Feature'
                                              : 'Request Error'}
                                </p>
                                <p className="mt-1 text-[13px] leading-relaxed text-[var(--ember-text-muted)]">
                                  {msg.error.message}
                                </p>
                                <div className="mt-3 flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    onClick={() => onRegenerate(msg.id)}
                                    className="ember-on-accent inline-flex min-h-[44px] lg:min-h-[32px] items-center gap-1.5 rounded-full bg-[var(--ember-orange)] px-4 py-1.5 text-xs font-medium text-white active:scale-95 transition-transform hover:brightness-110"
                                  >
                                    <RefreshCw className="h-3.5 w-3.5" />
                                    Retry
                                  </button>
                                  {(msg.error.code === 'MISSING_KEY' ||
                                    msg.error.code === 'INVALID_KEY' ||
                                    msg.error.code === 'QUOTA_EXHAUSTED' ||
                                    msg.error.code === 'BILLING_REQUIRED' ||
                                    msg.error.code === 'MODEL_NOT_FOUND') && (
                                      <button
                                        type="button"
                                        onClick={onOpenApiKeys}
                                        className="inline-flex min-h-[44px] lg:min-h-[32px] items-center gap-1.5 rounded-full border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] px-4 py-1.5 text-xs font-medium text-[var(--ember-text)] active:scale-95 transition-transform hover:brightness-95"
                                      >
                                        Open API Keys
                                      </button>
                                    )}
                                  {(msg.error.code === 'QUOTA_EXHAUSTED' ||
                                    msg.error.code === 'BILLING_REQUIRED') && (
                                      <a
                                        href="https://console.groq.com/keys"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex min-h-[44px] lg:min-h-[32px] items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-4 py-1.5 text-xs font-medium text-emerald-600 transition-colors hover:bg-emerald-500/25"
                                      >
                                        Get Free Groq Key (No Card)
                                      </a>
                                    )}
                                </div>
                              </div>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {!isThisStreaming && (
                    <div className="mt-2 flex flex-wrap items-center gap-1 px-1">
                      {msg.content && (
                        <>
                          <button
                            type="button"
                            aria-label="Copy response"
                            onClick={() => handleCopyMessage(msg.id, cleanMarkdown || msg.content)}
                            className="inline-flex min-h-[44px] min-w-[44px] lg:min-h-[32px] lg:min-w-[32px] items-center justify-center gap-1 rounded-full px-3 lg:px-2.5 py-1 text-[12px] text-[#F7EFEA]/55 hover:bg-white/[0.08] hover:text-[#F7EFEA]"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-[#F07A00]" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">Copy</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            aria-label={speakingId === msg.id ? 'Stop reading aloud' : 'Read aloud'}
                            onClick={() => handleReadAloud(msg)}
                            className={`inline-flex min-h-[44px] min-w-[44px] lg:min-h-[32px] lg:min-w-[32px] items-center justify-center gap-1 rounded-full px-2 py-1 text-[12px] transition-colors ${speakingId === msg.id
                              ? 'bg-[#F07A00]/20 text-[#F07A00]'
                              : 'text-[#F7EFEA]/55 hover:bg-white/[0.08] hover:text-[#F7EFEA]'
                              }`}
                          >
                            {speakingId === msg.id ? (
                              <VolumeX className="h-3.5 w-3.5" />
                            ) : (
                              <Volume2 className="h-3.5 w-3.5" />
                            )}
                          </button>

                          <button
                            type="button"
                            aria-label="Like response"
                            aria-pressed={msg.feedback === 'like'}
                            onClick={() =>
                              onSetFeedback(msg.id, msg.feedback === 'like' ? null : 'like')
                            }
                            className={`flex min-h-[44px] min-w-[44px] lg:min-h-[32px] lg:min-w-[32px] items-center justify-center rounded-full transition-colors ${msg.feedback === 'like'
                              ? 'bg-[#F07A00]/20 text-[#F07A00]'
                              : 'text-[#F7EFEA]/50 hover:bg-white/[0.08] hover:text-[#F7EFEA]'
                              }`}
                          >
                            <ThumbsUp className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            aria-label="Dislike response"
                            aria-pressed={msg.feedback === 'dislike'}
                            onClick={() =>
                              onSetFeedback(msg.id, msg.feedback === 'dislike' ? null : 'dislike')
                            }
                            className={`flex min-h-[44px] min-w-[44px] lg:min-h-[32px] lg:min-w-[32px] items-center justify-center rounded-full transition-colors ${msg.feedback === 'dislike'
                              ? 'bg-[#FF6B4A]/20 text-[#FF8559]'
                              : 'text-[#F7EFEA]/50 hover:bg-white/[0.08] hover:text-[#F7EFEA]'
                              }`}
                          >
                            <ThumbsDown className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}

                      {!isWorking && (
                        <button
                          type="button"
                          aria-label="Regenerate response"
                          onClick={() => onRegenerate(msg.id)}
                          className="inline-flex min-h-[44px] min-w-[44px] lg:min-h-[32px] lg:min-w-[32px] items-center justify-center gap-1 rounded-full px-3 lg:px-2.5 py-1 text-[12px] text-[#F7EFEA]/55 hover:bg-white/[0.08] hover:text-[#F7EFEA]"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Regenerate</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Scroll to Bottom Floating Button */}
      <div className="relative mx-auto w-full max-w-[808px] px-4 min-[375px]:px-6">
        <AnimatePresence>
          {showScrollBottom && (
            <motion.button
              type="button"
              aria-label="Scroll to bottom"
              initial={{ opacity: 0, y: 10, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.92 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => scrollToBottom(true)}
              className="ember-glass ember-shadow-soft absolute -top-14 right-4 min-[375px]:right-6 z-20 flex h-11 w-11 items-center justify-center rounded-full text-[#F7EFEA] transition-colors hover:bg-white/[0.12]"
            >
              <ArrowDown className="h-[18px] w-[18px]" strokeWidth={1.9} />
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom PromptBar Composer aligned with reading column */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.52, delay: 0.14, ease: EASE_EMBER }}
        className="relative z-30 mx-auto w-full max-w-[968px] shrink-0 px-3 min-[375px]:px-4 sm:px-6 pt-2"
      >
        <PromptBar
          variant="chat"
          compact={composerCompact}
          onRequestExpand={() => setComposerCompact(false)}
          placeholder={siteConfig.chatPlaceholder || `Message ${siteConfig.appName}…`}
          sparkColor={siteConfig.accentColor || '#2563EB'}
          models={models}
          selectedModel={selectedModel}
          selectedModelId={selectedModelId}
          hasVerifiedKey={hasVerifiedKey}
          onSelectModel={onSelectModel}
          modelsLoading={modelsLoading}
          modelsError={modelsError}
          modelsErrorCode={modelsErrorCode}
          onRetryModels={onRetryModels}
          onOpenApiKeys={onOpenApiKeys}
          effort={effort}
          onSelectEffort={onSelectEffort}
          activeSources={activeSources}
          onToggleSource={onToggleSource}
          busy={isWorking}
          voiceAllowed={voiceAllowed}
          voiceDisabledReason={voiceDisabledReason}
          inputLanguage={settings.inputLanguage}
          allowFileUploads={siteConfig.allowFileUploads}
          sttProvider={sttProvider}
          sttApiKey={sttApiKey}
          onSend={(text, meta) => {
            pinnedBottomRef.current = true;
            onSendMessage(text, meta);
          }}
          onStop={onStopGenerating}
          onDictate={onOpenVoice}
          autoFocus
          width={920}
          radius={22}
          maxRows={5}
          morphDuration={240}
          squash={0.12}
          tilt={8}
          pressScale={0.96}
          sparkBoost={1}
        />
      </motion.div>
    </motion.section>
  );
};
