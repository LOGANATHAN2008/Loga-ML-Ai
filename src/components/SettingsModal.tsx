import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  BarChart3,
  Bell,
  Blocks,
  CheckCircle2,
  Database,
  HelpCircle,
  Info,
  KeyRound,
  Mic,
  Palette,
  Search,
  ShieldCheck,
  Sparkles,
  User,
  ChevronRight,
  X,
} from 'lucide-react';
import {
  AccountProfile,
  ActiveSession,
  AppSettings,
  ChatErrorCode,
  ConversationThread,
  GeminiModelInfo,
  MemoryItem,
  ModelUsageEntry,
  ProviderId,
  SettingsSectionId,
  StoredProviderKey,
  TwoFactorConfig,
} from '../types/ember';
import { AccountSection } from './settings/AccountSection';
import { AppearanceSection } from './settings/AppearanceSection';
import { PersonalizationSection } from './settings/PersonalizationSection';
import { ApiKeysSection } from './settings/ApiKeysSection';
import { PluginsSection } from './settings/PluginsSection';
import { VoiceSection } from './settings/VoiceSection';
import { NotificationsSection } from './settings/NotificationsSection';
import { PrivacyDataSection } from './settings/PrivacyDataSection';
import { SecuritySection } from './settings/SecuritySection';
import { UsageSection } from './settings/UsageSection';
import { AboutSection } from './settings/AboutSection';
import { HelpSection } from './settings/HelpSection';
import { UserAvatar } from './UserAvatar';
import { CloudSyncStatus } from '../lib/cloudSync';

interface SettingsModalProps {
  open: boolean;
  initialSection?: SettingsSectionId;
  settings: AppSettings;
  profile: AccountProfile;
  memories: MemoryItem[];
  models: GeminiModelInfo[];
  hasDefaultServerKey?: boolean;
  allowByok?: boolean;
  storedKeys: Partial<Record<ProviderId, StoredProviderKey>>;
  threads: ConversationThread[];
  usage: ModelUsageEntry[];
  sessions: ActiveSession[];
  twoFactor: TwoFactorConfig;
  syncStatus?: CloudSyncStatus;
  onSyncNow?: () => Promise<void> | void;
  onCheckForUpdates?: () => Promise<void> | void;
  onUpdateSettings: (patch: Partial<AppSettings>, toast?: string) => void;
  onUpdateProfile: (next: AccountProfile) => Promise<void> | void;
  onAddMemory: (text: string) => Promise<void> | void;
  onDeleteMemory: (id: string) => Promise<void> | void;
  onClearMemories: () => Promise<void> | void;
  onVerifyProviderKey: (
    provider: ProviderId,
    rawKey: string,
  ) => Promise<{ ok: boolean; count?: number; error?: string; errorCode?: ChatErrorCode }>;
  onRefreshProviderModels: (provider: ProviderId) => Promise<void>;
  onRemoveProviderKey: (provider: ProviderId) => void;
  onLogout: () => void;
  onDeleteAccount: () => Promise<void> | void;
  onDeleteAllChats: () => Promise<void> | void;
  onClearAllLocalData: () => Promise<void> | void;
  onRevokeSession: (id: string) => Promise<void> | void;
  onSignOutAllDevices: () => Promise<void> | void;
  onSaveTwoFactor: (next: TwoFactorConfig) => Promise<void> | void;
  onResetUsage: () => Promise<void> | void;
  onClose: () => void;
}

const EASE_EMBER: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface SectionNavMeta {
  id: SettingsSectionId;
  label: string;
  subtitle: string;
  keywords: string;
  icon: React.FC<{ className?: string }>;
  badgeClass: string;
  group: 'account' | 'preferences' | 'intelligence' | 'privacy' | 'support';
}

const SECTIONS: SectionNavMeta[] = [
  {
    id: 'account',
    label: 'Account',
    subtitle: 'Photo, name, work, email, password',
    keywords: 'profile photo avatar call me email password logout delete',
    icon: User,
    badgeClass: 'bg-[#F07A00]/22 text-[#FF9E44]',
    group: 'account',
  },
  {
    id: 'appearance',
    label: 'Appearance',
    subtitle: 'Theme, font size, reduce motion',
    keywords: 'theme ember dark light font size reduce motion accessibility',
    icon: Palette,
    badgeClass: 'bg-amber-500/20 text-[#FFB35C]',
    group: 'preferences',
  },
  {
    id: 'personalization',
    label: 'Personalization',
    subtitle: 'Instructions, style, Tamil, memory',
    keywords: 'custom instructions response style language tamil memory recall',
    icon: Sparkles,
    badgeClass: 'bg-orange-500/20 text-[#FF8A3D]',
    group: 'preferences',
  },
  {
    id: 'api-keys',
    label: 'API Keys',
    subtitle: 'Providers, verify key, default model',
    keywords: 'gemini openai anthropic groq openrouter verify masked default model byok',
    icon: KeyRound,
    badgeClass: 'bg-[#F07A00]/24 text-[#FFA347]',
    group: 'intelligence',
  },
  {
    id: 'plugins',
    label: 'Plugins',
    subtitle: 'Weather, web reader, currency, math',
    keywords: 'plugins tools weather url web reader currency calculator wikipedia search',
    icon: Blocks,
    badgeClass: 'bg-sky-500/20 text-sky-400',
    group: 'intelligence',
  },
  {
    id: 'voice',
    label: 'Voice',
    subtitle: 'Voice choice, speed, input language',
    keywords: 'speech voice preview speed auto listen mic language tamil',
    icon: Mic,
    badgeClass: 'bg-rose-500/20 text-[#FF7B6E]',
    group: 'intelligence',
  },
  {
    id: 'notifications',
    label: 'Notifications',
    subtitle: 'Long reply alerts & permissions',
    keywords: 'notify notification permission alert background reply',
    icon: Bell,
    badgeClass: 'bg-red-500/20 text-[#FF7364]',
    group: 'intelligence',
  },
  {
    id: 'privacy',
    label: 'Privacy & data',
    subtitle: 'Export chats, delete data',
    keywords: 'export backup json delete all chats clear local storage data',
    icon: Database,
    badgeClass: 'bg-sky-500/18 text-sky-300',
    group: 'privacy',
  },
  {
    id: 'security',
    label: 'Security',
    subtitle: 'Sessions, sign out all, 2FA',
    keywords: 'active sessions devices sign out two step authenticator totp qr 2fa',
    icon: ShieldCheck,
    badgeClass: 'bg-emerald-500/18 text-emerald-300',
    group: 'privacy',
  },
  {
    id: 'usage',
    label: 'Usage',
    subtitle: 'Messages & tokens per model',
    keywords: 'tokens messages analytics stats count usage',
    icon: BarChart3,
    badgeClass: 'bg-violet-500/20 text-violet-300',
    group: 'privacy',
  },
  {
    id: 'about',
    label: 'About',
    subtitle: 'Loganathan M · Founder & app info',
    keywords: 'about founder loganathan m loga ml vellore dsu bangalore bca creator bio version',
    icon: Info,
    badgeClass: 'bg-blue-500/20 text-blue-500',
    group: 'support',
  },
  {
    id: 'help',
    label: 'Help',
    subtitle: 'Shortcuts, report bug, privacy, terms',
    keywords: 'keyboard shortcuts report problem privacy policy terms version',
    icon: HelpCircle,
    badgeClass: 'bg-white/[0.1] text-[#F7EFEA]/85',
    group: 'support',
  },
];

const MOBILE_GROUPS: Array<{ key: SectionNavMeta['group']; title: string }> = [
  { key: 'preferences', title: 'Preferences' },
  { key: 'intelligence', title: 'Models & Voice' },
  { key: 'privacy', title: 'Privacy & Security' },
  { key: 'support', title: 'About' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  initialSection = 'api-keys',
  settings,
  profile,
  memories,
  models,
  hasDefaultServerKey = false,
  allowByok = true,
  storedKeys,
  threads,
  usage,
  sessions,
  twoFactor,
  syncStatus,
  onSyncNow,
  onCheckForUpdates,
  onUpdateSettings,
  onUpdateProfile,
  onAddMemory,
  onDeleteMemory,
  onClearMemories,
  onVerifyProviderKey,
  onRefreshProviderModels,
  onRemoveProviderKey,
  onLogout,
  onDeleteAccount,
  onDeleteAllChats,
  onClearAllLocalData,
  onRevokeSession,
  onSignOutAllDevices,
  onSaveTwoFactor,
  onResetUsage,
  onClose,
}) => {
  const [activeSection, setActiveSection] = useState<SettingsSectionId>(initialSection);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const showSavedToast = useCallback((msg = 'Saved') => {
    setSavedToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setSavedToast(null);
    }, 1900);
  }, []);

  const handleSettingsChange = useCallback(
    (patch: Partial<AppSettings>, toast = 'Saved') => {
      onUpdateSettings(patch, toast);
      showSavedToast(toast);
    },
    [onUpdateSettings, showSavedToast],
  );

  useEffect(() => {
    if (open) {
      setActiveSection(initialSection);
      setMobileDetailOpen(false);
      setSearchQuery('');
    }
  }, [open, initialSection]);

  // Esc key: close detail view on mobile first, or close modal cleanly
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (window.innerWidth < 768 && mobileDetailOpen) {
          setMobileDetailOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, mobileDetailOpen, onClose]);

  const filteredSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return SECTIONS;
    return SECTIONS.filter(
      (s) =>
        s.label.toLowerCase().includes(q) ||
        s.subtitle.toLowerCase().includes(q) ||
        s.keywords.toLowerCase().includes(q),
    );
  }, [searchQuery]);

  const activeMeta = SECTIONS.find((s) => s.id === activeSection) ?? SECTIONS[0];
  const verifiedKeyCount = Object.values(storedKeys).filter((k) => Boolean(k?.verifiedAt)).length;
  const displayAccountName =
    profile.callMe?.trim() || profile.fullName?.trim() || 'Loga ML Ai';
  const displayAccountMeta =
    profile.email?.trim() || profile.workType?.trim() || 'Local workspace · Saved on device';

  const handleNavKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (filteredSections.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = filteredSections[(idx + 1) % filteredSections.length];
      setActiveSection(next.id);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev =
        filteredSections[(idx - 1 + filteredSections.length) % filteredSections.length];
      setActiveSection(prev.id);
    }
  };

  const renderSectionContent = () => {
    switch (activeSection) {
      case 'account':
        return (
          <AccountSection
            profile={profile}
            twoFactor={twoFactor}
            syncStatus={syncStatus}
            onSyncNow={onSyncNow}
            onUpdateProfile={onUpdateProfile}
            onLogout={() => {
              onLogout();
              onClose();
            }}
            onDeleteAccount={async () => {
              await onDeleteAccount();
              onClose();
            }}
            onShowSaved={showSavedToast}
          />
        );
      case 'appearance':
        return (
          <AppearanceSection
            settings={settings}
            onUpdateSettings={handleSettingsChange}
          />
        );
      case 'personalization':
        return (
          <PersonalizationSection
            settings={settings}
            memories={memories}
            onUpdateSettings={handleSettingsChange}
            onAddMemory={onAddMemory}
            onDeleteMemory={onDeleteMemory}
            onClearMemories={async () => {
              await onClearMemories();
              showSavedToast('Memories cleared');
            }}
            onShowSaved={showSavedToast}
          />
        );
      case 'api-keys':
        return (
          <ApiKeysSection
            settings={settings}
            models={models}
            hasDefaultServerKey={hasDefaultServerKey}
            allowByok={allowByok}
            storedKeys={storedKeys}
            onVerifyProviderKey={onVerifyProviderKey}
            onRefreshProviderModels={onRefreshProviderModels}
            onRemoveProviderKey={(p) => {
              onRemoveProviderKey(p);
              showSavedToast('API key removed');
            }}
            onUpdateSettings={handleSettingsChange}
          />
        );
      case 'plugins':
        return (
          <PluginsSection
            settings={settings}
            onUpdateSettings={handleSettingsChange}
          />
        );
      case 'voice':
        return (
          <VoiceSection
            settings={settings}
            onUpdateSettings={handleSettingsChange}
          />
        );
      case 'notifications':
        return (
          <NotificationsSection
            settings={settings}
            onUpdateSettings={handleSettingsChange}
            onShowSaved={showSavedToast}
          />
        );
      case 'privacy':
        return (
          <PrivacyDataSection
            threads={threads}
            memories={memories}
            usage={usage}
            settings={settings}
            onDeleteAllChats={onDeleteAllChats}
            onClearAllLocalData={async () => {
              await onClearAllLocalData();
              onClose();
            }}
            onShowSaved={showSavedToast}
          />
        );
      case 'security':
        return (
          <SecuritySection
            accountEmail={profile.email}
            sessions={sessions}
            twoFactor={twoFactor}
            onRevokeSession={onRevokeSession}
            onSignOutAllDevices={async () => {
              await onSignOutAllDevices();
              onClose();
            }}
            onSaveTwoFactor={onSaveTwoFactor}
            onShowSaved={showSavedToast}
          />
        );
      case 'usage':
        return (
          <UsageSection
            usage={usage}
            onResetUsage={onResetUsage}
            onShowSaved={showSavedToast}
          />
        );
      case 'about':
        return <AboutSection onCheckForUpdates={onCheckForUpdates} />;
      case 'help':
        return (
          <HelpSection
            settings={settings}
            verifiedProviders={Object.keys(storedKeys) as ProviderId[]}
            onShowSaved={showSavedToast}
          />
        );
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Loga ML Ai Settings"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: EASE_EMBER }}
          onClick={onClose}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#050000]/75 md:p-5 backdrop-blur-md"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.28, ease: EASE_EMBER }}
            onClick={(e) => e.stopPropagation()}
            className="ember-modal-surface relative flex h-dvh w-full flex-col overflow-hidden md:h-[min(700px,calc(100dvh-40px))] md:max-w-[880px] md:rounded-[28px] md:flex-row shadow-[0_28px_80px_rgba(0,0,0,0.85)]"
          >
            {/* Floating "Saved" Toast */}
            <AnimatePresence>
              {savedToast && (
                <motion.div
                  role="status"
                  initial={{ opacity: 0, y: 10, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.95 }}
                  transition={{ duration: 0.2, ease: EASE_EMBER }}
                  className="ember-on-accent pointer-events-none fixed bottom-6 right-6 md:absolute md:bottom-5 md:right-6 z-40 inline-flex items-center gap-1.5 rounded-full bg-[var(--ember-orange)] px-3.5 py-1.5 text-[12.5px] font-medium text-white shadow-lg"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{savedToast}</span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* LEFT COLUMN: Desktop Sidebar Menu (md+) / Native iOS Grouped Settings List (<md) */}
            <div
              className={`${
                mobileDetailOpen ? 'hidden md:flex' : 'flex'
              } h-full w-full flex-col bg-[var(--ember-canvas-bg)] md:w-[268px] md:shrink-0 md:border-r md:border-[var(--ember-glass-border)] md:bg-[var(--ember-sidebar-bg)] pt-[var(--safe-top)] pb-[var(--safe-bottom)]`}
            >
              {/* Top Bar + Search */}
              <div className="px-4 sm:px-5 md:px-4 pt-3.5 pb-3 md:border-b md:border-white/[0.08] space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="hidden md:flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-[9px] border border-white/[0.2] bg-white p-0.5">
                      <img
                        src="/loga-ml-mark.png"
                        alt="Loga ML Ai logo"
                        className="h-full w-full object-contain"
                      />
                    </div>
                    <div>
                      <h2 className="text-[28px] md:text-[17px] font-bold md:font-medium leading-tight tracking-[-0.03em] md:tracking-[-0.02em] text-[#F7EFEA]">
                        Settings
                      </h2>
                      <p className="hidden md:block text-[11px] text-[#F7EFEA]/50">
                        Loga ML Ai · Saved locally
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Close settings"
                    onClick={onClose}
                    className="ember-glass flex h-10 w-10 md:hidden items-center justify-center rounded-full text-[#F7EFEA]/85 hover:bg-white/[0.12]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="relative flex min-h-[42px] md:min-h-[40px] items-center rounded-[15px] md:rounded-[12px] border border-white/[0.1] bg-black/40 px-3.5 md:px-3 focus-within:border-[#F07A00]/65">
                  <Search className="h-4 w-4 md:h-3.5 md:w-3.5 shrink-0 text-[#F7EFEA]/45" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search settings…"
                    aria-label="Search settings"
                    className="ml-2.5 md:ml-2 w-full bg-transparent text-[14px] md:text-[13px] text-[#F7EFEA] placeholder:text-[#F7EFEA]/42 focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      aria-label="Clear settings search"
                      onClick={() => setSearchQuery('')}
                      className="text-[#F7EFEA]/55 hover:text-[#F7EFEA]"
                    >
                      <X className="h-4 w-4 md:h-3.5 md:w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Mobile Native iOS Grouped Settings Cards (< md) */}
              <nav
                aria-label="Settings sections"
                className="no-scrollbar flex-1 overflow-y-auto px-4 pb-6 pt-1 space-y-5 md:hidden"
              >
                {filteredSections.length === 0 ? (
                  <p className="px-3 py-10 text-center text-[13.5px] text-[#F7EFEA]/45">
                    No matching settings sections.
                  </p>
                ) : searchQuery.trim() ? (
                  <div className="ember-shadow-soft overflow-hidden rounded-[22px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] divide-y divide-[var(--ember-glass-border)]">
                    {filteredSections.map((sec) => {
                      const Icon = sec.icon;
                      return (
                        <motion.button
                          key={sec.id}
                          type="button"
                          whileTap={{ scale: 0.99 }}
                          onClick={() => {
                            setActiveSection(sec.id);
                            setMobileDetailOpen(true);
                          }}
                          className="flex min-h-[58px] w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left active:bg-white/[0.05]"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] ring-1 ring-white/[0.08] ${sec.badgeClass}`}
                            >
                              <Icon className="h-[17px] w-[17px]" />
                            </span>
                            <div className="min-w-0">
                              <span className="block truncate text-[14.5px] font-medium text-[#F7EFEA]">
                                {sec.label}
                              </span>
                              <span className="block truncate text-[12px] text-[#F7EFEA]/50">
                                {sec.subtitle}
                              </span>
                            </div>
                          </div>
                          <ChevronRight className="h-4 w-4 shrink-0 text-[#F7EFEA]/38" />
                        </motion.button>
                      );
                    })}
                  </div>
                ) : (
                  <>
                    {/* Profile Banner Card */}
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.985 }}
                      onClick={() => {
                        setActiveSection('account');
                        setMobileDetailOpen(true);
                      }}
                      className="ember-shadow-soft relative flex w-full items-center justify-between gap-3 overflow-hidden rounded-[24px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] p-3.5 text-left"
                    >
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent"
                      />
                      <div className="flex min-w-0 items-center gap-3">
                        <UserAvatar
                          src={profile.avatarDataUrl}
                          name={displayAccountName}
                          className="h-12 w-12 shadow-md"
                          fallbackTextClassName="text-[16px]"
                          fallbackMarkSrc="/loga-ml-mark.png"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-[16px] font-semibold tracking-[-0.015em] text-[var(--ember-text)]">
                              {displayAccountName}
                            </span>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                verifiedKeyCount > 0
                                  ? 'bg-[color-mix(in_srgb,var(--ember-orange)_14%,transparent)] text-[var(--ember-orange)]'
                                  : 'bg-[var(--ember-pill-bg)] text-[var(--ember-text-muted)]'
                              }`}
                            >
                              {verifiedKeyCount > 0
                                ? `${verifiedKeyCount} Key${verifiedKeyCount > 1 ? 's' : ''}`
                                : 'No Key'}
                            </span>
                          </div>
                          <span className="mt-0.5 block truncate text-[12.5px] text-[#F7EFEA]/55">
                            {displayAccountMeta}
                          </span>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[#F7EFEA]/40" />
                    </motion.button>

                    {/* Grouped iOS Frosted Sections */}
                    {MOBILE_GROUPS.map((grp) => {
                      const items = filteredSections.filter((s) => s.group === grp.key);
                      if (items.length === 0) return null;
                      return (
                        <div key={grp.key} className="space-y-1.5">
                          <p className="px-2 text-[11px] font-semibold uppercase tracking-[0.09em] text-[#F7EFEA]/45">
                            {grp.title}
                          </p>
                          <div className="ember-shadow-soft relative overflow-hidden rounded-[22px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] divide-y divide-[var(--ember-glass-border)]">
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent"
                            />
                            {items.map((sec) => {
                              const Icon = sec.icon;
                              const badge =
                                sec.id === 'api-keys'
                                  ? verifiedKeyCount > 0
                                    ? 'Active'
                                    : 'Setup'
                                  : sec.id === 'security' && twoFactor.enabled
                                    ? '2FA On'
                                    : null;
                              return (
                                <motion.button
                                  key={sec.id}
                                  type="button"
                                  whileTap={{ scale: 0.99 }}
                                  onClick={() => {
                                    setActiveSection(sec.id);
                                    setMobileDetailOpen(true);
                                  }}
                                  className="flex min-h-[56px] w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors active:bg-white/[0.05]"
                                >
                                  <div className="flex min-w-0 items-center gap-3">
                                    <span
                                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] ring-1 ring-white/[0.08] ${sec.badgeClass}`}
                                    >
                                      <Icon className="h-[17px] w-[17px]" />
                                    </span>
                                    <div className="min-w-0">
                                      <span className="block truncate text-[14.5px] font-medium text-[#F7EFEA]">
                                        {sec.label}
                                      </span>
                                      <span className="block truncate text-[11.5px] text-[#F7EFEA]/50">
                                        {sec.subtitle}
                                      </span>
                                    </div>
                                  </div>
                                  <div className="flex shrink-0 items-center gap-1.5">
                                    {badge && (
                                      <span
                                        className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                                          badge === 'Setup'
                                            ? 'bg-[#F07A00]/18 text-[#F07A00]'
                                            : 'bg-emerald-500/18 text-emerald-600'
                                        }`}
                                      >
                                        {badge}
                                      </span>
                                    )}
                                    <ChevronRight className="h-4 w-4 text-[#F7EFEA]/35" />
                                  </div>
                                </motion.button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </>
                )}
              </nav>

              {/* Desktop Sidebar Navigation Items (md+) */}
              <nav
                aria-label="Settings sections"
                className="no-scrollbar hidden md:block flex-1 space-y-1 overflow-y-auto p-2.5"
              >
                {filteredSections.length === 0 ? (
                  <p className="px-3 py-6 text-center text-xs text-[#F7EFEA]/45">
                    No matching settings sections.
                  </p>
                ) : (
                  filteredSections.map((sec, idx) => {
                    const active = sec.id === activeSection;
                    const Icon = sec.icon;
                    return (
                      <motion.button
                        key={sec.id}
                        type="button"
                        aria-current={active ? 'page' : undefined}
                        whileTap={{ scale: 0.985 }}
                        onKeyDown={(e) => handleNavKeyDown(e, idx)}
                        onClick={() => {
                          setActiveSection(sec.id);
                          setMobileDetailOpen(true);
                        }}
                        className={`flex min-h-[44px] w-full items-center justify-between gap-2.5 rounded-[14px] px-3 py-2 text-left transition-colors ${
                          active
                            ? 'bg-[color-mix(in_srgb,var(--ember-orange)_14%,transparent)] ring-1 ring-[var(--ember-orange)]/45'
                            : 'hover:bg-white/[0.06]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              active ? 'text-[var(--ember-orange)]' : 'text-[#F7EFEA]/60'
                            }`}
                          />
                          <span
                            className={`block truncate text-[13.5px] font-medium ${
                              active ? 'text-[#F7EFEA]' : 'text-[#F7EFEA]/85'
                            }`}
                          >
                            {sec.label}
                          </span>
                        </div>
                      </motion.button>
                    );
                  })
                )}
              </nav>
            </div>

            {/* RIGHT COLUMN: Section Content Pane (Desktop always visible; Mobile visible when mobileDetailOpen) */}
            <div
              className={`${
                mobileDetailOpen ? 'flex' : 'hidden md:flex'
              } h-full min-w-0 flex-1 flex-col bg-[var(--ember-canvas-bg)] md:bg-transparent pt-[var(--safe-top)] pb-[var(--safe-bottom)]`}
            >
              {/* Section Header */}
              <div className="flex items-center justify-between gap-3 border-b border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)]/90 md:bg-transparent px-4 sm:px-5 py-3.5 sm:py-4 backdrop-blur-xl md:backdrop-blur-none">
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    aria-label="Back to settings list"
                    onClick={() => setMobileDetailOpen(false)}
                    className="ember-glass inline-flex h-10 shrink-0 items-center gap-1 rounded-full px-3 text-[13px] font-medium text-[var(--ember-text)] md:hidden"
                  >
                    <ArrowLeft className="h-3.5 w-3.5 text-[var(--ember-orange)]" />
                    <span>Settings</span>
                  </button>
                  <div className="min-w-0">
                    <h3 className="truncate text-[17px] font-semibold md:font-medium tracking-[-0.015em] text-[#F7EFEA]">
                      {activeMeta.label}
                    </h3>
                    <p className="hidden md:block truncate text-[12px] text-[#F7EFEA]/50">
                      {activeMeta.subtitle}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  aria-label="Close settings"
                  onClick={onClose}
                  className="flex h-10 w-10 md:h-9 md:w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.08] md:bg-white/[0.06] text-[#F7EFEA]/80 hover:bg-white/[0.12] hover:text-[#F7EFEA]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Scrollable Section Body */}
              <div className="no-scrollbar flex-1 overflow-x-hidden overflow-y-auto px-4 sm:px-5 py-4 sm:py-5">
                <motion.div
                  key={`${activeSection}-${mobileDetailOpen ? 'm' : 'd'}`}
                  initial={{ opacity: 0, x: mobileDetailOpen ? 18 : 0, y: mobileDetailOpen ? 0 : 6 }}
                  animate={{ opacity: 1, x: 0, y: 0 }}
                  transition={{ duration: 0.24, ease: EASE_EMBER }}
                >
                  {renderSectionContent()}
                </motion.div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
