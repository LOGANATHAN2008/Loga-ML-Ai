import React from 'react';
import { BarChart3, RotateCcw } from 'lucide-react';
import { ModelUsageEntry, PROVIDER_MAP } from '../../types/ember';

interface UsageSectionProps {
  usage: ModelUsageEntry[];
  onResetUsage: () => Promise<void> | void;
  onShowSaved: (msg?: string) => void;
}

export const UsageSection: React.FC<UsageSectionProps> = ({
  usage,
  onResetUsage,
  onShowSaved,
}) => {
  const totalMessages = usage.reduce((sum, u) => sum + u.messages, 0);
  const totalInputTokens = usage.reduce((sum, u) => sum + u.inputTokens, 0);
  const totalOutputTokens = usage.reduce((sum, u) => sum + u.outputTokens, 0);

  return (
    <div className="space-y-4">
      {/* Real Totals */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-[18px] border border-white/[0.08] bg-white/[0.03] p-3.5">
          <p className="text-[11px] uppercase tracking-[0.06em] text-[#F7EFEA]/50">Messages</p>
          <p className="mt-1 text-[20px] font-semibold text-[#F7EFEA] tabular-nums">
            {totalMessages.toLocaleString()}
          </p>
        </div>
        <div className="rounded-[18px] border border-white/[0.08] bg-white/[0.03] p-3.5">
          <p className="text-[11px] uppercase tracking-[0.06em] text-[#F7EFEA]/50">Input tokens</p>
          <p className="mt-1 text-[20px] font-semibold text-[#F7EFEA] tabular-nums">
            {totalInputTokens.toLocaleString()}
          </p>
        </div>
        <div className="rounded-[18px] border border-white/[0.08] bg-white/[0.03] p-3.5">
          <p className="text-[11px] uppercase tracking-[0.06em] text-[#F7EFEA]/50">Output tokens</p>
          <p className="mt-1 text-[20px] font-semibold text-[#F07A00] tabular-nums">
            {totalOutputTokens.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Per-model breakdown */}
      <div className="rounded-[20px] border border-white/[0.08] bg-white/[0.03] p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#F07A00]" />
            <span className="text-[13.5px] font-medium text-[#F7EFEA]">
              Usage per model (real tracked totals)
            </span>
          </div>
          {usage.length > 0 && (
            <button
              type="button"
              onClick={() => {
                void onResetUsage();
                onShowSaved('Usage stats cleared');
              }}
              className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] text-[#F7EFEA]/75 hover:bg-white/[0.12]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset</span>
            </button>
          )}
        </div>

        {usage.length === 0 ? (
          <p className="mt-3 rounded-[14px] border border-dashed border-white/[0.1] px-4 py-6 text-center text-[12.5px] text-[#F7EFEA]/50">
            No model replies recorded yet. Every completed turn logs real input/output tokens per model here.
          </p>
        ) : (
          <div className="mt-3 space-y-2">
            {usage.map((entry) => {
              const total = entry.inputTokens + entry.outputTokens;
              const providerName = PROVIDER_MAP[entry.provider]?.name || entry.provider;
              return (
                <div
                  key={entry.modelId}
                  className="rounded-[16px] border border-white/[0.08] bg-black/35 p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="truncate text-[13px] font-medium text-[#F7EFEA]">
                        {entry.displayName}
                      </span>
                      <span className="rounded-full bg-white/[0.08] px-2 py-0.5 text-[10px] font-medium text-[#F7EFEA]/70">
                        {providerName}
                      </span>
                    </div>
                    <span className="text-[12px] font-medium text-[#F07A00] tabular-nums">
                      {entry.messages} msg{entry.messages === 1 ? '' : 's'}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-[#F7EFEA]/55 tabular-nums">
                    <span>In: {entry.inputTokens.toLocaleString()}</span>
                    <span>Out: {entry.outputTokens.toLocaleString()}</span>
                    <span>Total: {total.toLocaleString()} tokens</span>
                    <span>Last used {new Date(entry.lastUsedAt).toLocaleDateString()}</span>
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
