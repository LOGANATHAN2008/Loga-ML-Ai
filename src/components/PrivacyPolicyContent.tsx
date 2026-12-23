import React from 'react';
import { Lock, ServerOff, ShieldCheck, Trash2 } from 'lucide-react';

export const PrivacyPolicyContent: React.FC = () => {
  return (
    <div className="space-y-3 text-[13px] leading-relaxed text-[#F7EFEA]/80">
      <div className="rounded-[16px] border border-white/[0.08] bg-white/[0.03] p-3.5">
        <div className="flex items-center gap-2 text-[13.5px] font-medium text-[#F7EFEA]">
          <Lock className="h-4 w-4 text-[#F07A00]" />
          <span>1. Your API Keys Stay in Your Browser</span>
        </div>
        <p className="mt-1.5 text-[#F7EFEA]/70">
          Loga ML Ai uses a <strong>Bring Your Own Key (BYOK)</strong> architecture with no shared server
          key and no 20-message daily limit. Your Gemini, OpenAI, Anthropic, Groq, and OpenRouter
          API keys are stored exclusively inside your browser&apos;s{' '}
          <code className="rounded bg-white/[0.08] px-1 py-0.5 text-[12px]">localStorage</code>.
          They are never written to Loga ML Ai&apos;s conversation database or server storage.
        </p>
      </div>

      <div className="rounded-[16px] border border-white/[0.08] bg-white/[0.03] p-3.5">
        <div className="flex items-center gap-2 text-[13.5px] font-medium text-[#F7EFEA]">
          <ServerOff className="h-4 w-4 text-[#F07A00]" />
          <span>2. Stateless Proxy Pass-Through (Zero Key Logging)</span>
        </div>
        <p className="mt-1.5 text-[#F7EFEA]/70">
          When a provider requires server-side proxying (such as Anthropic or OpenAI CORS routing),
          your browser sends the key per request in memory via HTTP headers so Loga ML Ai&apos;s Node
          server can forward your call to the provider. Loga ML Ai never logs, caches, persists to disk,
          or stores your API key in any database.
        </p>
      </div>

      <div className="rounded-[16px] border border-white/[0.08] bg-white/[0.03] p-3.5">
        <div className="flex items-center gap-2 text-[13.5px] font-medium text-[#F7EFEA]">
          <Trash2 className="h-4 w-4 text-[#F07A00]" />
          <span>3. Per-Account Isolation &amp; Key Removal</span>
        </div>
        <p className="mt-1.5 text-[#F7EFEA]/70">
          Once verified, keys are shown masked (for example{' '}
          <code className="rounded bg-white/[0.08] px-1 py-0.5 text-[12px]">
            sk-••••••12ab
          </code>
          ) and scoped exclusively to your signed-in account so other accounts on the same device
          never see your keys or chats. Signing out keeps your keys saved for your next sign-in;
          tapping <strong>Remove key</strong>, <strong>Clear local data</strong>, or{' '}
          <strong>Delete account</strong> permanently deletes them from this browser.
        </p>
      </div>

      <div className="rounded-[16px] border border-white/[0.08] bg-white/[0.03] p-3.5">
        <div className="flex items-center gap-2 text-[13.5px] font-medium text-[#F7EFEA]">
          <ShieldCheck className="h-4 w-4 text-[#F07A00]" />
          <span>4. Local Chats &amp; XSS Protection</span>
        </div>
        <p className="mt-1.5 text-[#F7EFEA]/70">
          Chat history, titles, custom instructions, and feedback remain local in your browser&apos;s{' '}
          <code className="rounded bg-white/[0.08] px-1 py-0.5 text-[12px]">IndexedDB</code> and are
          sent only to the AI provider you select. Loga ML Ai enforces a strict nonce-based Content
          Security Policy (CSP) and sanitizes all Markdown responses with{' '}
          <code className="rounded bg-white/[0.08] px-1 py-0.5 text-[12px]">rehype-sanitize</code>{' '}
          and <code className="rounded bg-white/[0.08] px-1 py-0.5 text-[12px]">DOMPurify</code>.
        </p>
      </div>
    </div>
  );
};
