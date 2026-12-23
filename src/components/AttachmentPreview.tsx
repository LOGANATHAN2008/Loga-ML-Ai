import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FileText, Maximize2, X } from 'lucide-react';
import { AttachmentItem } from '../types/ember';

interface AttachmentStripProps {
  attachments: AttachmentItem[];
  onRemove?: (id: string) => void;
  align?: 'left' | 'right';
}

export const AttachmentStrip: React.FC<AttachmentStripProps> = ({
  attachments,
  onRemove,
  align = 'left',
}) => {
  const [lightboxImage, setLightboxImage] = useState<AttachmentItem | null>(null);

  if (attachments.length === 0) return null;

  return (
    <>
      <div
        className={`flex flex-wrap gap-2 ${
          align === 'right' ? 'justify-end' : 'justify-start'
        }`}
      >
        {attachments.map((att) =>
          att.kind === 'image' && att.dataUrl ? (
            <div
              key={att.id}
              className="group relative h-16 w-16 overflow-hidden rounded-[14px] border border-white/[0.14] bg-[#120201] shadow-md"
            >
              <button
                type="button"
                onClick={() => setLightboxImage(att)}
                aria-label={`Preview ${att.name}`}
                className="h-full w-full"
              >
                <img
                  src={att.dataUrl}
                  alt={att.name}
                  className="h-full w-full object-cover"
                />
                <span className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
                  <Maximize2 className="h-3.5 w-3.5 text-white" />
                </span>
              </button>
              {onRemove && (
                <button
                  type="button"
                  aria-label={`Remove ${att.name}`}
                  onClick={() => onRemove(att.id)}
                  className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-white/90 hover:bg-black"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          ) : (
            <div
              key={att.id}
              className="inline-flex items-center gap-2 rounded-[14px] border border-white/[0.12] bg-[#160302]/90 px-3 py-1.5 text-xs text-[#F7EFEA]/90 shadow-sm"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#F07A00]/20 text-[#F07A00]">
                <FileText className="h-3.5 w-3.5" />
              </span>
              <div className="flex flex-col leading-tight">
                <span className="max-w-[140px] truncate font-medium">{att.name}</span>
                <span className="text-[10px] text-[#F7EFEA]/50">
                  {att.kind.toUpperCase()} · {att.sizeLabel}
                </span>
              </div>
              {onRemove && (
                <button
                  type="button"
                  aria-label={`Remove ${att.name}`}
                  onClick={() => onRemove(att.id)}
                  className="ml-1 text-[#F7EFEA]/55 hover:text-[#F7EFEA]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ),
        )}
      </div>

      <AnimatePresence>
        {lightboxImage?.dataUrl && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxImage(null)}
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/85 p-6 backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="relative max-h-[85vh] max-w-[90vw] overflow-hidden rounded-[24px] border border-white/[0.15] bg-[#0B0101]"
            >
              <button
                type="button"
                aria-label="Close image preview"
                onClick={() => setLightboxImage(null)}
                className="absolute top-3 right-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black"
              >
                <X className="h-4 w-4" />
              </button>
              <img
                src={lightboxImage.dataUrl}
                alt={lightboxImage.name}
                className="max-h-[80vh] max-w-[85vw] object-contain"
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
