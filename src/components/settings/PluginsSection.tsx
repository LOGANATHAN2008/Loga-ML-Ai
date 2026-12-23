import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Lock,
  Plus,
  Search,
  Share2,
  X,
} from 'lucide-react';
import {
  AppSettings,
  AVAILABLE_PLUGINS,
  ConnectorPreviewMeta,
  DEFAULT_ENABLED_PLUGINS,
  PluginId,
  PluginMeta,
  UPCOMING_CONNECTORS,
} from '../../types/ember';

interface PluginsSectionProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>, toast?: string) => void;
}

export const ConnectorBrandIcon: React.FC<{ id: string }> = ({ id }) => {
  if (id === 'google-drive') {
    return (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-white shadow-sm ring-1 ring-black/8">
        <svg viewBox="0 0 87.3 78" className="h-[24px] w-[24px]" aria-hidden="true">
          <path fill="#0066da" d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z" />
          <path fill="#00ac47" d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0 -1.2 4.5h27.5z" />
          <path fill="#ea4335" d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z" />
          <path fill="#00832d" d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z" />
          <path fill="#2684fc" d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" />
          <path fill="#ffba00" d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z" />
        </svg>
      </span>
    );
  }
  if (id === 'google-calendar') {
    return (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-white shadow-sm ring-1 ring-black/8">
        <svg viewBox="0 0 48 48" className="h-[26px] w-[26px]" aria-hidden="true">
          <rect x="6" y="6" width="36" height="36" rx="5" fill="#fff" />
          <path fill="#4285F4" d="M35 6H13a7 7 0 0 0-7 7v22h8V14h21V6z" />
          <path fill="#FBBC04" d="M42 13a7 7 0 0 0-7-7v8h7v-1z" />
          <path fill="#34A853" d="M14 35v7h21v-7H14z" />
          <path fill="#EA4335" d="M42 35l-7 7v-7h7z" />
          <path fill="#1967D2" d="M14 42H13a7 7 0 0 1-7-7h8v7z" />
          <path fill="#188038" d="M42 14h-7v21h7V14z" />
          <text
            x="24.5"
            y="30"
            textAnchor="middle"
            fontSize="16"
            fontWeight="700"
            fontFamily="Inter, Arial, sans-serif"
            fill="#1967D2"
          >
            31
          </text>
        </svg>
      </span>
    );
  }
  if (id === 'gmail') {
    return (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-white shadow-sm ring-1 ring-black/8">
        <svg viewBox="0 0 48 48" className="h-[24px] w-[24px]" aria-hidden="true">
          <path fill="#4285F4" d="M45 16.2l-5 2.75-5 4.75L35 40h7c1.657 0 3-1.343 3-3V16.2z" />
          <path fill="#34A853" d="M3 16.2l3.614 1.71L13 23.7V40H6c-1.657 0-3-1.343-3-3V16.2z" />
          <polygon fill="#EA4335" points="35,11.2 24,19.45 13,11.2 12,17 13,23.7 24,31.95 35,23.7 36,17" />
          <path fill="#C5221F" d="M3 12.298V16.2l10 7.5V11.2L9.876 8.859C9.132 8.301 8.228 8 7.298 8 4.924 8 3 9.924 3 12.298z" />
          <path fill="#FBBC04" d="M45 12.298V16.2l-10 7.5V11.2l3.124-2.341C38.868 8.301 39.772 8 40.702 8 43.076 8 45 9.924 45 12.298z" />
        </svg>
      </span>
    );
  }
  // Outlook Email
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-white shadow-sm ring-1 ring-black/8">
      <svg viewBox="0 0 48 48" className="h-[26px] w-[26px]" aria-hidden="true">
        <path fill="#0364B8" d="M27 11h15a2 2 0 0 1 2 2v12H27V11z" />
        <path fill="#0078D4" d="M27 25h17v11a2 2 0 0 1-2 2H27V25z" />
        <path fill="#28A8EA" d="M27 16l17 9-17 11V16z" />
        <path fill="#50D9FF" d="M27 36l17-11v11a2 2 0 0 1-2 2H27v-2z" opacity="0.55" />
        <rect x="4" y="13" width="21" height="22" rx="3" fill="#0078D4" />
        <circle cx="14.5" cy="24" r="5.5" fill="none" stroke="#FFFFFF" strokeWidth="2.8" />
      </svg>
    </span>
  );
};

interface DetailPreviewCard {
  prompt: string;
  reply: string;
}

const PLUGIN_PREVIEWS: Record<string, { publisher: string; fullDesc: string; cards: DetailPreviewCard[] }> = {
  weather: {
    publisher: 'By Loga ML Ai',
    fullDesc:
      'Automatically detects your current city via GPS or IP geolocation and pulls live temperature, feels-like, rain probability, humidity, wind speed, and daily high/low straight from Open-Meteo.',
    cards: [
      { prompt: "What's today weather?", reply: 'Mainly clear at 26.1°C (feels like 28.2°C), 0% rain chance, gentle 9 km/h breeze.' },
      { prompt: 'Weather in Chennai?', reply: 'Partly cloudy, 29°C with 65% humidity and light coastal winds.' },
    ],
  },
  'web-reader': {
    publisher: 'By Loga ML Ai',
    fullDesc:
      'Paste any public http(s) article, documentation page, or blog link and Loga ML Ai fetches, cleans, and summarizes the live page content safely with zero extra API keys.',
    cards: [
      { prompt: 'https://example.com summarize this', reply: 'Example Domain is a reserved website intended for use in documentation examples.' },
      { prompt: 'Extract 3 key takeaways from this link', reply: '1. Main thesis summarized clearly. 2. Core facts verified live. 3. Action items listed.' },
    ],
  },
  currency: {
    publisher: 'By Loga ML Ai',
    fullDesc:
      'Convert between USD, INR, EUR, GBP, AED, SGD, JPY, MYR, AUD, CAD, and more using live real-time foreign exchange rates with instant precision.',
    cards: [
      { prompt: '100 USD to INR', reply: '100 USD = 9,281.93 INR using today’s live exchange rate.' },
      { prompt: '50 EUR in rupees', reply: 'Live EUR → INR rate fetched automatically and rounded cleanly.' },
    ],
  },
  calculator: {
    publisher: 'By Loga ML Ai',
    fullDesc:
      'Safely computes exact arithmetic, percentages, powers, and bracketed expressions deterministically before replying — so math answers are never guessed.',
    cards: [
      { prompt: '15% of 4500', reply: 'Exact verified result: 675.' },
      { prompt: '(245 * 18) + 120', reply: 'Exact verified result: 4,530.' },
    ],
  },
  wikipedia: {
    publisher: 'By Loga ML Ai',
    fullDesc:
      'Pulls clean, grounded Wikipedia summaries for factual "who is", "what is", science, history, and geography questions right inside chat and voice.',
    cards: [
      { prompt: 'Who is Albert Einstein?', reply: 'German-born theoretical physicist who developed the theory of relativity and won the 1921 Nobel Prize.' },
      { prompt: 'Explain quantum computing', reply: 'Grounded encyclopedia overview with clean key concepts and links.' },
    ],
  },
  'web-search': {
    publisher: 'By Loga ML Ai',
    fullDesc:
      'Fetches instant live web snippets whenever Web Search is active or you ask for breaking facts, helping keep answers grounded and current.',
    cards: [
      { prompt: 'Latest tech releases today', reply: 'Searches live web results and summarizes top verified highlights.' },
      { prompt: 'Compare top JS frameworks 2026', reply: 'Pulls fresh context to give accurate up-to-date comparisons.' },
    ],
  },
  units: {
    publisher: 'By Loga ML Ai',
    fullDesc:
      'Instantly converts length (km, miles, m, cm, ft, in), weight (kg, g, lb, oz), temperature (°C/°F), and digital storage (KB, MB, GB, TB) accurately.',
    cards: [
      { prompt: '10 km to miles', reply: '10 km = 6.2137 miles.' },
      { prompt: '75 kg to lbs', reply: '75 kg = 165.3467 lbs.' },
    ],
  },
  dictionary: {
    publisher: 'By Loga ML Ai',
    fullDesc:
      'Look up real-time English definitions, part of speech, phonetic spelling, and example sentences straight from the Free Dictionary API.',
    cards: [
      { prompt: 'Define serendipity', reply: 'Noun — an unsought, unintended, and happy discovery made by chance.' },
      { prompt: 'Meaning of ephemeral', reply: 'Adjective — lasting for a very short time.' },
    ],
  },
  'world-time': {
    publisher: 'By Loga ML Ai',
    fullDesc:
      'Instant exact clock, date, and day across India (Mumbai, Chennai, Delhi), Tokyo, London, New York, Dubai, Singapore, Sydney, and your local timezone.',
    cards: [
      { prompt: 'Time in Tokyo', reply: 'Tokyo: 11:24 AM' },
      { prompt: "What's today's date?", reply: 'December 23, 2026' },
    ],
  },
  crypto: {
    publisher: 'By Loga ML Ai',
    fullDesc:
      'Checks live Bitcoin (BTC), Ethereum (ETH), Solana (SOL), and Dogecoin (DOGE) prices in both USD and INR with 24-hour market change.',
    cards: [
      { prompt: 'Bitcoin price in INR', reply: 'Live CoinGecko price in ₹ INR and $ USD with 24h change.' },
      { prompt: 'Ethereum price now', reply: 'Real-time ETH quote updated directly from market feed.' },
    ],
  },
  translator: {
    publisher: 'By Loga ML Ai',
    fullDesc:
      'Natural Tamil ↔ English translation, Tanglish polishing, and tone-aware multilingual phrasing tailored for everyday chat and voice.',
    cards: [
      { prompt: 'Translate "Have a great day" to Tamil', reply: 'இனிய நாளாக அமையட்டும்!' },
      { prompt: 'Polish this email politely', reply: 'Clear, natural rewriting while keeping your exact intent.' },
    ],
  },
  news: {
    publisher: 'By Loga ML Ai',
    fullDesc:
      'Pulls the top 5 live trending tech and AI stories straight from Hacker News with scores and direct links.',
    cards: [
      { prompt: 'Top tech news', reply: 'Summarizes today’s trending engineering, AI, and science headlines.' },
      { prompt: 'Latest AI stories', reply: 'Live Hacker News front-page stories ready in seconds.' },
    ],
  },
  'google-drive': {
    publisher: 'By Google Workspace',
    fullDesc:
      'Connect your Google Drive to search, summarize, and reference Docs, Sheets, and Slides directly inside Loga ML Ai. OAuth connector integration is coming soon.',
    cards: [
      { prompt: 'Find my Q4 project deck in Drive', reply: 'Workspace OAuth connector launching soon.' },
      { prompt: 'Summarize meeting notes doc', reply: 'Secure read-only file access coming soon.' },
    ],
  },
  'google-calendar': {
    publisher: 'By Google Workspace',
    fullDesc:
      'Check your daily schedule, find free time slots, and create calendar events hands-free with chat or voice. Coming soon.',
    cards: [
      { prompt: "What's on my calendar today?", reply: 'Google Calendar sync launching soon.' },
      { prompt: 'Schedule a study block at 6 PM', reply: 'Direct event creation coming soon.' },
    ],
  },
  gmail: {
    publisher: 'By Google Workspace',
    fullDesc:
      'Read, summarize, prioritize, and draft replies to Gmail threads seamlessly inside Loga ML Ai. Coming soon.',
    cards: [
      { prompt: 'Summarize unread emails today', reply: 'Gmail OAuth connector launching soon.' },
      { prompt: 'Draft a polite follow-up reply', reply: 'One-tap draft creation coming soon.' },
    ],
  },
  outlook: {
    publisher: 'By Microsoft',
    fullDesc:
      'Triage your Outlook inbox, surface urgent messages, and compose clear responses effortlessly. Coming soon.',
    cards: [
      { prompt: 'Show urgent Outlook messages', reply: 'Microsoft Graph connector launching soon.' },
      { prompt: 'Draft a meeting recap email', reply: 'Direct Outlook draft sync coming soon.' },
    ],
  },
};

type SelectedPluginDetail =
  | { kind: 'plugin'; meta: PluginMeta }
  | { kind: 'connector'; meta: ConnectorPreviewMeta };

export const PluginBrandIcon: React.FC<{ id: PluginId; size?: 'xs' | 'sm' | 'md' | 'lg' }> = ({
  id,
  size = 'md',
}) => {
  const boxCls =
    size === 'lg'
      ? 'h-14 w-14 rounded-[16px] shadow-[0_10px_26px_rgba(15,23,42,0.18)]'
      : size === 'sm'
        ? 'h-12 w-12 rounded-[14px] shadow-[0_6px_16px_rgba(15,23,42,0.14)]'
        : size === 'xs'
          ? 'h-7 w-7 rounded-[8px] shadow-sm'
          : 'h-10 w-10 rounded-[12px] shadow-sm';
  const svgCls =
    size === 'lg' ? 'h-8 w-8' : size === 'sm' ? 'h-7 w-7' : size === 'xs' ? 'h-[18px] w-[18px]' : 'h-6 w-6';

  switch (id) {
    case 'weather':
      // Rich Apple-style Weather icon (sun + soft layered cloud)
      return (
        <span
          className={`flex shrink-0 items-center justify-center ${boxCls}`}
          style={{ background: 'linear-gradient(180deg, #38BDF8 0%, #0284C7 100%)' }}
        >
          <svg viewBox="0 0 36 36" className={svgCls} aria-hidden="true">
            <circle cx="22.5" cy="13" r="6.5" fill="#FDE047" />
            <circle cx="22.5" cy="13" r="5.2" fill="#FACC15" />
            <path
              fill="#FFFFFF"
              d="M11.5 27h14a5.5 5.5 0 0 0 .8-10.94A7.5 7.5 0 0 0 12 14.5a6.2 6.2 0 0 0-.5 12.5z"
            />
          </svg>
        </span>
      );
    case 'web-reader':
      // Glossy emerald browser/article reader icon
      return (
        <span
          className={`flex shrink-0 items-center justify-center ${boxCls}`}
          style={{ background: 'linear-gradient(160deg, #10B981 0%, #047857 100%)' }}
        >
          <svg viewBox="0 0 36 36" className={svgCls} aria-hidden="true">
            <rect x="6" y="7" width="24" height="22" rx="4.5" fill="#FFFFFF" />
            <rect x="6" y="7" width="24" height="6" rx="4" fill="#D1FAE5" />
            <circle cx="10.2" cy="10" r="1.2" fill="#EF4444" />
            <circle cx="13.8" cy="10" r="1.2" fill="#F59E0B" />
            <circle cx="17.4" cy="10" r="1.2" fill="#10B981" />
            <rect x="9.5" y="16" width="17" height="2.4" rx="1.2" fill="#059669" />
            <rect x="9.5" y="20.5" width="13" height="2" rx="1" fill="#6EE7B7" />
            <rect x="9.5" y="24.2" width="10" height="2" rx="1" fill="#A7F3D0" />
          </svg>
        </span>
      );
    case 'currency':
      // Rich gold coin & INR/USD exchange badge
      return (
        <span
          className={`flex shrink-0 items-center justify-center ${boxCls}`}
          style={{ background: 'linear-gradient(155deg, #FBBF24 0%, #D97706 100%)' }}
        >
          <svg viewBox="0 0 36 36" className={svgCls} aria-hidden="true">
            <circle cx="14.5" cy="15.5" r="8.2" fill="#FEF08A" stroke="#B45309" strokeWidth="1.2" />
            <text x="14.5" y="19.5" textAnchor="middle" fontSize="11.5" fontWeight="800" fontFamily="Inter, Arial, sans-serif" fill="#92400E">$</text>
            <circle cx="22.5" cy="22" r="7.5" fill="#FFFFFF" stroke="#B45309" strokeWidth="1.2" />
            <text x="22.5" y="25.6" textAnchor="middle" fontSize="10.5" fontWeight="800" fontFamily="Inter, Arial, sans-serif" fill="#D97706">₹</text>
          </svg>
        </span>
      );
    case 'calculator':
      // Classic iOS-style Calculator keypad with orange "=" button
      return (
        <span
          className={`flex shrink-0 items-center justify-center ${boxCls}`}
          style={{ background: 'linear-gradient(180deg, #1E293B 0%, #0F172A 100%)' }}
        >
          <svg viewBox="0 0 36 36" className={svgCls} aria-hidden="true">
            <rect x="7" y="5.5" width="22" height="25" rx="4.5" fill="#1F2937" stroke="#475569" strokeWidth="1" />
            <rect x="10" y="8.5" width="16" height="5" rx="1.5" fill="#0EA5E9" opacity="0.28" />
            <circle cx="12.5" cy="17.8" r="2" fill="#94A3B8" />
            <circle cx="18" cy="17.8" r="2" fill="#94A3B8" />
            <circle cx="23.5" cy="17.8" r="2" fill="#F97316" />
            <circle cx="12.5" cy="23" r="2" fill="#64748B" />
            <circle cx="18" cy="23" r="2" fill="#64748B" />
            <rect x="21.5" y="21" width="4" height="6.8" rx="2" fill="#F97316" />
            <rect x="10.5" y="26.2" width="9.5" height="2" rx="1" fill="#64748B" />
          </svg>
        </span>
      );
    case 'wikipedia':
      // Authentic Wikipedia crisp white badge with classic serif "W"
      return (
        <span
          className={`flex shrink-0 items-center justify-center bg-white ring-1 ring-black/10 ${boxCls}`}
        >
          <svg viewBox="0 0 36 36" className={svgCls} aria-hidden="true">
            <text
              x="18"
              y="26.5"
              textAnchor="middle"
              fontSize="24"
              fontWeight="600"
              fontFamily="Georgia, 'Times New Roman', serif"
              fill="#111827"
            >
              W
            </text>
          </svg>
        </span>
      );
    case 'web-search':
      // Real Chrome/Safari-inspired crisp live globe search icon
      return (
        <span
          className={`flex shrink-0 items-center justify-center bg-white ring-1 ring-black/8 ${boxCls}`}
        >
          <svg viewBox="0 0 36 36" className={svgCls} aria-hidden="true">
            <defs>
              <linearGradient id="logaGlobeGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#38BDF8" />
                <stop offset="55%" stopColor="#2563EB" />
                <stop offset="100%" stopColor="#1D4ED8" />
              </linearGradient>
            </defs>
            <circle cx="18" cy="18" r="12" fill="url(#logaGlobeGrad)" />
            <ellipse cx="18" cy="18" rx="5.2" ry="12" fill="none" stroke="#FFFFFF" strokeWidth="1.5" opacity="0.9" />
            <line x1="6.5" y1="14" x2="29.5" y2="14" stroke="#FFFFFF" strokeWidth="1.4" opacity="0.85" />
            <line x1="6.5" y1="22" x2="29.5" y2="22" stroke="#FFFFFF" strokeWidth="1.4" opacity="0.85" />
          </svg>
        </span>
      );
    case 'units':
      // Rich teal ruler badge with crisp tick marks
      return (
        <span
          className={`flex shrink-0 items-center justify-center ${boxCls}`}
          style={{ background: 'linear-gradient(155deg, #14B8A6 0%, #0F766E 100%)' }}
        >
          <svg viewBox="0 0 36 36" className={svgCls} aria-hidden="true">
            <rect x="6" y="13" width="24" height="10" rx="2.5" fill="#FEF3C7" stroke="#0F766E" strokeWidth="1" transform="rotate(-30 18 18)" />
            <path d="M12 19.5l1.5 2.6M15.8 17.3l1.1 1.9M19.5 15.2l1.5 2.6M23.3 13l1.1 1.9" stroke="#B45309" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </span>
      );
    case 'dictionary':
      // Rich hardcover Dictionary book with gold ribbon
      return (
        <span
          className={`flex shrink-0 items-center justify-center ${boxCls}`}
          style={{ background: 'linear-gradient(155deg, #EC4899 0%, #9D174D 100%)' }}
        >
          <svg viewBox="0 0 36 36" className={svgCls} aria-hidden="true">
            <rect x="9" y="6.5" width="18" height="23" rx="3" fill="#FFFFFF" />
            <rect x="9" y="6.5" width="4.5" height="23" rx="2" fill="#FBCFE8" />
            <text x="19.5" y="21.5" textAnchor="middle" fontSize="13.5" fontWeight="800" fontFamily="Georgia, serif" fill="#BE185D">A</text>
            <path d="M22 6.5v6.5l2-1.4 2 1.4V6.5z" fill="#F59E0B" />
          </svg>
        </span>
      );
    case 'world-time':
      // Authentic iOS-style analog World Clock with live-style hands & red second hand
      return (
        <span
          className={`flex shrink-0 items-center justify-center ${boxCls}`}
          style={{ background: 'linear-gradient(180deg, #1E1B4B 0%, #0F172A 100%)' }}
        >
          <svg viewBox="0 0 36 36" className={svgCls} aria-hidden="true">
            <circle cx="18" cy="18" r="12" fill="#FFFFFF" />
            <line x1="18" y1="8.2" x2="18" y2="10" stroke="#0F172A" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="18" y1="26" x2="18" y2="27.8" stroke="#0F172A" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="8.2" y1="18" x2="10" y2="18" stroke="#0F172A" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="26" y1="18" x2="27.8" y2="18" stroke="#0F172A" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="18" y1="18" x2="14" y2="13.5" stroke="#0F172A" strokeWidth="2.1" strokeLinecap="round" />
            <line x1="18" y1="18" x2="23.5" y2="12.5" stroke="#0F172A" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="18" y1="18" x2="22" y2="24" stroke="#EF4444" strokeWidth="1.2" strokeLinecap="round" />
            <circle cx="18" cy="18" r="1.8" fill="#EF4444" />
          </svg>
        </span>
      );
    case 'crypto':
      // Official Bitcoin orange circle emblem with crisp white ₿
      return (
        <span
          className={`flex shrink-0 items-center justify-center ${boxCls}`}
          style={{ background: 'linear-gradient(155deg, #F7931A 0%, #D97706 100%)' }}
        >
          <svg viewBox="0 0 36 36" className={svgCls} aria-hidden="true">
            <text
              x="18"
              y="26"
              textAnchor="middle"
              fontSize="22"
              fontWeight="800"
              fontFamily="Inter, Arial, sans-serif"
              fill="#FFFFFF"
              transform="rotate(-10 18 18)"
            >
              ₿
            </text>
          </svg>
        </span>
      );
    case 'translator':
      // Authentic Google Translate-inspired blue & slate overlapping cards (அ ↔ A)
      return (
        <span
          className={`flex shrink-0 items-center justify-center bg-white ring-1 ring-black/8 ${boxCls}`}
        >
          <svg viewBox="0 0 36 36" className={svgCls} aria-hidden="true">
            <rect x="6" y="7" width="16" height="16" rx="4" fill="#2563EB" />
            <text x="14" y="19.5" textAnchor="middle" fontSize="11.5" fontWeight="700" fontFamily="Inter, Arial, sans-serif" fill="#FFFFFF">A</text>
            <rect x="14" y="13" width="16" height="16" rx="4" fill="#E2E8F0" stroke="#FFFFFF" strokeWidth="1.5" />
            <text x="22" y="25" textAnchor="middle" fontSize="11" fontWeight="700" fontFamily="'Noto Sans Tamil', sans-serif" fill="#0F172A">அ</text>
          </svg>
        </span>
      );
    case 'news':
      // Authentic Hacker News / Newsroom orange "Y" emblem
      return (
        <span
          className={`flex shrink-0 items-center justify-center ${boxCls}`}
          style={{ background: 'linear-gradient(160deg, #FF6600 0%, #EA580C 100%)' }}
        >
          <svg viewBox="0 0 36 36" className={svgCls} aria-hidden="true">
            <rect x="6" y="6" width="24" height="24" rx="5" fill="none" stroke="#FFFFFF" strokeWidth="2" />
            <text
              x="18"
              y="24.8"
              textAnchor="middle"
              fontSize="19"
              fontWeight="800"
              fontFamily="Inter, Arial, sans-serif"
              fill="#FFFFFF"
            >
              Y
            </text>
          </svg>
        </span>
      );
  }
};

export const PluginsSection: React.FC<PluginsSectionProps> = ({
  settings,
  onUpdateSettings,
}) => {
  const [query, setQuery] = useState('');
  const [showAllInstalled, setShowAllInstalled] = useState(false);
  const [selected, setSelected] = useState<SelectedPluginDetail | null>(null);
  const [descExpanded, setDescExpanded] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  const currentMap: Record<PluginId, boolean> = {
    ...DEFAULT_ENABLED_PLUGINS,
    ...(settings.enabledPlugins ?? {}),
  };

  const togglePlugin = (plugin: PluginMeta) => {
    const next = !currentMap[plugin.id];
    onUpdateSettings(
      {
        enabledPlugins: {
          ...currentMap,
          [plugin.id]: next,
        },
      },
      next ? `${plugin.name} installed` : `${plugin.name} removed`,
    );
  };

  const q = query.trim().toLowerCase();

  const installedPlugins = useMemo(
    () => AVAILABLE_PLUGINS.filter((p) => currentMap[p.id]),
    [currentMap],
  );

  const popularPlugins = useMemo(
    () =>
      AVAILABLE_PLUGINS.filter(
        (p) =>
          p.category === 'popular' &&
          (!q || p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)),
      ),
    [q],
  );

  const filteredConnectors = useMemo(
    () =>
      UPCOMING_CONNECTORS.filter(
        (c) => !q || c.name.toLowerCase().includes(q) || c.description.toLowerCase().includes(q),
      ),
    [q],
  );

  const newPlugins = useMemo(
    () =>
      AVAILABLE_PLUGINS.filter(
        (p) =>
          p.category === 'new' &&
          (!q || p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)),
      ),
    [q],
  );

  const hasResults =
    popularPlugins.length > 0 || filteredConnectors.length > 0 || newPlugins.length > 0;

  if (selected) {
    const id = selected.meta.id;
    const isInstalled = selected.kind === 'plugin' ? currentMap[selected.meta.id] : false;
    const preview = PLUGIN_PREVIEWS[id] ?? {
      publisher: 'By Loga ML Ai',
      fullDesc: selected.meta.description,
      cards: [{ prompt: selected.meta.name, reply: selected.meta.description }],
    };

    const handleShare = async () => {
      const shareText = `${selected.meta.name} — ${selected.meta.description} (Loga ML Ai Plugin)`;
      if (navigator.share) {
        try {
          await navigator.share({ title: selected.meta.name, text: shareText });
          return;
        } catch {
          // fall through to copy
        }
      }
      try {
        await navigator.clipboard.writeText(shareText);
        setCopiedShare(true);
        window.setTimeout(() => setCopiedShare(false), 1600);
      } catch {
        // ignore
      }
    };

    return (
      <motion.div
        initial={{ opacity: 0, x: 18 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="relative flex min-h-full flex-col pb-20"
      >
        {/* Detail Top Bar: Back ← | Name | Share */}
        <div className="mb-5 flex items-center justify-between gap-2">
          <button
            type="button"
            aria-label="Back to plugins"
            onClick={() => {
              setSelected(null);
              setDescExpanded(false);
            }}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] text-[var(--ember-text)] hover:brightness-95"
          >
            <ArrowLeft className="h-[18px] w-[18px]" />
          </button>
          <p className="truncate text-[16px] font-semibold text-[var(--ember-text)]">
            {selected.meta.name}
          </p>
          <button
            type="button"
            aria-label="Share plugin"
            onClick={() => void handleShare()}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] text-[var(--ember-text)] hover:brightness-95"
          >
            {copiedShare ? <Check className="h-[17px] w-[17px] text-emerald-500" /> : <Share2 className="h-[17px] w-[17px]" />}
          </button>
        </div>

        {/* Large Icon + Title + Publisher */}
        <div className="mb-5 flex flex-col items-start gap-3">
          {selected.kind === 'plugin' ? (
            <PluginBrandIcon id={selected.meta.id} size="lg" />
          ) : (
            <div className="scale-[1.35] origin-left py-1.5">
              <ConnectorBrandIcon id={selected.meta.id} />
            </div>
          )}
          <div>
            <h3 className="text-[26px] font-bold leading-tight tracking-[-0.025em] text-[var(--ember-text)]">
              {selected.meta.name}
            </h3>
            <p className="mt-1 text-[13.5px] font-medium text-[var(--ember-text-muted)]">
              {preview.publisher}
            </p>
          </div>
        </div>

        {/* Horizontal Preview Cards Carousel (ChatGPT Canva-style) */}
        <div className="no-scrollbar -mx-1 mb-5 flex gap-3 overflow-x-auto px-1 pb-2 snap-x">
          {preview.cards.map((card, idx) => (
            <div
              key={idx}
              style={{
                background:
                  selected.kind === 'plugin'
                    ? `linear-gradient(155deg, color-mix(in srgb, ${selected.meta.iconBg.includes('#') ? '#0EA5E9' : '#2563EB'} 22%, #FFFFFF), color-mix(in srgb, #2563EB 14%, #F0F7FF))`
                    : 'linear-gradient(155deg, #DBEAFE, #EFF6FF)',
              }}
              className="flex w-[245px] shrink-0 snap-start flex-col justify-between gap-3 rounded-[22px] border border-[var(--ember-glass-border)] p-4 shadow-sm"
            >
              <div className="ml-auto max-w-[90%] rounded-[16px] bg-white/85 px-3.5 py-2.5 text-[13px] font-semibold leading-snug text-[#0B1736] shadow-sm">
                {card.prompt}
              </div>
              <div className="rounded-[16px] bg-white p-3.5 text-[12.5px] leading-relaxed text-[#334155] shadow-sm">
                {card.reply}
              </div>
            </div>
          ))}
        </div>

        {/* Full Description with More / Less */}
        <p className="text-[14px] leading-relaxed text-[var(--ember-text)]">
          {descExpanded ? preview.fullDesc : `${preview.fullDesc.slice(0, 125)}${preview.fullDesc.length > 125 ? '… ' : ''}`}
          {preview.fullDesc.length > 125 && (
            <button
              type="button"
              onClick={() => setDescExpanded((v) => !v)}
              className="font-semibold text-[var(--ember-orange)] hover:underline"
            >
              {descExpanded ? ' Less' : 'More'}
            </button>
          )}
        </p>

        {/* Bottom Sticky CTA Pill */}
        <div className="sticky bottom-0 mt-6 pt-3">
          {selected.kind === 'plugin' ? (
            <button
              type="button"
              onClick={() => togglePlugin(selected.meta)}
              className={`min-h-[50px] w-full rounded-full text-[15px] font-semibold transition-all active:scale-[0.98] shadow-[0_10px_28px_rgba(37,99,235,0.2)] ${
                isInstalled
                  ? 'border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] text-[var(--ember-text)] hover:brightness-95'
                  : 'ember-on-accent bg-[var(--ember-orange)] text-white hover:brightness-105'
              }`}
            >
              {isInstalled ? 'Installed — Tap to remove' : 'Install plugin'}
            </button>
          ) : (
            <button
              type="button"
              disabled
              className="flex min-h-[50px] w-full cursor-not-allowed items-center justify-center gap-2 rounded-full border border-[var(--ember-glass-border)] bg-[var(--ember-pill-bg)] text-[15px] font-semibold text-[var(--ember-text-muted)]"
            >
              <Lock className="h-4 w-4" />
              <span>Coming soon</span>
            </button>
          )}
        </div>
      </motion.div>
    );
  }

  return (
    <div className="relative flex min-h-full flex-col pb-16">
      <div className="space-y-6">
        {/* Installed > Horizontal Icon Strip (ChatGPT Style) */}
        {!q && (
          <div>
            <button
              type="button"
              onClick={() => setShowAllInstalled((v) => !v)}
              className="mb-3 flex items-center gap-1 text-[14.5px] font-semibold text-[var(--ember-text)] hover:opacity-80"
            >
              <span>Installed ({installedPlugins.length})</span>
              <ChevronRight
                className={`h-4 w-4 text-[var(--ember-text-muted)] transition-transform ${
                  showAllInstalled ? 'rotate-90' : ''
                }`}
              />
            </button>

            {installedPlugins.length === 0 ? (
              <p className="rounded-[16px] border border-dashed border-[var(--ember-glass-border)] px-4 py-3 text-[12.5px] text-[var(--ember-text-muted)]">
                No plugins installed yet. Tap <strong>+</strong> on any plugin below to add it.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2.5">
                {(showAllInstalled ? installedPlugins : installedPlugins.slice(0, 7)).map(
                  (plugin) => (
                    <button
                      key={plugin.id}
                      type="button"
                      onClick={() => setSelected({ kind: 'plugin', meta: plugin })}
                      title={`Open ${plugin.name}`}
                      className="group flex flex-col items-center gap-1 text-center transition-transform active:scale-95"
                    >
                      <span className="transition-transform group-hover:-translate-y-0.5">
                        <PluginBrandIcon id={plugin.id} size="sm" />
                      </span>
                      {showAllInstalled && (
                        <span className="max-w-[60px] truncate text-[10.5px] font-medium text-[var(--ember-text-muted)]">
                          {plugin.name}
                        </span>
                      )}
                    </button>
                  ),
                )}
                {!showAllInstalled && installedPlugins.length > 7 && (
                  <button
                    type="button"
                    onClick={() => setShowAllInstalled(true)}
                    className="flex h-12 w-12 items-center justify-center rounded-[14px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] text-[12.5px] font-semibold text-[var(--ember-text)]"
                  >
                    +{installedPlugins.length - 7}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Popular > Section (Connectors + Top Live Plugins) */}
        {(filteredConnectors.length > 0 || popularPlugins.length > 0) && (
          <div>
            <div className="mb-2 flex items-center gap-1 text-[14.5px] font-semibold text-[var(--ember-text)]">
              <span>Popular</span>
              <ChevronRight className="h-4 w-4 text-[var(--ember-text-muted)]" />
            </div>
            <div className="divide-y divide-[var(--ember-glass-border)]/70 rounded-[20px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] px-3">
              {filteredConnectors.map((conn) => (
                <div key={conn.id} className="flex items-center justify-between gap-3 py-3">
                  <button
                    type="button"
                    onClick={() => setSelected({ kind: 'connector', meta: conn })}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <ConnectorBrandIcon id={conn.id} />
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-semibold text-[var(--ember-text)]">
                        {conn.name}
                      </p>
                      <p className="truncate text-[12px] text-[var(--ember-text-muted)]">
                        {conn.description}
                      </p>
                    </div>
                  </button>
                  <span
                    title="Coming soon"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--ember-text-muted)]"
                  >
                    <Lock className="h-[17px] w-[17px]" />
                  </span>
                </div>
              ))}

              {popularPlugins.map((plugin) => {
                const installed = currentMap[plugin.id];
                return (
                  <div key={plugin.id} className="flex items-center justify-between gap-3 py-3">
                    <button
                      type="button"
                      onClick={() => setSelected({ kind: 'plugin', meta: plugin })}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <PluginBrandIcon id={plugin.id} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-[14px] font-semibold text-[var(--ember-text)]">
                            {plugin.name}
                          </p>
                          <span className="shrink-0 rounded-full bg-emerald-500/12 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.04em] text-emerald-600">
                            {plugin.badge}
                          </span>
                        </div>
                        <p className="truncate text-[12px] text-[var(--ember-text-muted)]">
                          {plugin.description}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      aria-label={installed ? `Remove ${plugin.name}` : `Install ${plugin.name}`}
                      onClick={() => togglePlugin(plugin)}
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-all active:scale-90 ${
                        installed
                          ? 'bg-[color-mix(in_srgb,var(--ember-orange)_16%,transparent)] text-[var(--ember-orange)]'
                          : 'bg-[var(--ember-pill-bg)] text-[var(--ember-text)] hover:brightness-95'
                      }`}
                    >
                      {installed ? (
                        <Check className="h-[18px] w-[18px]" strokeWidth={2.4} />
                      ) : (
                        <Plus className="h-[19px] w-[19px]" strokeWidth={2.2} />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* New & Noteworthy > Section */}
        {newPlugins.length > 0 && (
          <div>
            <div className="mb-2 flex items-center gap-1 text-[14.5px] font-semibold text-[var(--ember-text)]">
              <span>New &amp; Noteworthy</span>
              <ChevronRight className="h-4 w-4 text-[var(--ember-text-muted)]" />
            </div>
            <div className="divide-y divide-[var(--ember-glass-border)]/70 rounded-[20px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] px-3">
              {newPlugins.map((plugin) => {
                const installed = currentMap[plugin.id];
                return (
                  <div key={plugin.id} className="flex items-center justify-between gap-3 py-3">
                    <button
                      type="button"
                      onClick={() => setSelected({ kind: 'plugin', meta: plugin })}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <PluginBrandIcon id={plugin.id} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-[14px] font-semibold text-[var(--ember-text)]">
                            {plugin.name}
                          </p>
                          <span className="shrink-0 rounded-full bg-[var(--ember-pill-bg)] px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.04em] text-[var(--ember-text-muted)]">
                            {plugin.badge}
                          </span>
                        </div>
                        <p className="truncate text-[12px] text-[var(--ember-text-muted)]">
                          {plugin.description}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      aria-label={installed ? `Remove ${plugin.name}` : `Install ${plugin.name}`}
                      onClick={() => togglePlugin(plugin)}
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-all active:scale-90 ${
                        installed
                          ? 'bg-[color-mix(in_srgb,var(--ember-orange)_16%,transparent)] text-[var(--ember-orange)]'
                          : 'bg-[var(--ember-pill-bg)] text-[var(--ember-text)] hover:brightness-95'
                      }`}
                    >
                      {installed ? (
                        <Check className="h-[18px] w-[18px]" strokeWidth={2.4} />
                      ) : (
                        <Plus className="h-[19px] w-[19px]" strokeWidth={2.2} />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {!hasResults && (
          <div className="rounded-[20px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] px-4 py-8 text-center text-[13px] text-[var(--ember-text-muted)]">
            No plugins matched &ldquo;{query}&rdquo;.
          </div>
        )}
      </div>

      {/* Bottom Sticky Search Bar (ChatGPT Plugins Store Style) */}
      <div className="sticky bottom-0 mt-5 pt-2">
        <div className="flex min-h-[44px] items-center gap-2.5 rounded-full border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] px-4 shadow-[0_8px_28px_rgba(15,23,42,0.14)] backdrop-blur-xl">
          <Search className="h-4 w-4 shrink-0 text-[var(--ember-text-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search plugins"
            aria-label="Search plugins"
            className="min-w-0 flex-1 bg-transparent text-[13.5px] text-[var(--ember-text)] placeholder:text-[var(--ember-text-muted)] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear plugin search"
              onClick={() => setQuery('')}
              className="text-[var(--ember-text-muted)] hover:text-[var(--ember-text)]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
