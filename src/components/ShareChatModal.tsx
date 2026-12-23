import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  Link2,
  Loader2,
  MessageSquare,
  RefreshCw,
  Share2,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { ConversationThread } from '../types/ember';
import { SwitchToggle } from './SwitchToggle';
import { buildPublicShareUrl, copyTextSafely } from '../lib/shareApi';

interface ShareChatModalProps {
  open: boolean;
  thread: ConversationThread | null;
  modelLabel: string;
  authorDisplayName: string;
  onCreateOrUpdate: (includeAuthor: boolean) => Promise<void>;
  onDeleteShare: () => Promise<void>;
  onOpenShareUrl: (shareId: string) => void;
  onClose: () => void;
}

const EASE_EMBER: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const ShareChatModal: React.FC<ShareChatModalProps> = ({
  open,
  thread,
  modelLabel,
  authorDisplayName,
  onCreateOrUpdate,
  onDeleteShare,
  onOpenShareUrl,
  onClose,
}) => {
  const [includeAuthor, setIncludeAuthor] = useState(false);
  const [busyAction, setBusyAction] = useState<'create' | 'update' | 'delete' | null>(null);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setCopied(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const shareId = thread?.shareId || '';
  const shareUrl = shareId ? buildPublicShareUrl(shareId) : '';
  const hasNewMessages =
    Boolean(shareId) &&
    typeof thread?.sharedMessageCount === 'number' &&
    (thread?.messages.length ?? 0) !== thread.sharedMessageCount;

  const shareableMessages = (thread?.messages ?? []).filter(
    (m) => m.content.trim().length > 0 || (m.attachments?.length ?? 0) > 0,
  );
  const previewItems = shareableMessages.slice(0, 3);

  const handleCopy = async () => {
    if (!shareUrl) return;
    const ok = await copyTextSafely(shareUrl);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleCreateOrUpdate = async (mode: 'create' | 'update') => {
    setErrorMsg(null);
    setBusyAction(mode);
    try {
      await onCreateOrUpdate(includeAuthor);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create share link.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRemoveLink = async () => {
    setErrorMsg(null);
    setBusyAction('delete');
    try {
      await onDeleteShare();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to remove share link.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSystemShare = async () => {
    if (!shareUrl || !thread) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${thread.title} — Loga ML Ai`,
          text: `Check out this Loga ML Ai conversation: ${thread.title}`,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to copy if user dismissed native share sheet
      }
    }
    await handleCopy();
  };

  const whatsappHref = shareUrl
    ? `https://wa.me/?text=${encodeURIComponent(
        `${thread?.title || 'Shared chat'} — Loga ML Ai\n${shareUrl}`,
      )}`
    : '#';

  return (
    <AnimatePresence>
      {open && thread && (
        <motion.div
          key="share-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="share-modal-title"
            initial={{ opacity: 0, y: 28, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.97 }}
            transition={{ duration: 0.28, ease: EASE_EMBER }}
            onClick={(e) => e.stopPropagation()}
            className="ember-modal-surface ember-shadow-deep relative flex w-full max-w-[520px] flex-col overflow-hidden rounded-t-[28px] sm:rounded-[28px] border border-[var(--ember-glass-border)] p-5 sm:p-6 pb-[calc(var(--safe-bottom)+20px)] sm:pb-6"
          >
            {/* Specular Top Rim Light */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-[var(--ember-orange)]/55 to-transparent"
            />

            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F07A00]/16 text-[#F07A00] ring-1 ring-[#F07A00]/35">
                    <Share2 className="h-4 w-4" />
                  </span>
                  <h2
                    id="share-modal-title"
                    className="text-[18px] font-semibold tracking-[-0.02em] text-[#F7EFEA]"
                  >
                    {shareId ? 'Share public link' : 'Share link to chat'}
                  </h2>
                </div>
                <p className="mt-2 text-[13px] leading-relaxed text-[#F7EFEA]/65">
                  Anyone with this link can view this snapshot and continue the chat. Your API keys,
                  memories, and private profile details are never shared.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close share modal"
                onClick={onClose}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-[#F7EFEA]/75 transition-colors hover:bg-white/[0.12] hover:text-[#F7EFEA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Chat Preview Card */}
            <div className="mt-4 rounded-[20px] border border-white/[0.09] bg-black/45 p-3.5 sm:p-4">
              <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] pb-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <MessageSquare className="h-4 w-4 shrink-0 text-[#F07A00]" />
                  <p className="truncate text-[13.5px] font-semibold text-[#F7EFEA]">
                    {thread.title}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-[#F7EFEA]/65">
                  {shareableMessages.length} msg{shareableMessages.length === 1 ? '' : 's'}
                </span>
              </div>

              <div className="mt-2.5 max-h-[156px] space-y-2 overflow-y-auto pr-1 no-scrollbar">
                {previewItems.map((m) => (
                  <div
                    key={m.id}
                    className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-3 py-1.5 text-[12px] leading-relaxed ${
                        m.role === 'user'
                          ? 'bg-gradient-to-r from-[#E25E07] to-[#BF3000] text-[#F7EFEA]'
                          : 'border border-white/[0.07] bg-white/[0.05] text-[#F7EFEA]/85'
                      }`}
                    >
                      <p className="line-clamp-2 break-words">
                        {m.content
                          .replace(/```[\s\S]*?```/g, '[code]')
                          .replace(/[#*_`>~]/g, '')
                          .trim() || `${m.attachments?.length || 1} attachment(s)`}
                      </p>
                    </div>
                  </div>
                ))}
                {shareableMessages.length > 3 && (
                  <p className="pt-0.5 text-center text-[11px] text-[#F7EFEA]/45">
                    + {shareableMessages.length - 3} more message
                    {shareableMessages.length - 3 === 1 ? '' : 's'}
                  </p>
                )}
              </div>

              <div className="mt-2.5 flex items-center justify-between border-t border-white/[0.06] pt-2 text-[11px] text-[#F7EFEA]/50">
                <span className="inline-flex items-center gap-1">
                  <Globe className="h-3 w-3 text-[#F07A00]/80" />
                  Read-only snapshot
                </span>
                <span className="truncate max-w-[55%]">{modelLabel}</span>
              </div>
            </div>

            {/* Author Name Privacy Toggle */}
            {authorDisplayName && (
              <div className="mt-3.5 flex items-center justify-between gap-3 rounded-[18px] border border-white/[0.07] bg-white/[0.03] px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <UserCheck className="h-4 w-4 shrink-0 text-[#F07A00]" />
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-[#F7EFEA]">
                      Show your name on shared page
                    </p>
                    <p className="truncate text-[11.5px] text-[#F7EFEA]/50">
                      {includeAuthor
                        ? `Displayed as "${authorDisplayName}"`
                        : 'Shared anonymously (recommended)'}
                    </p>
                  </div>
                </div>
                <SwitchToggle
                  checked={includeAuthor}
                  onChange={setIncludeAuthor}
                  ariaLabel="Show your name on shared page"
                />
              </div>
            )}

            {/* Error Banner */}
            {errorMsg && (
              <p
                role="alert"
                className="mt-3 rounded-xl border border-[#FF7B54]/35 bg-[#D93A00]/20 px-3 py-2 text-[12.5px] text-[#FFB89F]"
              >
                {errorMsg}
              </p>
            )}

            {/* Update Notice if Thread Grew After Last Share */}
            {hasNewMessages && (
              <div className="mt-3 flex items-center justify-between gap-2 rounded-[16px] border border-[#F07A00]/35 bg-[#F07A00]/10 px-3.5 py-2.5">
                <span className="text-[12px] text-[#FFD3A6]">
                  New messages were added since you last shared.
                </span>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleCreateOrUpdate('update')}
                  className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full bg-[#F07A00] px-3 text-[12px] font-semibold text-[#050000] transition-transform active:scale-95 hover:bg-[#FF9436] disabled:opacity-60"
                >
                  {busyAction === 'update' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  <span>Update link</span>
                </button>
              </div>
            )}

            {/* Generated URL Box or Create Link CTA */}
            {shareId ? (
              <div className="mt-4 space-y-3">
                <div className="flex items-center gap-2 rounded-[18px] border border-white/[0.12] bg-black/55 p-1.5 pl-3.5">
                  <Link2 className="h-4 w-4 shrink-0 text-[#F07A00]" />
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    aria-label="Shareable chat link"
                    onFocus={(e) => e.currentTarget.select()}
                    className="min-w-0 flex-1 bg-transparent text-[13px] text-[#F7EFEA]/90 focus:outline-none"
                  />
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => void handleCopy()}
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-[14px] px-4 text-[13px] font-semibold text-[#050000] transition-brightness hover:brightness-110"
                    style={{
                      background: copied
                        ? 'linear-gradient(135deg, #34D399 0%, #10B981 100%)'
                        : 'linear-gradient(135deg, #F07A00 0%, #FF9436 100%)',
                    }}
                  >
                    {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    <span>{copied ? 'Copied!' : 'Copy link'}</span>
                  </motion.button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleSystemShare()}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.06] px-3.5 text-[12.5px] font-medium text-[#F7EFEA]/90 transition-colors hover:bg-white/[0.12]"
                    >
                      <Share2 className="h-3.5 w-3.5 text-[#F07A00]" />
                      <span>Share…</span>
                    </button>
                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.06] px-3.5 text-[12.5px] font-medium text-[#F7EFEA]/90 transition-colors hover:bg-white/[0.12]"
                    >
                      <span>WhatsApp</span>
                      <ExternalLink className="h-3 w-3 opacity-65" />
                    </a>
                    <button
                      type="button"
                      onClick={() => onOpenShareUrl(shareId)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.06] px-3.5 text-[12.5px] font-medium text-[#F7EFEA]/90 transition-colors hover:bg-white/[0.12]"
                    >
                      <ExternalLink className="h-3.5 w-3.5 text-[#F07A00]" />
                      <span>Preview</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleRemoveLink()}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium text-[#FF9B82] transition-colors hover:bg-[#D93A00]/20 disabled:opacity-50"
                  >
                    {busyAction === 'delete' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                    <span>Remove link</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] rounded-full border border-white/[0.1] bg-white/[0.05] px-4 text-[13.5px] font-medium text-[#F7EFEA]/80 transition-colors hover:bg-white/[0.1]"
                >
                  Cancel
                </button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  disabled={busyAction !== null || shareableMessages.length === 0}
                  onClick={() => void handleCreateOrUpdate('create')}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-6 text-[14px] font-semibold text-[#050000] shadow-[0_10px_28px_rgba(240,122,0,0.32)] transition-brightness hover:brightness-110 disabled:opacity-55"
                  style={{
                    background: 'linear-gradient(135deg, #F07A00 0%, #FF9436 100%)',
                  }}
                >
                  {busyAction === 'create' ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Creating link…</span>
                    </>
                  ) : (
                    <>
                      <Link2 className="h-4 w-4" />
                      <span>Create link</span>
                    </>
                  )}
                </motion.button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
