import React from 'react';
import { AlertTriangle, Download, ShieldAlert, Trash2 } from 'lucide-react';
import {
  AppSettings,
  ConversationThread,
  MemoryItem,
  ModelUsageEntry,
} from '../../types/ember';
import { HoldButton } from '../HoldButton';

interface PrivacyDataSectionProps {
  threads: ConversationThread[];
  memories: MemoryItem[];
  usage: ModelUsageEntry[];
  settings: AppSettings;
  onDeleteAllChats: () => Promise<void> | void;
  onClearAllLocalData: () => Promise<void> | void;
  onShowSaved: (msg?: string) => void;
}

export const PrivacyDataSection: React.FC<PrivacyDataSectionProps> = ({
  threads,
  memories,
  usage,
  settings,
  onDeleteAllChats,
  onClearAllLocalData,
  onShowSaved,
}) => {
  const handleExportAllChats = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'Loga ML Ai',
      note: 'API keys and passwords are excluded by design and remain only in browser storage.',
      settings,
      memories,
      usage,
      conversations: threads,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ember-chats-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onShowSaved(`Exported ${threads.length} chat${threads.length === 1 ? '' : 's'}`);
  };

  return (
    <div className="space-y-4">
      {/* Export All Chats */}
      <div className="rounded-[20px] border border-white/[0.08] bg-white/[0.03] p-4">
        <p className="text-[13.5px] font-medium text-[#F7EFEA]">Export all chats</p>
        <p className="mt-0.5 text-[12px] text-[#F7EFEA]/50">
          Downloads all {threads.length} saved conversation{threads.length === 1 ? '' : 's'}, memories, and preferences as JSON. API keys are never included.
        </p>
        <button
          type="button"
          onClick={handleExportAllChats}
          className="mt-3 inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[#F07A00] px-4 text-[12.5px] font-medium text-[#050000] hover:brightness-110"
        >
          <Download className="h-4 w-4" />
          <span>Export all chats (.json)</span>
        </button>
      </div>

      {/* Delete All Chats */}
      <div className="rounded-[20px] border border-white/[0.08] bg-white/[0.03] p-4">
        <p className="text-[13.5px] font-medium text-[#F7EFEA]">Delete all chats</p>
        <p className="mt-0.5 mb-3 text-[12px] text-[#F7EFEA]/50">
          Deletes every conversation thread from local IndexedDB while keeping your API keys, profile, and preferences. Hold for 2 seconds to confirm.
        </p>
        <HoldButton
          doneLabel="Deleted"
          backgroundColor="#27272a"
          fillColor="#dc3745"
          textColor="#f5f5f5"
          fillTextColor="#ffffff"
          borderColor="rgba(255, 94, 58, 0.28)"
          size="md"
          radius={14}
          fillDirection="right"
          holdTime={2000}
          releaseTime={200}
          pressScale={0.97}
          wave
          waveAmplitude={6}
          glow
          resetAfter={1200}
          icon={<Trash2 className="h-4 w-4 shrink-0 text-[#FF8C73]" />}
          ariaLabel="Hold to delete all chats"
          onHold={() => {
            void onDeleteAllChats();
            onShowSaved('All chats deleted');
          }}
        >
          Hold to delete all chats
        </HoldButton>
      </div>

      {/* Clear All Local Data */}
      <div className="rounded-[20px] border border-white/[0.08] bg-white/[0.03] p-4">
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#FF8559]" />
          <div>
            <p className="text-[13.5px] font-medium text-[#F7EFEA]">Clear local data</p>
            <p className="mt-0.5 mb-3 text-[12px] text-[#F7EFEA]/50">
              Wipes everything in browser storage: chats, API keys, profile, 2FA config, memories, sessions, and usage stats. Hold for 2 seconds to confirm.
            </p>
          </div>
        </div>

        <HoldButton
          doneLabel="Cleared"
          backgroundColor="#27272a"
          fillColor="#dc3745"
          textColor="#f5f5f5"
          fillTextColor="#ffffff"
          borderColor="rgba(255, 94, 58, 0.32)"
          size="md"
          radius={14}
          fillDirection="right"
          holdTime={2000}
          releaseTime={200}
          pressScale={0.97}
          wave
          waveAmplitude={6}
          glow
          resetAfter={1200}
          icon={<AlertTriangle className="h-4 w-4 shrink-0 text-[#FF8559]" />}
          ariaLabel="Hold to clear all local data"
          onHold={() => {
            void onClearAllLocalData();
          }}
        >
          Hold to clear local data
        </HoldButton>
      </div>
    </div>
  );
};
