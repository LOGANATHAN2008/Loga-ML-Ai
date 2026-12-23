import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  FileText,
  Image as ImageIcon,
  Lock,
  Paperclip,
  FileCode2,
} from 'lucide-react';
import { ModelCapabilities } from '../types/ember';

interface AttachControlProps {
  capabilities?: ModelCapabilities;
  hasVerifiedKey: boolean;
  onSelectFiles: (files: FileList) => void;
  buttonClassName?: string;
}

export const AttachControl: React.FC<AttachControlProps> = ({
  capabilities,
  hasVerifiedKey,
  onSelectFiles,
  buttonClassName = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-[#F7EFEA]/80 ring-1 ring-white/[0.08] transition-colors hover:bg-white/[0.12] hover:text-[#F7EFEA]',
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [acceptFilter, setAcceptFilter] = useState('text/*');
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const imagesAllowed = hasVerifiedKey ? Boolean(capabilities?.images) : false;
  const pdfAllowed = hasVerifiedKey ? Boolean(capabilities?.pdf) : false;

  const imageDisabledReason = !hasVerifiedKey
    ? 'Verify an API key first to attach images.'
    : capabilities?.reasons.images || 'Selected model does not support images.';

  const pdfDisabledReason = !hasVerifiedKey
    ? 'Verify an API key first to attach PDFs.'
    : capabilities?.reasons.pdf || 'Selected model does not support PDF documents.';

  const openPickerFor = (accept: string) => {
    setAcceptFilter(accept);
    setMenuOpen(false);
    window.setTimeout(() => {
      fileInputRef.current?.click();
    }, 10);
  };

  return (
    <div className="relative">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={acceptFilter}
        onChange={(e) => {
          if (e.target.files?.length) {
            onSelectFiles(e.target.files);
          }
          e.target.value = '';
        }}
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
      />

      <motion.button
        type="button"
        aria-label="Attach files"
        aria-expanded={menuOpen}
        whileTap={{ scale: 0.95 }}
        onClick={() => setMenuOpen((v) => !v)}
        className={buttonClassName}
      >
        <Paperclip className="h-[18px] w-[18px]" strokeWidth={1.85} />
      </motion.button>

      <AnimatePresence>
        {menuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 z-40 bg-black/40 sm:bg-transparent backdrop-blur-[2px] sm:backdrop-blur-none"
              onClick={() => setMenuOpen(false)}
            />
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 390, damping: 32 }}
              className="ember-shadow-deep fixed inset-x-4 bottom-[calc(var(--safe-bottom)+92px)] z-50 mx-auto max-w-[340px] rounded-[22px] border border-white/[0.14] bg-[#140201]/[0.98] p-2.5 backdrop-blur-2xl sm:absolute sm:inset-x-auto sm:bottom-[calc(100%+10px)] sm:left-0 sm:mx-0 sm:w-[276px] sm:p-2"
            >
              <div className="px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-[#F7EFEA]/45">
                Attach to prompt
              </div>

              <div className="space-y-1">
                <button
                  type="button"
                  disabled={!imagesAllowed}
                  onClick={() => openPickerFor('image/*')}
                  className={`flex w-full items-start gap-2.5 rounded-[14px] px-2.5 py-2 text-left transition-colors ${
                    imagesAllowed
                      ? 'hover:bg-white/[0.08] text-[#F7EFEA]'
                      : 'cursor-not-allowed bg-white/[0.02] text-[#F7EFEA]/40'
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      imagesAllowed
                        ? 'bg-[#F07A00]/20 text-[#F07A00]'
                        : 'bg-white/[0.05] text-[#F7EFEA]/35'
                    }`}
                  >
                    {imagesAllowed ? (
                      <ImageIcon className="h-3.5 w-3.5" />
                    ) : (
                      <Lock className="h-3.5 w-3.5" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-medium">Upload Image</div>
                    <div className="text-[11px] leading-snug text-[#F7EFEA]/55">
                      {imagesAllowed ? 'PNG, JPG, WebP (up to 10 MB)' : imageDisabledReason}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={!pdfAllowed}
                  onClick={() => openPickerFor('application/pdf,.pdf')}
                  className={`flex w-full items-start gap-2.5 rounded-[14px] px-2.5 py-2 text-left transition-colors ${
                    pdfAllowed
                      ? 'hover:bg-white/[0.08] text-[#F7EFEA]'
                      : 'cursor-not-allowed bg-white/[0.02] text-[#F7EFEA]/40'
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      pdfAllowed
                        ? 'bg-[#F07A00]/20 text-[#F07A00]'
                        : 'bg-white/[0.05] text-[#F7EFEA]/35'
                    }`}
                  >
                    {pdfAllowed ? (
                      <FileText className="h-3.5 w-3.5" />
                    ) : (
                      <Lock className="h-3.5 w-3.5" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-medium">Upload PDF</div>
                    <div className="text-[11px] leading-snug text-[#F7EFEA]/55">
                      {pdfAllowed ? 'Native PDF analysis (up to 10 MB)' : pdfDisabledReason}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    openPickerFor('text/*,.md,.json,.ts,.tsx,.js,.py,.csv,.sql,.yaml,.yml')
                  }
                  className="flex w-full items-start gap-2.5 rounded-[14px] px-2.5 py-2 text-left text-[#F7EFEA] transition-colors hover:bg-white/[0.08]"
                >
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F07A00]/20 text-[#F07A00]">
                    <FileCode2 className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-medium">Upload Text / Code</div>
                    <div className="text-[11px] leading-snug text-[#F7EFEA]/55">
                      Markdown, code, CSV, TXT files
                    </div>
                  </div>
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};
