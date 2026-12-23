import React, { useState } from 'react';
import {
  Bug,
  CheckCircle2,
  Download,
  FileText,
  Info,
  Keyboard,
  ShieldCheck,
} from 'lucide-react';
import { PrivacyPolicyContent } from '../PrivacyPolicyContent';
import { AppSettings, ProviderId } from '../../types/ember';

interface HelpSectionProps {
  settings: AppSettings;
  verifiedProviders: ProviderId[];
  onShowSaved: (msg?: string) => void;
}

const SHORTCUTS = [
  { keys: 'Enter', desc: 'Send message' },
  { keys: 'Shift + Enter', desc: 'Insert new line' },
  { keys: 'Ctrl + K / ⌘K', desc: 'Open sidebar & search chats' },
  { keys: 'Ctrl + , / ⌘,', desc: 'Open or close Settings' },
  { keys: 'Esc', desc: 'Close active modal or popover' },
];

export const HelpSection: React.FC<HelpSectionProps> = ({
  settings,
  verifiedProviders,
  onShowSaved,
}) => {
  const [category, setCategory] = useState('Bug');
  const [summary, setSummary] = useState('');
  const [includeDiag, setIncludeDiag] = useState(true);
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportSent, setReportSent] = useState(false);
  const [activeDoc, setActiveDoc] = useState<'none' | 'privacy' | 'terms'>('none');

  const appVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.1.0';

  const handleSubmitProblem = (e: React.FormEvent) => {
    e.preventDefault();
    setReportError(null);
    setReportSent(false);
    if (summary.trim().length < 8) {
      setReportError('Please describe the issue (at least 8 characters).');
      return;
    }

    const report = {
      app: 'Loga ML Ai',
      version: appVersion,
      createdAt: new Date().toISOString(),
      category,
      description: summary.trim(),
      diagnostics: includeDiag
        ? {
            theme: settings.theme,
            fontSize: settings.fontSize,
            reduceMotion: settings.reduceMotion,
            language: settings.language,
            verifiedProviders,
            note: 'No API keys, passwords, or chat transcripts included.',
          }
        : undefined,
    };

    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ember-problem-report-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);

    setSummary('');
    setReportSent(true);
    onShowSaved('Problem report downloaded');
  };

  return (
    <div className="space-y-5">
      {/* Keyboard Shortcuts */}
      <div className="rounded-[20px] border border-white/[0.08] bg-white/[0.03] p-4">
        <div className="flex items-center gap-2">
          <Keyboard className="h-4 w-4 text-[#F07A00]" />
          <p className="text-[13.5px] font-medium text-[#F7EFEA]">Keyboard shortcuts</p>
        </div>
        <div className="mt-3 space-y-2">
          {SHORTCUTS.map((s) => (
            <div key={s.keys} className="flex items-center justify-between text-[12.5px]">
              <span className="text-[#F7EFEA]/70">{s.desc}</span>
              <kbd className="rounded-md border border-white/[0.12] bg-black/45 px-2 py-0.5 text-[11px] font-medium text-[#F7EFEA]/90">
                {s.keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>

      {/* Report a Problem */}
      <form
        onSubmit={handleSubmitProblem}
        className="space-y-3 rounded-[20px] border border-white/[0.08] bg-white/[0.03] p-4"
      >
        <div className="flex items-center gap-2">
          <Bug className="h-4 w-4 text-[#F07A00]" />
          <p className="text-[13.5px] font-medium text-[#F7EFEA]">Report a problem</p>
        </div>

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Issue category"
          className="min-h-[40px] w-full rounded-[12px] border border-white/[0.1] bg-[#080101]/95 px-3 text-[13px] text-[#F7EFEA] focus:outline-none"
        >
          <option value="Bug">Bug / UI glitch</option>
          <option value="API Key">Provider key or model issue</option>
          <option value="Voice">Microphone or speech output</option>
          <option value="Feature">Feature feedback</option>
        </select>

        <textarea
          rows={3}
          value={summary}
          onChange={(e) => {
            setSummary(e.target.value);
            setReportError(null);
          }}
          placeholder="What happened? Include steps to reproduce."
          className="w-full resize-none rounded-[14px] border border-white/[0.1] bg-black/50 p-3 text-[13px] text-[#F7EFEA] placeholder:text-[#F7EFEA]/35 focus:border-[#F07A00]/65 focus:outline-none"
        />

        <label className="flex cursor-pointer items-center gap-2 text-[12px] text-[#F7EFEA]/70">
          <input
            type="checkbox"
            checked={includeDiag}
            onChange={(e) => setIncludeDiag(e.target.checked)}
            className="h-4 w-4 accent-[#F07A00]"
          />
          <span>Include sanitized diagnostics (zero keys or chats)</span>
        </label>

        {reportError && (
          <p role="alert" className="text-[12px] text-[#FF8C73]">
            {reportError}
          </p>
        )}
        {reportSent && (
          <p className="inline-flex items-center gap-1.5 text-[12px] text-[#F07A00]">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Sanitized diagnostic report saved cleanly.</span>
          </p>
        )}

        <button
          type="submit"
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-white/[0.1] px-4 text-[12.5px] font-medium text-[#F7EFEA] hover:bg-white/[0.16]"
        >
          <Download className="h-3.5 w-3.5 text-[#F07A00]" />
          <span>Generate &amp; download report</span>
        </button>
      </form>

      {/* Privacy Policy & Terms */}
      <div className="rounded-[20px] border border-white/[0.08] bg-white/[0.03] p-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveDoc((d) => (d === 'privacy' ? 'none' : 'privacy'))}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium transition-colors ${
              activeDoc === 'privacy'
                ? 'bg-[#F07A00] text-[#050000]'
                : 'bg-white/[0.08] text-[#F7EFEA]/85 hover:bg-white/[0.14]'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Privacy Policy</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveDoc((d) => (d === 'terms' ? 'none' : 'terms'))}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium transition-colors ${
              activeDoc === 'terms'
                ? 'bg-[#F07A00] text-[#050000]'
                : 'bg-white/[0.08] text-[#F7EFEA]/85 hover:bg-white/[0.14]'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Terms of Use</span>
          </button>
        </div>

        {activeDoc === 'privacy' && <PrivacyPolicyContent />}

        {activeDoc === 'terms' && (
          <div className="rounded-[16px] border border-white/[0.08] bg-black/35 p-3.5 text-[12.5px] leading-relaxed text-[#F7EFEA]/75 space-y-2">
            <p className="font-medium text-[#F7EFEA]">Loga ML Ai Terms of Use</p>
            <p>
              Loga ML Ai operates under a Bring Your Own Key (BYOK) model. You are responsible for keeping
              your provider API keys secure and complying with the terms, rate limits, and billing
              policies of your selected provider (Gemini, OpenAI, Anthropic, Groq, or OpenRouter).
            </p>
            <p>
              Your conversations and preferences are stored locally in your browser. Loga ML Ai provides
              AI outputs as-is without warranty; review generated code, legal, or factual claims
              before relying on them.
            </p>
          </div>
        )}
      </div>

      {/* App Version */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] border border-white/[0.08] bg-white/[0.02] px-4 py-3 text-[12.5px]">
        <span className="inline-flex items-center gap-2 text-[#F7EFEA]/65">
          <Info className="h-4 w-4 text-[#F07A00]" />
          <span>Created by Loganathan M · Loga ML Founder</span>
        </span>
        <span className="font-medium text-[#F7EFEA] tabular-nums">Loga ML Ai v{appVersion}</span>
      </div>
    </div>
  );
};
