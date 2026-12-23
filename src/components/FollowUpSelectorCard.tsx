import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';

export interface FollowUpQuestion {
  id: string;
  label: string;
  options: string[];
}

export interface FollowUpSpec {
  title: string;
  questions: FollowUpQuestion[];
}

const EASE_EMBER: [number, number, number, number] = [0.22, 1, 0.36, 1];

/**
 * Splits a markdown reply into clean prose + optional structured follow-up choice card.
 * Strips incomplete trailing ```options blocks while streaming so raw JSON never flickers.
 */
export function extractFollowUpOptions(
  content: string,
  isStreaming = false,
): { cleanMarkdown: string; spec: FollowUpSpec | null } {
  if (!content) return { cleanMarkdown: '', spec: null };

  // Complete fenced ```options ... ``` block
  const fullMatch = /```options\s*\r?\n([\s\S]*?)```/i.exec(content);
  if (fullMatch) {
    const cleanMarkdown = content.replace(fullMatch[0], '').trimEnd();
    if (isStreaming) {
      return { cleanMarkdown, spec: null };
    }
    try {
      const parsed = JSON.parse(fullMatch[1].trim()) as {
        title?: unknown;
        questions?: Array<{
          id?: unknown;
          label?: unknown;
          options?: unknown;
        }>;
      };
      if (parsed && Array.isArray(parsed.questions)) {
        const questions: FollowUpQuestion[] = parsed.questions
          .map((q, idx): FollowUpQuestion | null => {
            const label = typeof q?.label === 'string' ? q.label.trim() : '';
            const opts = Array.isArray(q?.options)
              ? q.options
                  .filter((o): o is string => typeof o === 'string' && o.trim().length > 0)
                  .map((o) => o.trim())
                  .slice(0, 5)
              : [];
            if (!label || opts.length < 2) return null;
            return {
              id: typeof q.id === 'string' && q.id.trim() ? q.id.trim() : `q${idx + 1}`,
              label,
              options: opts,
            };
          })
          .filter((item): item is FollowUpQuestion => item !== null)
          .slice(0, 4);

        if (questions.length > 0) {
          const title =
            typeof parsed.title === 'string' && parsed.title.trim()
              ? parsed.title.trim()
              : 'Which option do you prefer?';
          return { cleanMarkdown, spec: { title, questions } };
        }
      }
    } catch {
      // Ignore malformed JSON gracefully
    }
    return { cleanMarkdown, spec: null };
  }

  // While streaming, hide partial trailing ```options block before closing fence arrives
  const partialIdx = content.search(/```options(?:\s|\r|\n|$)/i);
  if (partialIdx >= 0) {
    return {
      cleanMarkdown: content.slice(0, partialIdx).trimEnd(),
      spec: null,
    };
  }

  return { cleanMarkdown: content, spec: null };
}

interface FollowUpSelectorCardProps {
  spec: FollowUpSpec;
  disabled?: boolean;
  onSubmit: (formattedPrompt: string) => void;
}

export const FollowUpSelectorCard: React.FC<FollowUpSelectorCardProps> = ({
  spec,
  disabled = false,
  onSubmit,
}) => {
  const [selections, setSelections] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const q of spec.questions) {
      if (q.options[0]) init[q.id] = q.options[0];
    }
    return init;
  });
  const [submittedSummary, setSubmittedSummary] = useState<string | null>(null);

  const allSelected = useMemo(
    () => spec.questions.every((q) => Boolean(selections[q.id])),
    [selections, spec.questions],
  );

  const handleSelect = (qId: string, opt: string) => {
    if (disabled || submittedSummary) return;
    setSelections((prev) => ({ ...prev, [qId]: opt }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled || submittedSummary || !allSelected) return;

    const parts = spec.questions.map((q) => {
      const cleanLabel = q.label.replace(/^\d+\.\s*/, '').replace(/\?+$/, '').trim();
      return `${cleanLabel}: ${selections[q.id]}`;
    });
    const summaryText = parts.join(' • ');
    setSubmittedSummary(summaryText);
    onSubmit(summaryText);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.36, ease: EASE_EMBER }}
      className="mt-5 w-full"
    >
      <h3 className="mb-3 text-[16px] font-bold tracking-[-0.02em] text-[var(--ember-text)]">
        {spec.title}
      </h3>

      <form
        onSubmit={handleSubmit}
        className="ember-shadow-soft rounded-[20px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] p-4 sm:p-5"
      >
        <div className="divide-y divide-[var(--ember-glass-border)]">
          {spec.questions.map((q, qIdx) => {
            const isInlineRow =
              q.options.length <= 2 && q.options.every((opt) => opt.length <= 16);
            return (
              <fieldset
                key={q.id}
                disabled={disabled || Boolean(submittedSummary)}
                className={qIdx === 0 ? 'pb-4' : qIdx === spec.questions.length - 1 ? 'pt-4' : 'py-4'}
              >
                <legend className="mb-2.5 text-[14.5px] font-bold leading-snug text-[var(--ember-text)]">
                  {q.label}
                </legend>

                <div
                  className={
                    isInlineRow
                      ? 'flex flex-wrap items-center gap-x-6 gap-y-2.5'
                      : 'flex flex-col gap-2.5'
                  }
                >
                  {q.options.map((opt) => {
                    const checked = selections[q.id] === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        role="radio"
                        aria-checked={checked}
                        disabled={disabled || Boolean(submittedSummary)}
                        onClick={() => handleSelect(q.id, opt)}
                        className={`group flex min-h-[34px] items-center gap-3 text-left transition-opacity ${
                          disabled || submittedSummary ? 'cursor-default opacity-75' : 'cursor-pointer'
                        }`}
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-all ${
                            checked
                              ? 'border-[var(--ember-orange)] bg-[var(--ember-orange)] shadow-[0_0_12px_color-mix(in_srgb,var(--ember-orange)_35%,transparent)]'
                              : 'border-[var(--ember-text-muted)]/50 bg-transparent group-hover:border-[var(--ember-orange)]'
                          }`}
                        >
                          {checked && (
                            <span className="h-2 w-2 rounded-full bg-white" />
                          )}
                        </span>
                        <span
                          className={`text-[14.5px] leading-snug ${
                            checked ? 'font-semibold text-[var(--ember-text)]' : 'text-[var(--ember-text-muted)]'
                          }`}
                        >
                          {opt}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}
        </div>

        <div className="mt-4 pt-1">
          {submittedSummary ? (
            <div className="flex min-h-[42px] w-full items-center justify-center rounded-full border border-[var(--ember-orange)]/35 bg-[color-mix(in_srgb,var(--ember-orange)_12%,transparent)] px-4 py-2 text-[13px] font-medium text-[var(--ember-orange)]">
              Submitted: {submittedSummary}
            </div>
          ) : (
            <motion.button
              type="submit"
              disabled={disabled || !allSelected}
              whileTap={{ scale: 0.985 }}
              className="ember-on-accent flex min-h-[44px] w-full items-center justify-center rounded-full bg-[var(--ember-orange)] px-5 text-[14px] font-semibold text-white shadow-[0_8px_22px_color-mix(in_srgb,var(--ember-orange)_30%,transparent)] transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
            >
              Submit
            </motion.button>
          )}
        </div>
      </form>
    </motion.div>
  );
};
