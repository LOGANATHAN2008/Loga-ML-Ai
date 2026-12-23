import React, { useEffect, useState } from 'react';
import { Brain, Plus, Trash2 } from 'lucide-react';
import {
  AppSettings,
  LANGUAGE_OPTIONS,
  MemoryItem,
  PreferredLanguage,
  RESPONSE_STYLES,
} from '../../types/ember';
import { SwitchToggle } from '../SwitchToggle';

interface PersonalizationSectionProps {
  settings: AppSettings;
  memories: MemoryItem[];
  onUpdateSettings: (patch: Partial<AppSettings>, toast?: string) => void;
  onAddMemory: (text: string) => Promise<void> | void;
  onDeleteMemory: (id: string) => Promise<void> | void;
  onClearMemories: () => Promise<void> | void;
  onShowSaved: (msg?: string) => void;
}

export const PersonalizationSection: React.FC<PersonalizationSectionProps> = ({
  settings,
  memories,
  onUpdateSettings,
  onAddMemory,
  onDeleteMemory,
  onClearMemories,
  onShowSaved,
}) => {
  const [instructions, setInstructions] = useState(settings.customInstructions);
  const [memoryDraft, setMemoryDraft] = useState('');
  const [memoriesOpen, setMemoriesOpen] = useState(true);

  useEffect(() => {
    setInstructions(settings.customInstructions);
  }, [settings.customInstructions]);

  const handleAddMemorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = memoryDraft.trim();
    if (!clean) return;
    setMemoryDraft('');
    await onAddMemory(clean);
    onShowSaved('Memory added');
  };

  return (
    <div className="space-y-5">
      {/* Custom Instructions */}
      <div className="rounded-[20px] border border-white/[0.08] bg-white/[0.03] p-4">
        <label
          htmlFor="ember-personal-instructions"
          className="block text-[13.5px] font-medium text-[#F7EFEA]"
        >
          Custom instructions
        </label>
        <p className="mt-0.5 text-[12px] text-[#F7EFEA]/50">
          Sent in the system prompt across all chats to guide tone and formatting.
        </p>
        <textarea
          id="ember-personal-instructions"
          rows={3}
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          onBlur={() => {
            if (instructions !== settings.customInstructions) {
              onUpdateSettings({ customInstructions: instructions });
            }
          }}
          placeholder="e.g. Explain concepts clearly, include working TypeScript examples, avoid filler."
          className="mt-2.5 w-full resize-none rounded-[16px] border border-white/[0.1] bg-black/50 p-3 text-[13.5px] leading-relaxed text-[#F7EFEA] placeholder:text-[#F7EFEA]/35 focus:border-[#F07A00]/65 focus:outline-none"
        />
      </div>

      {/* Response Style */}
      <div className="rounded-[20px] border border-white/[0.08] bg-white/[0.03] p-4">
        <p className="text-[13.5px] font-medium text-[#F7EFEA]">Response style</p>
        <p className="mt-0.5 text-[12px] text-[#F7EFEA]/50">
          Changes how Loga ML Ai structures and writes answers.
        </p>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {RESPONSE_STYLES.map((st) => {
            const active = settings.responseStyle === st.id;
            return (
              <button
                key={st.id}
                type="button"
                aria-pressed={active}
                onClick={() => onUpdateSettings({ responseStyle: st.id })}
                className={`rounded-[14px] border px-3 py-2.5 text-left transition-colors ${
                  active
                    ? 'border-[#F07A00] bg-[#F07A00]/16 ring-1 ring-[#F07A00]/45'
                    : 'border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.07]'
                }`}
              >
                <div className="text-[13px] font-medium text-[#F7EFEA]">{st.label}</div>
                <div className="mt-0.5 text-[11px] text-[#F7EFEA]/55">{st.hint}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Language (including Tamil) */}
      <div className="rounded-[20px] border border-white/[0.08] bg-white/[0.03] p-4">
        <label
          htmlFor="ember-ai-language"
          className="block text-[13.5px] font-medium text-[#F7EFEA]"
        >
          Response language
        </label>
        <p className="mt-0.5 text-[12px] text-[#F7EFEA]/50">
          Instructs Loga ML Ai which language to reply in (includes Tamil / தமிழ்).
        </p>
        <select
          id="ember-ai-language"
          value={settings.language}
          onChange={(e) =>
            onUpdateSettings({ language: e.target.value as PreferredLanguage })
          }
          className="mt-2.5 min-h-[44px] w-full rounded-[14px] border border-white/[0.1] bg-[#080101]/95 px-3 text-[13.5px] text-[#F7EFEA] focus:border-[#F07A00]/65 focus:outline-none"
        >
          {LANGUAGE_OPTIONS.map((lang) => (
            <option key={lang.id} value={lang.id}>
              {lang.nativeLabel}
            </option>
          ))}
        </select>
      </div>

      {/* Memory On/Off + View & Delete */}
      <div className="space-y-3 rounded-[20px] border border-white/[0.08] bg-white/[0.03] p-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <Brain className="mt-0.5 h-4 w-4 shrink-0 text-[#F07A00]" />
            <div>
              <p className="text-[13.5px] font-medium text-[#F7EFEA]">Memory</p>
              <p className="mt-0.5 text-[12px] text-[#F7EFEA]/50">
                Save preferences &amp; facts you share and include them in replies.
              </p>
            </div>
          </div>
          <SwitchToggle
            checked={settings.memoryEnabled}
            ariaLabel="Toggle memory"
            onChange={(checked) => onUpdateSettings({ memoryEnabled: checked })}
          />
        </div>

        <div className="flex items-center justify-between border-t border-white/[0.06] pt-3">
          <button
            type="button"
            onClick={() => setMemoriesOpen((v) => !v)}
            className="text-[12.5px] font-medium text-[#F07A00] hover:underline"
          >
            {memoriesOpen ? `Hide memories (${memories.length})` : `View memories (${memories.length})`}
          </button>

          {memories.length > 0 && (
            <button
              type="button"
              onClick={() => void onClearMemories()}
              className="text-[12px] text-[#FF8C73] hover:underline"
            >
              Delete all memories
            </button>
          )}
        </div>

        {memoriesOpen && (
          <div className="space-y-2.5">
            <form onSubmit={(e) => void handleAddMemorySubmit(e)} className="flex gap-2">
              <input
                type="text"
                value={memoryDraft}
                onChange={(e) => setMemoryDraft(e.target.value)}
                placeholder="Add a memory (e.g. I build React & Node apps)"
                aria-label="Add memory"
                className="min-h-[40px] min-w-0 flex-1 rounded-[12px] border border-white/[0.1] bg-black/50 px-3 text-[12.5px] text-[#F7EFEA] placeholder:text-[#F7EFEA]/35 focus:border-[#F07A00]/65 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!memoryDraft.trim()}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-[12px] bg-white/[0.1] px-3 text-[12px] font-medium text-[#F7EFEA] hover:bg-white/[0.16] disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add</span>
              </button>
            </form>

            {memories.length === 0 ? (
              <p className="rounded-[14px] border border-dashed border-white/[0.1] px-3 py-4 text-center text-[12px] text-[#F7EFEA]/45">
                No memories saved yet. Tell Loga ML Ai &ldquo;remember that...&rdquo; or add one above.
              </p>
            ) : (
              <div className="max-h-[200px] space-y-1.5 overflow-y-auto pr-0.5">
                {memories.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-2 rounded-[14px] border border-white/[0.08] bg-black/35 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[12.5px] text-[#F7EFEA]/90">{item.text}</p>
                      <span className="text-[10.5px] text-[#F7EFEA]/40">
                        {item.source === 'auto' ? 'Learned from chat' : 'Added manually'} ·{' '}
                        {new Date(item.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete memory ${item.text}`}
                      onClick={() => void onDeleteMemory(item.id)}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#F7EFEA]/50 hover:bg-[#3B0802] hover:text-[#FF8C73]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
