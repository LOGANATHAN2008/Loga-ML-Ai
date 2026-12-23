import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  Cloud,
  Download,
  Loader2,
  Mic,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { AppUpdateConfig } from '../types/ember';
import { startInAppUpdateDownload, type UpdateDownloadProgress } from '../lib/appUpdater';
import { isNativeApp } from '../lib/apiConfig';

interface UpdateModalProps {
  open: boolean;
  update: AppUpdateConfig | null;
  currentVersion: string;
  onRemindLater: () => void;
}

const EASE_MODAL: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const UpdateModal: React.FC<UpdateModalProps> = ({
  open,
  update,
  currentVersion,
  onRemindLater,
}) => {
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<number>(0);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [doneInstalling, setDoneInstalling] = useState(false);

  const handleDownload = async () => {
    if (!update || downloading) return;
    setErrorMsg(null);
    setStatusNote(null);
    setDoneInstalling(false);
    setDownloading(true);
    setProgress(0);

    const res = await startInAppUpdateDownload(update, (evt: UpdateDownloadProgress) => {
      if (evt.status === 'downloading') {
        if (typeof evt.progress === 'number' && evt.progress >= 0) {
          setProgress(evt.progress);
        }
        setStatusNote('Downloading update…');
      } else if (evt.status === 'installing') {
        setProgress(100);
        setDoneInstalling(true);
        setStatusNote(
          isNativeApp()
            ? 'Opening Android installer…'
            : 'Download opened in browser.',
        );
      } else if (evt.status === 'permission_required') {
        setStatusNote(
          evt.message ||
            'Allow "Install unknown apps" for Loga ML Ai, then tap Download Now again.',
        );
      } else if (evt.status === 'error') {
        setErrorMsg(evt.message || 'Could not download update.');
      }
    });

    if (res.status === 'error') {
      setErrorMsg(res.message || 'Download failed.');
    }
    setDownloading(false);
  };

  return (
    <AnimatePresence>
      {open && update && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Software Update"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/75 p-2 sm:p-5"
          onClick={() => {
            if (!update.mandatory && !downloading) onRemindLater();
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ duration: 0.28, ease: EASE_MODAL }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92dvh] w-full max-w-[400px] flex-col overflow-hidden rounded-[32px] border border-white/[0.12] bg-[#0B0D14] text-white shadow-[0_28px_80px_rgba(0,0,0,0.88)]"
          >
            {/* Header */}
            <div className="px-6 pt-6 pb-4 text-center">
              <h2 className="text-[24px] font-bold tracking-[-0.025em] text-white">
                Software Update
              </h2>
              <p className="mt-1.5 text-[15px] leading-snug text-white/75">
                Loga ML Ai <span className="font-semibold text-white">{update.versionName}</span> is
                available to download.
              </p>
              <p className="mt-0.5 text-[11.5px] text-white/40">
                Installed version: v{currentVersion}
              </p>
            </div>

            <div className="mx-6 h-px bg-white/[0.1]" />

            {/* Scrollable Body */}
            <div className="no-scrollbar flex-1 overflow-y-auto px-5 pt-4 pb-3 space-y-4">
              <p className="text-[14px] font-semibold text-white/70 px-1">What&apos;s new</p>

              {/* 3-Phone Showcase Banner (inspired by user reference) */}
              <div className="relative overflow-hidden rounded-[20px] border border-sky-400/25 bg-[radial-gradient(ellipse_at_50%_20%,rgba(14,165,233,0.45)_0%,rgba(30,58,138,0.55)_42%,#050914_100%)] px-3 pt-4 pb-3">
                <div className="flex items-center justify-end gap-1.5 pb-2 pr-1">
                  <img
                    src="/loga-ml-mark-clear.png"
                    alt=""
                    className="h-4 w-4 object-contain"
                  />
                  <span className="text-[10.5px] font-semibold tracking-[0.02em] text-white/90">
                    Loga ML Ai
                  </span>
                </div>

                <div className="grid grid-cols-3 items-end gap-2">
                  {/* Left Mini Phone: Cloud Sync */}
                  <div className="rounded-[14px] border border-white/15 bg-[#081226]/92 p-2 pb-3 shadow-lg">
                    <div className="mb-1.5 flex items-center gap-1 text-sky-300">
                      <Cloud className="h-3 w-3" />
                      <span className="text-[8.5px] font-semibold">Sync</span>
                    </div>
                    <div className="space-y-1">
                      <span className="block h-1.5 w-full rounded-full bg-white/30" />
                      <span className="block h-1.5 w-4/5 rounded-full bg-white/18" />
                      <span className="block h-1.5 w-3/5 rounded-full bg-sky-400/50" />
                    </div>
                  </div>

                  {/* Center Hero Mini Phone: AI Core */}
                  <div className="scale-[1.06] rounded-[16px] border border-sky-300/40 bg-gradient-to-b from-[#0E2452] to-[#060E21] p-2.5 pb-3.5 text-center shadow-[0_10px_28px_rgba(14,165,233,0.35)]">
                    <img
                      src="/loga-ml-mark-clear.png"
                      alt=""
                      className="mx-auto h-9 w-9 object-contain"
                    />
                    <span className="mt-1.5 block text-[10px] font-bold text-white">
                      v{update.versionName}
                    </span>
                    <span className="mt-0.5 inline-flex items-center gap-0.5 rounded-full bg-sky-400/20 px-1.5 py-0.5 text-[8px] font-semibold text-sky-200">
                      <Sparkles className="h-2 w-2" /> Ready
                    </span>
                  </div>

                  {/* Right Mini Phone: Voice */}
                  <div className="rounded-[14px] border border-white/15 bg-[#081226]/92 p-2 pb-3 shadow-lg">
                    <div className="mb-1.5 flex items-center gap-1 text-blue-300">
                      <Mic className="h-3 w-3" />
                      <span className="text-[8.5px] font-semibold">Voice</span>
                    </div>
                    <div className="flex items-end justify-center gap-0.5 h-5 pt-1">
                      <span className="h-2 w-1 rounded-full bg-sky-400/60" />
                      <span className="h-4 w-1 rounded-full bg-sky-300" />
                      <span className="h-3 w-1 rounded-full bg-blue-400" />
                      <span className="h-5 w-1 rounded-full bg-sky-200" />
                      <span className="h-2.5 w-1 rounded-full bg-sky-400/70" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Release Headline & Notes */}
              <div className="px-1 space-y-2">
                <h3 className="text-[22px] font-bold tracking-[-0.02em] text-white">
                  {update.title || 'New Update'}
                </h3>
                <p className="text-[14px] leading-relaxed text-white/75">{update.notes}</p>

                {update.highlights && update.highlights.length > 0 && (
                  <ul className="mt-2 space-y-1.5 pt-1">
                    {update.highlights.map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-2 text-[13px] text-white/80"
                      >
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {statusNote && (
                <div className="rounded-2xl border border-sky-400/30 bg-sky-500/12 px-3.5 py-2.5 text-[12.5px] text-sky-100">
                  <div className="flex items-center justify-between gap-2">
                    <span>{statusNote}</span>
                    {downloading && progress > 0 && (
                      <span className="font-mono font-bold text-sky-300">{progress}%</span>
                    )}
                  </div>
                  {downloading && (
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#38BDF8] transition-all duration-150"
                        style={{ width: `${Math.max(4, progress)}%` }}
                      />
                    </div>
                  )}
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-2xl border border-rose-400/40 bg-rose-950/75 px-3.5 py-2.5 text-[12.5px] text-rose-200"
                >
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </div>

            {/* Bottom Action Stack */}
            <div className="border-t border-white/[0.1] bg-[#0B0D14]">
              <button
                type="button"
                disabled={downloading}
                onClick={() => void handleDownload()}
                className="flex h-[54px] w-full items-center justify-center gap-2 text-[16.5px] font-semibold text-white transition-colors hover:bg-white/[0.06] active:bg-white/[0.1] disabled:opacity-60"
              >
                {downloading ? (
                  <>
                    <Loader2 className="h-4.5 w-4.5 animate-spin text-sky-400" />
                    <span>Downloading{progress > 0 ? ` ${progress}%` : '…'}</span>
                  </>
                ) : doneInstalling ? (
                  <>
                    <CheckCircle2 className="h-4.5 w-4.5 text-emerald-400" />
                    <span>Install Update</span>
                  </>
                ) : (
                  <>
                    <Download className="h-4.5 w-4.5 text-sky-400" />
                    <span>Download Now</span>
                  </>
                )}
              </button>

              {!update.mandatory && (
                <>
                  <div className="h-px bg-white/[0.1]" />
                  <button
                    type="button"
                    disabled={downloading}
                    onClick={onRemindLater}
                    className="flex h-[52px] w-full items-center justify-center text-[15.5px] font-medium text-white/80 transition-colors hover:bg-white/[0.05] active:bg-white/[0.08] disabled:opacity-45"
                  >
                    Remind Me Later
                  </button>
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
