import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronRight,
  Code2,
  KeyRound,
  MoreVertical,
  Search,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import {
  AccountProfile,
  ChatErrorCode,
  ConversationThread,
  GeminiModelInfo,
  PromptBarSendMeta,
  PromptEffort,
  ProviderId,
  SiteConfig,
  StoredProviderKey,
} from '../types/ember';
import { PromptBar } from './PromptBar';
import { LiquidGlassDock } from './LiquidGlassDock';
import { UserAvatar } from './UserAvatar';
import { CodeWorkspace } from './CodeWorkspace';

type MobileDockTab = 'chat' | 'prompts' | 'code' | 'recents';

interface HomeScreenProps {
  siteConfig: SiteConfig;
  profile: AccountProfile;
  threads: ConversationThread[];
  models: GeminiModelInfo[];
  defaultModels: GeminiModelInfo[];
  storedKeys: Partial<Record<ProviderId, StoredProviderKey>>;
  selectedModel: GeminiModelInfo | null;
  selectedModelId: string;
  hasVerifiedKey: boolean;
  onSelectModel: (id: string) => void;
  modelsLoading: boolean;
  modelsError: string | null;
  modelsErrorCode?: ChatErrorCode;
  onRetryModels: () => void;
  effort: PromptEffort;
  onSelectEffort: (effort: PromptEffort) => void;
  activeSources: string[];
  onToggleSource: (sourceKey: string) => void;
  onSelectThread: (thread: ConversationThread) => void;
  onOpenVoice: () => void;
  sttProvider?: ProviderId;
  sttApiKey?: string;
  onSubmitPrompt: (text: string, meta?: PromptBarSendMeta) => void;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
  onOpenApiKeys: () => void;
  onOpenSetup: () => void;
  onOpenCodeWorkspace: () => void;
}

const EASE_EMBER: [number, number, number, number] = [0.22, 1, 0.36, 1];

const PROMPT_LIBRARY = [
  {
    id: 'lib-explain',
    title: 'Explain simply',
    desc: 'Break down any complex topic cleanly',
    prompt: 'Explain a complex topic in plain language with clear everyday analogies and a quick recap.',
  },
  {
    id: 'lib-ideas',
    title: 'Brainstorm ideas',
    desc: 'Generate 8 practical angles fast',
    prompt: 'Help me brainstorm 8 original, actionable ideas with pros and cons for: ',
  },
  {
    id: 'lib-translate',
    title: 'Tamil & Multilingual',
    desc: 'Natural translation and tone polish',
    prompt: 'Translate and polish this naturally while keeping the intended tone and clarity.',
  },
  {
    id: 'lib-notes',
    title: 'Action summary',
    desc: 'Turn messy notes into clean tasks',
    prompt: 'Organize my rough notes into clear sections, key decisions, and prioritized next steps.',
  },
];

const STARTER_ARTIFACT_CARDS = [
  {
    id: 'starter-guide',
    title: 'Interactive study guide',
    subtitle: 'Just now · Starter template',
    kind: 'book' as const,
    excerpt: 'Structured key concepts, flashcards, self-check quiz questions, and clear visual takeaways.',
    prompt: 'Create a comprehensive interactive study guide with key concepts, examples, and 5 quick review questions on: ',
  },
  {
    id: 'starter-deck',
    title: 'One-page pitch & launch brief',
    subtitle: 'Template · Product deck',
    kind: 'doc' as const,
    excerpt: 'Headline hook, customer problem, clean solution breakdown, metrics, and crisp call to action.',
    prompt: 'Build a sharp one-page launch brief and 5-slide product pitch outline with clear messaging and highlights.',
  },
];

function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** Two-bar asymmetric native iOS drawer menu icon */
export const TwoBarMenuIcon: React.FC<{ className?: string }> = ({ className = 'h-[18px] w-[18px]' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    className={className}
    aria-hidden="true"
  >
    <line x1="4" y1="8.5" x2="20" y2="8.5" />
    <line x1="4" y1="15.5" x2="14" y2="15.5" />
  </svg>
);

export const HomeScreen: React.FC<HomeScreenProps> = ({
  siteConfig,
  profile,
  threads,
  models,
  defaultModels,
  storedKeys,
  selectedModel,
  selectedModelId,
  hasVerifiedKey,
  onSelectModel,
  modelsLoading,
  modelsError,
  modelsErrorCode,
  onRetryModels,
  effort,
  onSelectEffort,
  activeSources,
  onToggleSource,
  onSelectThread,
  onOpenVoice,
  sttProvider,
  sttApiKey,
  onSubmitPrompt,
  onOpenHistory,
  onOpenSettings,
  onOpenApiKeys,
  onOpenSetup,
  onOpenCodeWorkspace,
}) => {
  const [mobileTab, setMobileTab] = useState<MobileDockTab>('chat');
  const [recentsSearchOpen, setRecentsSearchOpen] = useState(false);
  const [recentsQuery, setRecentsQuery] = useState('');
  const [recentsComposerCompact, setRecentsComposerCompact] = useState(true);

  const filteredRecentThreads = useMemo(() => {
    const q = recentsQuery.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.messages.some((m) => m.content.toLowerCase().includes(q)),
    );
  }, [recentsQuery, threads]);

  const voiceAllowed = siteConfig.allowVoiceMode && hasVerifiedKey && Boolean(selectedModel);
  const voiceDisabledReason = !siteConfig.allowVoiceMode
    ? 'Voice mode is disabled by the admin.'
    : !hasVerifiedKey
      ? 'Voice disabled — verify an API key first.'
      : 'Select a model to start Voice mode.';

  const headlineWords = (siteConfig.homeHeadline || 'What shall we create today?')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const activeTemplates = siteConfig.promptLibrary?.length
    ? siteConfig.promptLibrary
    : PROMPT_LIBRARY;

  const handleCardTap = (_id: string, prompt: string, preferHighEffort = false) => {
    if (preferHighEffort) {
      onSelectEffort('High');
    }
    window.setTimeout(() => {
      onSubmitPrompt(prompt, preferHighEffort ? { effort: 'High', activeSources } : undefined);
    }, 140);
  };

  return (
    <motion.section
      key="screen-home"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{
        opacity: 0,
        scale: 0.985,
        transition: { duration: 0.24, ease: EASE_EMBER },
      }}
      className="absolute inset-0 z-10 flex flex-col justify-between pt-[calc(var(--safe-top)+10px)] sm:pt-[calc(var(--safe-top)+16px)] pb-[calc(var(--safe-bottom)+10px)] sm:pb-[calc(var(--safe-bottom)+24px)]"
    >
      {/* Native ChatGPT / Claude iOS Header */}
      <motion.header
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, delay: 0.08, ease: EASE_EMBER }}
        className="mx-auto flex w-full max-w-[808px] shrink-0 items-center justify-between gap-2 px-4 min-[375px]:px-6"
      >
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          {/* Sleek Two-Bar Menu Pill (Mobile/Tablet) */}
          <motion.button
            type="button"
            aria-label="Chat history"
            whileTap={{ scale: 0.94 }}
            onClick={onOpenHistory}
            className="ember-glass ember-shadow-soft flex lg:hidden h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#F7EFEA]/90 transition-colors hover:bg-white/[0.12] hover:text-[#F7EFEA]"
          >
            <TwoBarMenuIcon className="h-[18px] w-[18px]" />
          </motion.button>

          {mobileTab !== 'recents' && mobileTab !== 'code' && (
            <>
              <div className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white p-1 ring-1 ring-blue-500/20 shadow-[0_6px_20px_rgba(37,99,235,0.2)]">
                <img
                  src={siteConfig.logoUrl || '/loga-ml-mark.png'}
                  alt={siteConfig.appName}
                  className="h-full w-full object-contain"
                />
              </div>

              {profile.avatarDataUrl && (
                <UserAvatar
                  src={profile.avatarDataUrl}
                  name={profile.callMe || profile.fullName || 'User avatar'}
                  className="hidden sm:flex h-9 w-9 ember-shadow-soft"
                />
              )}

              <div className="flex min-w-0 flex-col">
                <span className="truncate text-[11.5px] font-semibold uppercase tracking-[0.1em] text-[#F7EFEA]">
                  {siteConfig.appName}
                </span>
                <span className="truncate text-[13.5px] font-medium leading-tight tracking-[-0.01em] text-[#F7EFEA]/85">
                  {profile.callMe?.trim()
                    ? `${siteConfig.homeGreeting || 'Good to see you'}, ${profile.callMe.trim()}`
                    : profile.fullName?.trim()
                      ? `${siteConfig.homeGreeting || 'Good to see you'}, ${profile.fullName.trim().split(/\s+/)[0]}`
                      : siteConfig.homeGreeting || 'Good to see you'}
                </span>
              </div>
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={onOpenCodeWorkspace}
            className="ember-glass ember-shadow-soft hidden md:inline-flex h-11 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold text-[var(--ember-orange)] hover:brightness-95"
          >
            <Code2 className="h-4 w-4" />
            <span>Loga ML Code</span>
          </motion.button>

          {!hasVerifiedKey && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={onOpenSetup}
              className="ember-glass ember-shadow-soft hidden sm:inline-flex h-11 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium text-[#F07A00] hover:bg-white/[0.12]"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>Setup key</span>
            </motion.button>
          )}

          {mobileTab === 'recents' ? (
            <div className="ember-glass ember-shadow-soft flex h-11 items-center divide-x divide-white/[0.12] rounded-full">
              <motion.button
                type="button"
                aria-label="Search recent chats"
                whileTap={{ scale: 0.92 }}
                onClick={() => setRecentsSearchOpen((v) => !v)}
                className={`flex h-11 w-11 items-center justify-center rounded-l-full transition-colors ${
                  recentsSearchOpen ? 'text-[#F07A00]' : 'text-[#F7EFEA]/85 hover:text-[#F7EFEA]'
                }`}
              >
                <Search className="h-[17px] w-[17px]" strokeWidth={1.9} />
              </motion.button>
              <motion.button
                type="button"
                aria-label="Settings"
                whileTap={{ scale: 0.92 }}
                onClick={onOpenSettings}
                className="flex h-11 w-10 items-center justify-center rounded-r-full text-[#F7EFEA]/85 transition-colors hover:text-[#F7EFEA]"
              >
                <MoreVertical className="h-[17px] w-[17px]" strokeWidth={1.9} />
              </motion.button>
            </div>
          ) : mobileTab === 'code' ? null : (
            <motion.button
              type="button"
              aria-label="Settings"
              whileTap={{ scale: 0.94 }}
              onClick={onOpenSettings}
              className="ember-glass ember-shadow-soft flex h-11 w-11 items-center justify-center rounded-full text-[#F7EFEA]/85 transition-colors hover:bg-white/[0.12] hover:text-[#F7EFEA]"
            >
              <Settings className="h-[18px] w-[18px]" strokeWidth={1.85} />
            </motion.button>
          )}
        </div>
      </motion.header>

      {/* Center Content Area (Desktop shows standard Ask view; Mobile switches across the 4 dock modes) */}
      <div
        className={`no-scrollbar mx-auto flex min-h-0 w-full max-w-[808px] flex-1 flex-col gap-3.5 overflow-y-auto pt-2 sm:gap-5 ${
          mobileTab === 'recents' || mobileTab === 'code' ? 'justify-between' : 'justify-center'
        }`}
      >
        {siteConfig.announcementEnabled && siteConfig.announcementText?.trim() && (
          <div className="mx-4 min-[375px]:mx-6 rounded-2xl border border-[var(--ember-orange)]/30 bg-[color-mix(in_srgb,var(--ember-orange)_10%,transparent)] px-4 py-2 text-center text-[12.5px] font-medium text-[var(--ember-text)]">
            {siteConfig.announcementText}
          </div>
        )}
        <AnimatePresence mode="wait" initial={false}>
          {mobileTab === 'chat' && (
            <motion.div
              key="tab-chat"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: EASE_EMBER }}
              className="flex flex-col gap-3.5 sm:gap-5"
            >
              <div className="px-4 min-[375px]:px-6 text-center">
                <h1
                  className="ember-headline mx-auto max-w-[330px] sm:max-w-[560px] text-center"
                  aria-label={siteConfig.homeHeadline}
                >
                  {headlineWords.map((word, index) => {
                    const isAccentWord =
                      headlineWords.length >= 3
                        ? index >= headlineWords.length - 2
                        : index === headlineWords.length - 1;
                    return (
                      <motion.span
                        key={`${word}-${index}`}
                        initial={{ opacity: 0, y: 16, scale: 0.96, filter: 'blur(10px)' }}
                        animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
                        transition={{
                          duration: 0.65,
                          delay: 0.14 + index * 0.09,
                          ease: EASE_EMBER,
                        }}
                        className={`inline-block mr-[0.24em] last:mr-0 ${
                          isAccentWord ? 'ember-headline-accent' : ''
                        }`}
                      >
                        {word}
                      </motion.span>
                    );
                  })}
                </h1>
              </div>
            </motion.div>
          )}

          {mobileTab === 'prompts' && (
            <motion.div
              key="tab-prompts"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: EASE_EMBER }}
              className="ember-hide-on-kb px-4 min-[375px]:px-6 space-y-3"
            >
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-[#F07A00]">
                  Prompt Library
                </p>
                <h2 className="text-[26px] font-medium leading-[1.1] tracking-[-0.025em] text-[#F7EFEA]">
                  Quick templates
                </h2>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {activeTemplates.map((item) => (
                  <motion.button
                    key={item.id}
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => handleCardTap(item.id, item.prompt)}
                    className="ember-glass ember-shadow-soft relative flex flex-col justify-between gap-2 overflow-hidden rounded-[22px] p-4 text-left transition-colors hover:border-white/[0.16] hover:bg-white/[0.08]"
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent"
                    />
                    <span className="text-[14px] font-medium text-[#F7EFEA]">{item.title}</span>
                    <span className="text-[11.5px] leading-snug text-[#F7EFEA]/55">{item.desc}</span>
                  </motion.button>
                ))}
              </div>
            </motion.div>
          )}

          {mobileTab === 'code' && (
            <motion.div
              key="tab-code"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: EASE_EMBER }}
              className="flex min-h-0 flex-1 flex-col"
            >
              <CodeWorkspace
                selectedModel={selectedModel}
                storedKeys={storedKeys}
                defaultModels={defaultModels}
                hasVerifiedKey={hasVerifiedKey}
                onOpenApiKeys={onOpenApiKeys}
              />
            </motion.div>
          )}

          {mobileTab === 'recents' && (
            <motion.div
              key="tab-recents"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: EASE_EMBER }}
              className="ember-hide-on-kb flex min-h-0 flex-1 flex-col pt-1"
            >
              {/* Bold Screen Title */}
              <div className="mb-2.5 flex items-center justify-between px-4 min-[375px]:px-6">
                <h2 className="text-[31px] font-semibold leading-[1.08] tracking-[-0.03em] text-[#F7EFEA]">
                  Recent Chats
                </h2>
              </div>

              {/* Optional Inline Search Bar */}
              {recentsSearchOpen && (
                <div className="px-4 min-[375px]:px-6">
                  <div className="ember-glass mb-2 flex min-h-[36px] items-center gap-2 rounded-full px-3">
                    <Search className="h-3.5 w-3.5 shrink-0 text-[#F7EFEA]/50" />
                    <input
                      autoFocus
                      type="text"
                      value={recentsQuery}
                      onChange={(e) => setRecentsQuery(e.target.value)}
                      placeholder="Filter chats and guides…"
                      aria-label="Filter recent chats"
                      className="min-w-0 flex-1 bg-transparent text-[13px] text-[#F7EFEA] placeholder:text-[#F7EFEA]/40 focus:outline-none"
                    />
                    {recentsQuery && (
                      <button
                        type="button"
                        aria-label="Clear filter"
                        onClick={() => setRecentsQuery('')}
                        className="text-[#F7EFEA]/55 hover:text-[#F7EFEA]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Scrollable Vertical Card Feed (padding inside scroll viewport prevents clipped card shadows + soft fade mask) */}
              <div
                onScroll={() => {
                  if (!recentsComposerCompact) setRecentsComposerCompact(true);
                }}
                className="no-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto px-4 min-[375px]:px-6 pt-1.5 pb-4 [mask-image:linear-gradient(to_bottom,transparent_0px,black_8px,black_calc(100%-12px),transparent_100%)]"
              >
                {/* Explore Banner Card */}
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setMobileTab('prompts')}
                  className="ember-shadow-soft flex min-h-[58px] w-full items-center justify-between gap-2.5 rounded-[22px] border border-white/[0.1] bg-[#160402]/88 px-3.5 py-2.5 text-left transition-colors hover:border-white/[0.18]"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-[#F7EFEA]/85">
                      <Sparkles className="h-4 w-4 text-[#F07A00]" strokeWidth={1.9} />
                    </span>
                    <span className="truncate text-[14.5px] font-medium text-[#F7EFEA]">
                      Explore templates
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {/* Miniature Branded Stacked Fan Cards */}
                    <div className="relative flex h-8 w-16 items-center justify-end pr-0.5" aria-hidden="true">
                      <img
                        src="/loga-ml-hero.jpg"
                        alt=""
                        className="h-7 w-10 -rotate-6 rounded-[7px] border border-white/[0.25] object-cover shadow-md"
                      />
                      <img
                        src="/loga-ml-hero.jpg"
                        alt=""
                        className="-ml-5 h-7 w-10 rotate-6 rounded-[7px] border border-white/[0.3] object-cover shadow-md"
                      />
                    </div>
                    <ChevronRight className="h-4 w-4 text-[#F7EFEA]/55" />
                  </div>
                </motion.button>

                {/* Featured Loga ML AI Hero Showcase Card (1st Image Visual) */}
                {!recentsQuery.trim() && (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.985 }}
                      onClick={() => setMobileTab('chat')}
                      className="ember-shadow-soft ember-glass group flex w-full flex-col rounded-[24px] p-3 text-left transition-colors hover:border-blue-500/30"
                    >
                      <div className="relative h-[156px] w-full overflow-hidden rounded-[18px] border border-[var(--ember-glass-border)]">
                        <img
                          src="/loga-ml-hero.jpg"
                          alt="Loga ML AI — Your Smart AI Assistant"
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                        />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#081229]/75 to-transparent" />
                      </div>
                    <div className="px-1.5 pt-3 pb-0.5">
                      <p className="truncate text-[16px] font-medium leading-tight tracking-[-0.015em] text-[#F7EFEA]">
                        Loga ML AI Studio
                      </p>
                      <p className="mt-1 text-[12.5px] text-[#F7EFEA]/55">
                        Chat · Create · Code · Explore
                      </p>
                    </div>
                  </motion.button>
                )}

                {filteredRecentThreads.length > 0 ? (
                  filteredRecentThreads.slice(0, 12).map((t) => {
                    const lastAssistant = [...t.messages].reverse().find((m) => m.role === 'assistant');
                    const firstUser = t.messages.find((m) => m.role === 'user');
                    const imageAttachment = t.messages
                      .flatMap((m) => m.attachments ?? [])
                      .find((a) => a.kind === 'image' && a.dataUrl);
                    const previewLines = (lastAssistant?.content || firstUser?.content || '')
                      .replace(/[#*`>_]/g, '')
                      .split(/\r?\n/)
                      .map((l) => l.trim())
                      .filter(Boolean)
                      .slice(0, 4);
                    const looksLikeCode = /```|const |function |import |SELECT /i.test(
                      lastAssistant?.content || '',
                    );

                    return (
                      <motion.button
                        key={t.id}
                        type="button"
                        whileTap={{ scale: 0.985 }}
                        onClick={() => onSelectThread(t)}
                        className="ember-shadow-soft group flex w-full flex-col rounded-[24px] border border-white/[0.09] bg-[#130302]/92 p-3 text-left transition-colors hover:border-white/[0.18]"
                      >
                        {/* Rich Two-Panel Editorial / Code Thumbnail Preview */}
                        <div className="relative h-[148px] w-full overflow-hidden rounded-[18px] border border-[var(--ember-glass-border)] bg-gradient-to-br from-blue-500/10 via-sky-400/10 to-indigo-500/10 p-2.5">
                          {imageAttachment?.dataUrl ? (
                            <img
                              src={imageAttachment.dataUrl}
                              alt={t.title}
                              className="absolute inset-0 h-full w-full object-cover"
                            />
                          ) : (
                            <div className="grid h-full grid-cols-12 gap-2">
                              {/* Left Mini Showcase Panel */}
                              <div className="relative col-span-5 flex flex-col justify-between overflow-hidden rounded-[12px] border border-blue-400/20 bg-gradient-to-br from-[#2563EB]/25 via-[#0EA5E9]/20 to-[#1E3A8A]/35 p-2.5">
                                <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-white/85 text-[#0B1736]">
                                  {looksLikeCode ? (
                                    <Code2 className="h-3.5 w-3.5 text-[var(--ember-orange)]" />
                                  ) : (
                                    <Sparkles className="h-3.5 w-3.5 text-[var(--ember-orange)]" />
                                  )}
                                </span>
                                <div>
                                  <span className="block text-[9px] font-semibold uppercase tracking-[0.08em] text-[#F7EFEA]/60">
                                    {looksLikeCode ? 'Code' : 'Thread'}
                                  </span>
                                  <span className="line-clamp-2 text-[11px] font-semibold leading-tight text-[#F7EFEA]">
                                    {t.title}
                                  </span>
                                </div>
                              </div>

                              {/* Right Mini Document / Excerpt Panel */}
                              <div className="col-span-7 flex flex-col justify-between overflow-hidden rounded-[12px] border border-white/[0.08] bg-white/[0.04] p-2.5">
                                <div className="flex items-center justify-between">
                                  <span className="h-1.5 w-10 rounded-full bg-[#F07A00]/70" />
                                  <span className="text-[9px] font-medium text-[#F7EFEA]/45">
                                    {t.messages.length} msgs
                                  </span>
                                </div>
                                <div className="space-y-1">
                                  {(previewLines.length > 0
                                    ? previewLines
                                    : ['Structured AI response & insights ready to continue.']
                                  )
                                    .slice(0, 3)
                                    .map((line, i) => (
                                      <p
                                        key={i}
                                        className="truncate text-[10.5px] leading-snug text-[#F7EFEA]/75"
                                      >
                                        {line}
                                      </p>
                                    ))}
                                </div>
                                <div className="flex gap-1 pt-0.5">
                                  <span className="h-1.5 w-8 rounded-full bg-white/[0.16]" />
                                  <span className="h-1.5 w-12 rounded-full bg-white/[0.1]" />
                                </div>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Card Title & Relative Timestamp */}
                        <div className="px-1.5 pt-3 pb-0.5">
                          <p className="truncate text-[16px] font-medium leading-tight tracking-[-0.015em] text-[#F7EFEA]">
                            {t.title}
                          </p>
                          <p className="mt-1 text-[12.5px] text-[#F7EFEA]/50">
                            {formatRelativeTime(t.updatedAt)} · {t.messages.length} msg
                            {t.messages.length === 1 ? '' : 's'}
                          </p>
                        </div>
                      </motion.button>
                    );
                  })
                ) : (
                  STARTER_ARTIFACT_CARDS.map((card, idx) => (
                    <motion.button
                      key={card.id}
                      type="button"
                      whileTap={{ scale: 0.985 }}
                      onClick={() => handleCardTap(card.id, card.prompt)}
                      className="ember-shadow-soft group flex w-full flex-col rounded-[24px] border border-white/[0.09] bg-[#130302]/92 p-3 text-left transition-colors hover:border-white/[0.18]"
                    >
                      <div className="relative h-[148px] w-full overflow-hidden rounded-[18px] border border-[var(--ember-glass-border)] bg-gradient-to-br from-blue-500/10 via-sky-400/10 to-indigo-500/10 p-2.5">
                        <div className="grid h-full grid-cols-12 gap-2">
                          <div
                            className={`col-span-5 flex flex-col justify-between rounded-[12px] border border-white/[0.12] p-2.5 ${
                              idx === 0
                                ? 'bg-gradient-to-br from-[#0284C7]/45 via-[#1E3A8A]/55 to-[#0B1120]'
                                : 'bg-gradient-to-br from-[#2563EB]/45 via-[#1D4ED8]/55 to-[#0B1120]'
                            }`}
                          >
                            <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-white/[0.16] text-[#F7EFEA]">
                              <Sparkles className="h-3.5 w-3.5" />
                            </span>
                            <div>
                              <span className="block text-[9px] font-semibold uppercase tracking-[0.08em] text-[#F7EFEA]/65">
                                Template
                              </span>
                              <span className="line-clamp-2 text-[11px] font-semibold leading-tight text-[#F7EFEA]">
                                {card.title}
                              </span>
                            </div>
                          </div>
                          <div className="col-span-7 flex flex-col justify-between rounded-[12px] border border-white/[0.08] bg-white/[0.04] p-2.5">
                            <span className="h-1.5 w-12 rounded-full bg-[#F07A00]/75" />
                            <p className="line-clamp-3 text-[10.5px] leading-snug text-[#F7EFEA]/75">
                              {card.excerpt}
                            </p>
                            <div className="flex gap-1">
                              <span className="h-1.5 w-8 rounded-full bg-white/[0.18]" />
                              <span className="h-1.5 w-10 rounded-full bg-white/[0.1]" />
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="px-1.5 pt-3 pb-0.5">
                        <p className="truncate text-[16px] font-medium leading-tight tracking-[-0.015em] text-[#F7EFEA]">
                          {card.title}
                        </p>
                        <p className="mt-1 text-[12.5px] text-[#F7EFEA]/50">{card.subtitle}</p>
                      </div>
                    </motion.button>
                  ))
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom Fixed Composer & Liquid Glass Dock (outside scroll box so popovers never clip) */}
      <div className="mx-auto flex w-full max-w-[808px] shrink-0 flex-col gap-3.5 md:gap-0">
        {/* Bottom Animated React Bits PromptBar */}
        {mobileTab !== 'code' && (
          <motion.div
            initial={{ opacity: 0, y: 36 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              type: 'spring',
              stiffness: 185,
              damping: 26,
              mass: 0.95,
              delay: 0.36,
            }}
            className="relative z-30 shrink-0 px-4 min-[375px]:px-6 pt-1"
          >
            <PromptBar
              variant="home"
              compact={mobileTab === 'recents' && recentsComposerCompact}
              onRequestExpand={() => setRecentsComposerCompact(false)}
              placeholder={
                mobileTab === 'recents'
                  ? 'Make a doc, guide, or chat…'
                  : siteConfig.homePlaceholder || 'Ask anything or describe your idea'
              }
              models={models}
              selectedModel={selectedModel}
              selectedModelId={selectedModelId}
              hasVerifiedKey={hasVerifiedKey}
              onSelectModel={onSelectModel}
              modelsLoading={modelsLoading}
              modelsError={modelsError}
              modelsErrorCode={modelsErrorCode}
              onRetryModels={onRetryModels}
              onOpenApiKeys={onOpenApiKeys}
              effort={effort}
              onSelectEffort={onSelectEffort}
              activeSources={activeSources}
              onToggleSource={onToggleSource}
              voiceAllowed={voiceAllowed}
              voiceDisabledReason={voiceDisabledReason}
              allowFileUploads={siteConfig.allowFileUploads}
              sttProvider={sttProvider}
              sttApiKey={sttApiKey}
              onSend={(text, meta) => onSubmitPrompt(text, meta)}
              onDictate={onOpenVoice}
              width={760}
              radius={22}
              maxRows={5}
              morphDuration={240}
              squash={0.12}
              tilt={8}
              pressScale={0.96}
              sparkColor={siteConfig.accentColor || '#2563EB'}
              sparkBoost={1}
            />
          </motion.div>
        )}

        {/* Mobile Draggable iOS Liquid Glass 4-Tab Pill Dock (hidden when keyboard opens or >= md desktop) */}
        <LiquidGlassDock
          value={mobileTab}
          onChange={(nextTab) => {
            setMobileTab(nextTab);
            if (nextTab === 'recents') {
              setRecentsComposerCompact(true);
            }
          }}
          className="ember-hide-on-kb md:hidden"
          items={[
            {
              id: 'chat',
              label: 'Chats',
              icon: (active) => (
                <svg viewBox="0 0 24 24" className="h-[19px] w-[19px]" fill="currentColor" aria-hidden="true">
                  <path
                    d="M10.5 4C6.36 4 3 6.86 3 10.4c0 1.47.58 2.83 1.56 3.92-.18.92-.68 1.98-.72 2.06a.45.45 0 0 0 .52.62c1.2-.28 2.22-.77 2.88-1.15.98.31 2.09.55 3.26.55 4.14 0 7.5-2.86 7.5-6.4S14.64 4 10.5 4Z"
                    opacity={active ? 1 : 0.72}
                  />
                  <path d="M17.2 10.6c2.2.72 3.8 2.48 3.8 4.6 0 1.07-.4 2.06-1.08 2.86.13.66.49 1.42.51 1.48a.35.35 0 0 1-.4.47c-.87-.2-1.6-.55-2.07-.83-.72.22-1.51.37-2.36.37-2.46 0-4.53-1.35-5.18-3.25.03 0 .06.01.08.01 4.1 0 7.45-2.55 7.7-5.71Z" />
                </svg>
              ),
            },
            {
              id: 'prompts',
              label: 'Prompts',
              icon: () => (
                <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <line x1="7" y1="5" x2="17" y2="5" />
                  <line x1="5.5" y1="8.5" x2="18.5" y2="8.5" />
                  <rect x="4" y="11.5" width="16" height="8" rx="2.5" />
                </svg>
              ),
            },
            {
              id: 'code',
              label: 'Code',
              icon: () => (
                <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="4" y="5" width="16" height="14" rx="3.5" />
                  <polyline points="9.5 10 7.5 12 9.5 14" />
                  <polyline points="14.5 10 16.5 12 14.5 14" />
                </svg>
              ),
            },
            {
              id: 'recents',
              label: 'Recents',
              icon: () => (
                <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="9.5" y="4.5" width="10" height="12.5" rx="2.5" transform="rotate(8 14.5 10.75)" />
                  <rect x="4.5" y="7" width="10" height="12.5" rx="2.5" fill="var(--ember-surface-bg, #FFFFFF)" />
                </svg>
              ),
            },
          ]}
        />
      </div>
    </motion.section>
  );
};
