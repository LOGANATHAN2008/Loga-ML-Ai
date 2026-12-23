import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  ArrowLeft,
  Bot,
  Check,
  CheckCircle2,
  Cpu,
  ExternalLink,
  Eye,
  EyeOff,
  FileDown,
  FileSpreadsheet,
  FileText,
  KeyRound,
  LayoutGrid,
  Loader2,
  Lock,
  LogOut,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Shield,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import {
  AdminOverviewData,
  AdminUserRecord,
  AppUpdateConfig,
  FontSizeOption,
  GeminiModelInfo,
  LANGUAGE_OPTIONS,
  PROMPT_EFFORTS,
  PROVIDERS,
  PreferredLanguage,
  PromptEffort,
  ProviderId,
  RESPONSE_STYLES,
  ResponseStyle,
  SiteConfig,
  ThemeMode,
} from '../types/ember';
import {
  AdminAuthStatus,
  deleteAdminShare,
  deleteAdminUser,
  fetchAdminOverview,
  fetchAdminStatus,
  getStoredAdminToken,
  logoutAdminSession,
  resetAdminSiteConfig,
  saveAdminAppUpdate,
  saveAdminSiteConfig,
  updateAdminDefaultKey,
  updateAdminPasscode,
} from '../lib/adminApi';
import {
  exportUsersToExcel,
  exportUsersToPdf,
  exportUsersToWord,
  formatProviderLabel,
  formatShortDate,
} from '../lib/adminExports';
import { MoltenBackground } from './MoltenBackground';
import { SwitchToggle } from './SwitchToggle';
import { AdminLoginScreen } from './AdminLoginScreen';

interface AdminPanelProps {
  siteConfig: SiteConfig;
  defaultModels: GeminiModelInfo[];
  onSiteConfigUpdated: (next: SiteConfig) => void;
  onDefaultKeyChanged: () => Promise<void> | void;
  onOpenSharePreview: (shareId: string) => void;
  onExitAdmin: () => void;
}

type AdminTab = 'api-key' | 'users' | 'brand' | 'theme' | 'ai' | 'templates' | 'security';

const TABS: Array<{
  id: AdminTab;
  label: string;
  hint: string;
  group: 'CORE' | 'EXPERIENCE' | 'SECURITY';
  icon: React.FC<{ className?: string }>;
  badgeClass: string;
}> = [
  {
    id: 'api-key',
    label: 'Default API Key',
    hint: 'Shared key & model',
    group: 'CORE',
    icon: KeyRound,
    badgeClass: 'bg-[#F07A00]/20 text-[#FFA347] ring-[#F07A00]/30',
  },
  {
    id: 'users',
    label: 'All Users',
    hint: 'Directory & exports',
    group: 'CORE',
    icon: Users,
    badgeClass: 'bg-cyan-500/20 text-cyan-300 ring-cyan-400/25',
  },
  {
    id: 'brand',
    label: 'Brand & Copy',
    hint: 'Name, logo & text',
    group: 'CORE',
    icon: Sparkles,
    badgeClass: 'bg-amber-500/20 text-amber-300 ring-amber-400/25',
  },
  {
    id: 'theme',
    label: 'Colors & Theme',
    hint: 'Palette & bubbles',
    group: 'EXPERIENCE',
    icon: Palette,
    badgeClass: 'bg-sky-500/20 text-sky-300 ring-sky-400/25',
  },
  {
    id: 'ai',
    label: 'AI & Limits',
    hint: 'Prompt & token caps',
    group: 'EXPERIENCE',
    icon: Bot,
    badgeClass: 'bg-violet-500/20 text-violet-300 ring-violet-400/25',
  },
  {
    id: 'templates',
    label: 'Prompt Cards',
    hint: 'Home quick starters',
    group: 'EXPERIENCE',
    icon: LayoutGrid,
    badgeClass: 'bg-emerald-500/20 text-emerald-300 ring-emerald-400/25',
  },
  {
    id: 'security',
    label: 'Features & Admin',
    hint: 'Toggles, shares & PIN',
    group: 'SECURITY',
    icon: Shield,
    badgeClass: 'bg-rose-500/20 text-rose-300 ring-rose-400/25',
  },
];

const EASE_STUDIO: [number, number, number, number] = [0.22, 1, 0.36, 1];

const COLOR_PRESETS = [
  { name: 'Molten Ember', accent: '#F07A00', secondary: '#D93A00', glow: '#7A0600' },
  { name: 'Cosmic Cobalt', accent: '#38BDF8', secondary: '#2563EB', glow: '#0C4A6E' },
  { name: 'Emerald Matrix', accent: '#10B981', secondary: '#059669', glow: '#064E3B' },
  { name: 'Royal Amethyst', accent: '#A855F7', secondary: '#7C3AED', glow: '#4C1D95' },
  { name: 'Crimson Gold', accent: '#F59E0B', secondary: '#DC2626', glow: '#7F1D1D' },
  { name: 'Rose Neon', accent: '#FB7185', secondary: '#E11D48', glow: '#881337' },
];

async function resizeLogoDataUrl(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ''));
    r.onerror = () => reject(new Error('Failed to read image file'));
    r.readAsDataURL(file);
  });
  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const size = 180;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.clearRect(0, 0, size, size);
      const scale = Math.min(size / img.width, size / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  siteConfig,
  defaultModels,
  onSiteConfigUpdated,
  onDefaultKeyChanged,
  onOpenSharePreview,
  onExitAdmin,
}) => {
  const [token, setToken] = useState<string>(() => getStoredAdminToken());
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [adminStatus, setAdminStatus] = useState<AdminAuthStatus>({
    authenticated: false,
    hasCustomPasscode: false,
    hasBiometricRegistered: false,
    registeredCredentialIds: [],
  });
  const [, setHasCustomPasscode] = useState(false);

  const [tab, setTab] = useState<AdminTab>('api-key');
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [draft, setDraft] = useState<SiteConfig>(siteConfig);
  const [savingConfig, setSavingConfig] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Default API Key editor state
  const [keyProvider, setKeyProvider] = useState<ProviderId>('groq');
  const [newApiKey, setNewApiKey] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [selectedDefModel, setSelectedDefModel] = useState('');
  const [liveProviderModels, setLiveProviderModels] = useState<GeminiModelInfo[]>(defaultModels);
  const [keyBusy, setKeyBusy] = useState(false);

  // Admin Passcode change state
  const [currPass, setCurrPass] = useState('');
  const [nextPass, setNextPass] = useState('');
  const [passBusy, setPassBusy] = useState(false);
  const [updateDraft, setUpdateDraft] = useState<AppUpdateConfig>({
    enabled: false,
    versionName: '1.0.4',
    versionCode: 5,
    title: 'New Update',
    notes: 'Cloud chat sync, direct share link opening, notification chat routing, and smoother performance.',
    highlights: [
      'Same chat history across website and Android app',
      'Shared links open directly inside Loga ML Ai',
      'Notification taps jump straight to that chat',
    ],
    apkUrl: '',
    mandatory: false,
    publishedAt: 0,
  });
  const [savingUpdate, setSavingUpdate] = useState(false);

  // All Users directory filters & state
  const [userSearch, setUserSearch] = useState('');
  const [userProviderFilter, setUserProviderFilter] = useState<
    'all' | AdminUserRecord['providerId']
  >('all');
  const [usersRefreshing, setUsersRefreshing] = useState(false);

  const logoFileRef = useRef<HTMLInputElement | null>(null);

  const hasUnsavedDraft = useMemo(
    () =>
      overview?.siteConfig
        ? JSON.stringify(draft) !== JSON.stringify(overview.siteConfig)
        : false,
    [draft, overview?.siteConfig],
  );

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((curr) => (curr === msg ? null : curr)), 2600);
  }, []);

  const loadOverview = useCallback(
    async (activeToken: string) => {
      const data = await fetchAdminOverview(activeToken);
      setOverview(data);
      setDraft(data.siteConfig);
      if (data.appUpdate) setUpdateDraft(data.appUpdate);
      setHasCustomPasscode(data.hasCustomPasscode);
      if (data.defaultKeyStatus.provider) {
        setKeyProvider(data.defaultKeyStatus.provider);
      }
      if (data.defaultKeyStatus.defaultModel) {
        setSelectedDefModel(data.defaultKeyStatus.defaultModel);
      }
    },
    [],
  );

  useEffect(() => {
    setLiveProviderModels(defaultModels);
  }, [defaultModels]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const status = await fetchAdminStatus(token);
      if (cancelled) return;
      setAdminStatus(status);
      setHasCustomPasscode(status.hasCustomPasscode);
      if (status.authenticated && token) {
        try {
          await loadOverview(token);
          if (!cancelled) setAuthenticated(true);
        } catch {
          if (!cancelled) setAuthenticated(false);
        }
      } else {
        setAuthenticated(false);
      }
      if (!cancelled) setCheckingAuth(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [loadOverview, token]);

  const handleAdminAuthenticated = async (
    nextToken: string,
    customPassFlag: boolean,
  ) => {
    setToken(nextToken);
    setHasCustomPasscode(customPassFlag);
    await loadOverview(nextToken);
    setAuthenticated(true);
  };

  const handleLogoutAdmin = async () => {
    await logoutAdminSession(token);
    setToken('');
    setAuthenticated(false);
    setOverview(null);
  };

  const handleSaveConfig = async (patchToSave: SiteConfig = draft, message = 'All customizations saved!') => {
    setErrorBanner(null);
    setSavingConfig(true);
    try {
      const saved = await saveAdminSiteConfig(token, patchToSave);
      setDraft(saved);
      onSiteConfigUpdated(saved);
      setOverview((prev) => (prev ? { ...prev, siteConfig: saved } : prev));
      showToast(message);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleVerifyAndSaveDefaultKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    setKeyBusy(true);
    try {
      const res = await updateAdminDefaultKey(token, {
        action: 'verify-save',
        provider: keyProvider,
        apiKey: newApiKey,
        defaultModel: selectedDefModel || undefined,
      });
      setOverview(res.overview);
      if (res.models) {
        setLiveProviderModels(res.models);
      }
      if (res.overview.defaultKeyStatus.defaultModel) {
        setSelectedDefModel(res.overview.defaultKeyStatus.defaultModel);
      }
      setNewApiKey('');
      await onDefaultKeyChanged();
      showToast(`Default ${keyProvider.toUpperCase()} API key verified and activated!`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Key verification failed.');
    } finally {
      setKeyBusy(false);
    }
  };

  const handleUpdateDefaultModelOnly = async (modelRawOrNamespaced: string) => {
    const cleanRaw = modelRawOrNamespaced.includes(':')
      ? modelRawOrNamespaced.split(':').slice(1).join(':')
      : modelRawOrNamespaced;
    setSelectedDefModel(cleanRaw);
    setErrorBanner(null);
    setKeyBusy(true);
    try {
      const res = await updateAdminDefaultKey(token, {
        action: 'update-model',
        defaultModel: cleanRaw,
      });
      setOverview(res.overview);
      await onDefaultKeyChanged();
      showToast(`Default model updated to ${cleanRaw}`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Could not update default model.');
    } finally {
      setKeyBusy(false);
    }
  };

  const handleDisableOrResetKey = async (action: 'disable' | 'reset-env') => {
    setErrorBanner(null);
    setKeyBusy(true);
    try {
      const res = await updateAdminDefaultKey(token, { action });
      setOverview(res.overview);
      await onDefaultKeyChanged();
      showToast(
        action === 'disable'
          ? 'Server default key disabled (BYOK only).'
          : 'Restored default key from .env.',
      );
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setKeyBusy(false);
    }
  };

  const handleChangePasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    setPassBusy(true);
    try {
      await updateAdminPasscode(token, currPass, nextPass);
      setCurrPass('');
      setNextPass('');
      setHasCustomPasscode(true);
      showToast('Admin passcode updated!');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Could not update passcode.');
    } finally {
      setPassBusy(false);
    }
  };

  const handleResetAllSiteConfig = async () => {
    setErrorBanner(null);
    setSavingConfig(true);
    try {
      const resetCfg = await resetAdminSiteConfig(token);
      setDraft(resetCfg);
      onSiteConfigUpdated(resetCfg);
      showToast('Site customizations restored to defaults.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Reset failed.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleDeleteShare = async (shareId: string) => {
    setErrorBanner(null);
    try {
      await deleteAdminShare(token, shareId);
      setOverview((prev) =>
        prev
          ? { ...prev, shares: prev.shares.filter((s) => s.shareId !== shareId) }
          : prev,
      );
      showToast('Shared link deleted.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to delete share.');
    }
  };

  const allUsers = useMemo(() => overview?.users ?? [], [overview?.users]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return allUsers.filter((u) => {
      if (userProviderFilter !== 'all' && u.providerId !== userProviderFilter) return false;
      if (!q) return true;
      return (
        (u.fullName || '').toLowerCase().includes(q) ||
        (u.callMe || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.workType || '').toLowerCase().includes(q) ||
        (u.uid || '').toLowerCase().includes(q)
      );
    });
  }, [allUsers, userProviderFilter, userSearch]);

  const handleRefreshUsers = async () => {
    if (!token) return;
    setUsersRefreshing(true);
    try {
      await loadOverview(token);
      showToast('User directory refreshed');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Could not refresh users.');
    } finally {
      setUsersRefreshing(false);
    }
  };

  const handleDeleteUser = async (uid: string) => {
    setErrorBanner(null);
    try {
      await deleteAdminUser(token, uid);
      setOverview((prev) =>
        prev
          ? { ...prev, users: (prev.users ?? []).filter((u) => u.uid !== uid) }
          : prev,
      );
      showToast('User removed from directory.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to remove user.');
    }
  };

  const handleLogoFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const resized = await resizeLogoDataUrl(file);
    setDraft((prev) => ({ ...prev, logoUrl: resized }));
    e.target.value = '';
  };

  if (checkingAuth) {
    return (
      <div className="relative flex min-h-dvh w-full items-center justify-center bg-[var(--ember-canvas-bg)]">
        <MoltenBackground mode="home" theme={siteConfig.defaultTheme} />
        <Loader2 className="relative z-10 h-7 w-7 animate-spin text-[var(--ember-orange)]" />
      </div>
    );
  }

  if (!authenticated) {
    return (
      <AdminLoginScreen
        siteConfig={siteConfig}
        adminStatus={adminStatus}
        onAuthenticated={handleAdminAuthenticated}
        onExitAdmin={onExitAdmin}
      />
    );
  }

  const keyStatus = overview?.defaultKeyStatus;

  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-[var(--ember-canvas-bg)]">
      <MoltenBackground mode="chat" theme={draft.defaultTheme} />

      {/* Frosted Theme-Aware Command Header */}
      <header className="relative z-20 shrink-0 border-b border-[var(--ember-glass-border)] bg-[var(--ember-glass-bg)] backdrop-blur-2xl ember-shadow-soft">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-12 bottom-0 h-px bg-gradient-to-r from-transparent via-[var(--ember-orange)]/40 to-transparent"
        />
        <div className="mx-auto flex w-full max-w-[1220px] items-center justify-between gap-3 px-4 sm:px-6 pt-[calc(var(--safe-top)+12px)] pb-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              aria-label="Back to App"
              onClick={onExitAdmin}
              className="flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-[var(--ember-glass-border)] bg-[var(--ember-pill-bg)] px-3.5 text-[12.5px] font-medium text-[var(--ember-text)] transition-colors hover:brightness-95"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">App</span>
            </motion.button>

            <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white p-1 ring-2 ring-[var(--ember-orange)]/40 shadow-[0_4px_16px_rgba(37,99,235,0.22)]">
              <img
                src={draft.logoUrl || '/loga-ml-mark.png'}
                alt={draft.appName}
                className="h-full w-full object-contain"
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-[16px] sm:text-[18px] font-semibold tracking-[-0.02em] text-[var(--ember-text)]">
                  {draft.appName}
                </h1>
                <span className="hidden sm:inline-flex items-center rounded-full border border-[var(--ember-orange)]/35 bg-[color-mix(in_srgb,var(--ember-orange)_12%,transparent)] px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ember-orange)]">
                  Admin Studio
                </span>
              </div>
              <p className="truncate text-[11.5px] text-[var(--ember-text-muted)]">
                Live Branding · Colors · Default API Key · Users &amp; Exports
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span
              className={`hidden md:inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] font-medium ${
                hasUnsavedDraft
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-600'
                  : 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  hasUnsavedDraft
                    ? 'bg-amber-500 animate-pulse'
                    : 'bg-emerald-500 shadow-[0_0_8px_#10b981]'
                }`}
              />
              {hasUnsavedDraft ? 'Unsaved changes' : 'Live & Synced'}
            </span>

            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              disabled={savingConfig}
              onClick={() => void handleSaveConfig(draft)}
              className="ember-on-accent inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold text-white shadow-[0_6px_22px_rgba(37,99,235,0.3)] transition-brightness hover:brightness-110 disabled:opacity-60"
              style={{
                background:
                  'linear-gradient(135deg, var(--ember-orange, #2563EB) 0%, var(--ember-core, #0EA5E9) 100%)',
              }}
            >
              {savingConfig ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>
                Save<span className="hidden sm:inline"> Changes</span>
              </span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              aria-label="Lock Admin Session"
              title="Lock Admin Session"
              onClick={() => void handleLogoutAdmin()}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-rose-500/25 bg-rose-500/10 text-rose-600 transition-colors hover:bg-rose-500/20"
            >
              <LogOut className="h-4 w-4" />
            </motion.button>
          </div>
        </div>
      </header>

      {/* Floating Toast & Error Notifications */}
      {(toastMsg || errorBanner) && (
        <div className="relative z-20 mx-auto w-full max-w-[1220px] px-4 sm:px-6 pt-3">
          {toastMsg && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center gap-2 rounded-2xl border border-emerald-400/35 bg-emerald-950/75 px-4 py-2.5 text-[13px] font-medium text-emerald-200 shadow-lg backdrop-blur-xl"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>{toastMsg}</span>
            </motion.div>
          )}
          {errorBanner && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              role="alert"
              className="mt-1 rounded-2xl border border-[#FF7B54]/40 bg-[#2C0802]/90 px-4 py-2.5 text-[13px] text-[#FFB89F] shadow-lg backdrop-blur-xl"
            >
              {errorBanner}
            </motion.div>
          )}
        </div>
      )}

      {/* Main Content Layout: Desktop Frosted Sidebar Card + Mobile Pill Bar + Glass Workspace */}
      <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-[1220px] flex-1 flex-col lg:flex-row gap-4 sm:gap-5 px-4 sm:px-6 py-4">
        {/* Mobile Horizontal Pills */}
        <nav className="no-scrollbar flex lg:hidden shrink-0 gap-1.5 overflow-x-auto pb-1">
          {TABS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex min-h-[42px] shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-[12.5px] font-medium transition-all ${
                  active
                    ? 'border-[var(--ember-orange)] bg-[color-mix(in_srgb,var(--ember-orange)_16%,transparent)] text-[var(--ember-text)] shadow-sm'
                    : 'border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] text-[var(--ember-text-muted)] hover:brightness-95'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[var(--ember-orange)]' : 'text-[var(--ember-text-muted)]'}`} />
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Desktop Frosted Left Navigation Rail */}
        <aside className="hidden lg:flex w-[268px] shrink-0 flex-col justify-between rounded-[26px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] p-3 backdrop-blur-2xl ember-shadow-deep">
          <div className="space-y-4 overflow-y-auto no-scrollbar pr-0.5">
            {(['CORE', 'EXPERIENCE', 'SECURITY'] as const).map((groupName) => (
              <div key={groupName} className="space-y-1">
                <p className="px-3 pt-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#F7EFEA]/40">
                  {groupName}
                </p>
                {TABS.filter((t) => t.group === groupName).map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className={`relative flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 text-left transition-colors ${
                        active ? 'text-[var(--ember-text)]' : 'text-[var(--ember-text-muted)] hover:bg-white/[0.04] hover:text-[var(--ember-text)]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="admin-active-nav"
                          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                          className="absolute inset-0 rounded-2xl border border-[var(--ember-orange)]/45 bg-[color-mix(in_srgb,var(--ember-orange)_12%,transparent)] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                        />
                      )}
                      <span
                        className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ring-1 ${item.badgeClass}`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="relative z-10 min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-semibold leading-tight">
                          {item.label}
                        </span>
                        <span className="mt-0.5 block truncate text-[11px] text-[#F7EFEA]/48">
                          {item.hint}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          {/* Runtime System Health Mini Footer */}
          <div className="mt-3 rounded-2xl border border-white/[0.08] bg-black/45 p-3">
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#F7EFEA]/80">
                <Activity className="h-3.5 w-3.5 text-emerald-400" />
                Runtime Status
              </span>
              <span className="font-semibold text-emerald-300">Online</span>
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] text-[#F7EFEA]/50">
              <span>Users: {allUsers.length} · Shares: {overview?.shares.length ?? 0}</span>
              <span>
                Uptime: {overview ? `${Math.max(1, Math.round(overview.serverUptimeSec / 60))}m` : '—'}
              </span>
            </div>
          </div>
        </aside>

        {/* Right Liquid-Glass Workspace Panel */}
        <div className="no-scrollbar relative min-h-0 flex-1 overflow-y-auto rounded-[28px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] p-5 pb-[calc(var(--safe-bottom)+24px)] sm:p-7 backdrop-blur-2xl ember-shadow-deep">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-12 top-0 h-px bg-gradient-to-r from-transparent via-[var(--ember-orange)]/45 to-transparent"
          />
          <AnimatePresence mode="wait">
          {/* TAB 1B: ALL USERS & EXPORTS */}
          {tab === 'users' && (
            <motion.div
              key="admin-tab-users"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: EASE_STUDIO }}
              className="space-y-5"
            >
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
                <div>
                  <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[#F7EFEA]">
                    All Registered Users
                  </h2>
                  <p className="mt-1 text-[13px] text-[#F7EFEA]/60">
                    View all accounts &amp; guests synced with {draft.appName}, and download reports in PDF, Excel (.xlsx), or Word (.doc).
                  </p>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-auto">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-500/30 bg-blue-500/12 px-3 py-1 text-[12px] font-semibold text-blue-600">
                    <Users className="h-3.5 w-3.5" />
                    <span>{allUsers.length} User{allUsers.length === 1 ? '' : 's'}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleRefreshUsers()}
                    disabled={usersRefreshing}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[var(--ember-glass-border)] bg-[var(--ember-pill-bg)] px-3 text-[12px] font-medium text-[var(--ember-text)] hover:brightness-95 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${usersRefreshing ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                </div>
              </div>

              {/* KPI Cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-[18px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-elevated)] p-3.5">
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--ember-text-muted)]">
                    Total Users
                  </p>
                  <p className="mt-1 text-[22px] font-bold text-[var(--ember-text)]">{allUsers.length}</p>
                </div>
                <div className="rounded-[18px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-elevated)] p-3.5">
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--ember-text-muted)]">
                    Signed-In
                  </p>
                  <p className="mt-1 text-[22px] font-bold text-blue-600">
                    {allUsers.filter((u) => u.providerId !== 'anonymous').length}
                  </p>
                </div>
                <div className="rounded-[18px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-elevated)] p-3.5">
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--ember-text-muted)]">
                    Guests
                  </p>
                  <p className="mt-1 text-[22px] font-bold text-amber-600">
                    {allUsers.filter((u) => u.providerId === 'anonymous').length}
                  </p>
                </div>
                <div className="rounded-[18px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-elevated)] p-3.5">
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--ember-text-muted)]">
                    Total Messages
                  </p>
                  <p className="mt-1 text-[22px] font-bold text-emerald-600">
                    {allUsers.reduce((sum, u) => sum + (u.messageCount || 0), 0)}
                  </p>
                </div>
              </div>

              {/* Search, Filter & Download Bar */}
              <div className="rounded-[22px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-elevated)] p-4 space-y-3.5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  {/* Search input */}
                  <div className="relative flex min-h-[42px] flex-1 items-center rounded-xl border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] px-3 focus-within:border-blue-500">
                    <Search className="h-4 w-4 shrink-0 text-[var(--ember-text-muted)]" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search by name, email, role, or ID…"
                      aria-label="Search users"
                      className="ml-2.5 w-full bg-transparent text-[13px] text-[var(--ember-text)] placeholder:text-[var(--ember-text-muted)] focus:outline-none"
                    />
                  </div>

                  {/* Export / Download Format Buttons */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        exportUsersToPdf(filteredUsers, draft.appName);
                        showToast(`Downloaded PDF (${filteredUsers.length} user${filteredUsers.length === 1 ? '' : 's'})`);
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-[12.5px] font-semibold text-white shadow-sm transition-all hover:bg-rose-700"
                    >
                      <FileDown className="h-4 w-4" />
                      <span>Download PDF</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        exportUsersToExcel(filteredUsers, draft.appName);
                        showToast(`Downloaded Excel (.xlsx) (${filteredUsers.length} user${filteredUsers.length === 1 ? '' : 's'})`);
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-[12.5px] font-semibold text-white shadow-sm transition-all hover:bg-emerald-700"
                    >
                      <FileSpreadsheet className="h-4 w-4" />
                      <span>Excel (.xlsx)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        exportUsersToWord(filteredUsers, draft.appName);
                        showToast(`Downloaded Word (.doc) (${filteredUsers.length} user${filteredUsers.length === 1 ? '' : 's'})`);
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 text-[12.5px] font-semibold text-white shadow-sm transition-all hover:bg-blue-700"
                    >
                      <FileText className="h-4 w-4" />
                      <span>Word (.doc)</span>
                    </button>
                  </div>
                </div>

                {/* Auth provider filters */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ['all', 'All'],
                      ['google.com', 'Google'],
                      ['password', 'Email'],
                      ['biometric', 'Biometric'],
                      ['anonymous', 'Guest'],
                    ] as const
                  ).map(([key, label]) => {
                    const active = userProviderFilter === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setUserProviderFilter(key)}
                        className={`rounded-full px-3 py-1 text-[11.5px] font-medium transition-colors ${
                          active
                            ? 'bg-blue-600 text-white shadow-sm'
                            : 'bg-[var(--ember-surface-bg)] text-[var(--ember-text-muted)] ring-1 ring-[var(--ember-glass-border)] hover:text-[var(--ember-text)]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Users List: Empty / Desktop Table / Mobile Cards */}
              {filteredUsers.length === 0 ? (
                <div className="rounded-[22px] border border-white/[0.08] bg-white/[0.02] px-5 py-10 text-center">
                  <Users className="mx-auto h-8 w-8 text-[#F7EFEA]/35" />
                  <p className="mt-2.5 text-[14px] font-medium text-[#F7EFEA]/85">
                    {allUsers.length === 0 ? 'No users recorded yet' : 'No matching users'}
                  </p>
                  <p className="mt-1 text-[12px] text-[#F7EFEA]/50">
                    {allUsers.length === 0
                      ? 'Users appear here automatically as soon as someone signs in or uses the app.'
                      : 'Try clearing the search query or switching the provider filter.'}
                  </p>
                </div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto rounded-[22px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)]">
                    <table className="w-full border-collapse text-left text-[12.5px]">
                      <thead>
                        <tr className="border-b border-[var(--ember-glass-border)] bg-[var(--ember-surface-elevated)] text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ember-text-muted)]">
                          <th className="px-3.5 py-3">#</th>
                          <th className="px-3.5 py-3">User</th>
                          <th className="px-3.5 py-3">Email</th>
                          <th className="px-3.5 py-3 text-center">Age</th>
                          <th className="px-3.5 py-3">Sign-In</th>
                          <th className="px-3.5 py-3 text-center">Chats / Msgs</th>
                          <th className="px-3.5 py-3">Last Active</th>
                          <th className="px-3.5 py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--ember-glass-border)]">
                        {filteredUsers.map((u, idx) => (
                          <tr key={u.uid} className="hover:bg-[var(--ember-surface-elevated)]/70 transition-colors">
                            <td className="px-3.5 py-3 text-[var(--ember-text-muted)]">{idx + 1}</td>
                            <td className="px-3.5 py-3">
                              <div className="font-semibold text-[var(--ember-text)]">
                                {u.fullName || 'User'}
                              </div>
                              {(u.callMe || u.workType) && (
                                <div className="text-[11px] text-[var(--ember-text-muted)]">
                                  {[u.callMe, u.workType].filter(Boolean).join(' · ')}
                                </div>
                              )}
                            </td>
                            <td className="px-3.5 py-3 text-[var(--ember-text)]">
                              {u.email || '—'}
                            </td>
                            <td className="px-3.5 py-3 text-center text-[var(--ember-text)]">
                              {u.age ?? '—'}
                            </td>
                            <td className="px-3.5 py-3">
                              <span className="inline-flex items-center rounded-full border border-blue-500/30 bg-blue-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-blue-600">
                                {formatProviderLabel(u.providerId)}
                              </span>
                            </td>
                            <td className="px-3.5 py-3 text-center text-[var(--ember-text)]">
                              {u.chatCount || 0} / {u.messageCount || 0}
                            </td>
                            <td className="px-3.5 py-3 text-[var(--ember-text-muted)] whitespace-nowrap">
                              {formatShortDate(u.lastActiveAt || u.lastLoginAt)}
                            </td>
                            <td className="px-3.5 py-3 text-right">
                              <button
                                type="button"
                                aria-label={`Remove ${u.fullName || u.email}`}
                                onClick={() => void handleDeleteUser(u.uid)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-rose-500 hover:bg-rose-500/15"
                                title="Remove from directory"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Stacked Cards */}
                  <div className="space-y-2.5 md:hidden">
                    {filteredUsers.map((u, idx) => (
                      <div
                        key={u.uid}
                        className="rounded-[20px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-elevated)] p-3.5 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-[14px] font-semibold text-[var(--ember-text)]">
                              #{idx + 1} · {u.fullName || 'User'}
                            </p>
                            <p className="truncate text-[12px] text-[var(--ember-text-muted)]">
                              {u.email || '—'}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="rounded-full border border-blue-500/30 bg-blue-500/12 px-2.5 py-0.5 text-[10.5px] font-semibold text-blue-600">
                              {formatProviderLabel(u.providerId)}
                            </span>
                            <button
                              type="button"
                              aria-label={`Remove ${u.fullName || u.email}`}
                              onClick={() => void handleDeleteUser(u.uid)}
                              className="flex h-8 w-8 items-center justify-center rounded-full text-rose-500 hover:bg-rose-500/15"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-[var(--ember-text-muted)]">
                          <span>Age: {u.age ?? '—'}</span>
                          <span>Chats: {u.chatCount || 0}</span>
                          <span>Msgs: {u.messageCount || 0}</span>
                          <span>Active: {formatShortDate(u.lastActiveAt || u.lastLoginAt)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </motion.div>
          )}

          {/* TAB 1: DEFAULT API KEY */}
          {tab === 'api-key' && (
            <motion.div
              key="admin-tab-api"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: EASE_STUDIO }}
              className="space-y-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.07] pb-4">
                <div>
                  <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[#F7EFEA]">
                    Server Default API Key &amp; Model
                  </h2>
                  <p className="mt-1 text-[13px] text-[#F7EFEA]/60">
                    Replace the shared server API key or default model live with zero downtime. Keys stay strictly server-side.
                  </p>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center gap-1.5 self-start rounded-full border px-3 py-1 text-[11.5px] font-medium ${
                    keyStatus?.enabled
                      ? 'border-emerald-400/30 bg-emerald-500/12 text-emerald-300'
                      : 'border-white/[0.1] bg-white/[0.05] text-[#F7EFEA]/65'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      keyStatus?.enabled ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-[#F7EFEA]/40'
                    }`}
                  />
                  {keyStatus?.enabled ? 'Shared Key Active' : 'BYOK Only Mode'}
                </span>
              </div>

              {/* Premium KPI Cards */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-[20px] border border-white/[0.09] bg-white/[0.03] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
                  <div className="flex items-center justify-between">
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-[#F7EFEA]/50">
                      Active Source
                    </p>
                    <Lock className="h-3.5 w-3.5 text-[#F07A00]" />
                  </div>
                  <p className="mt-2 text-[15px] font-semibold text-[#F7EFEA]">
                    {keyStatus?.source === 'admin'
                      ? 'Admin Custom Key'
                      : keyStatus?.source === 'env'
                        ? '.env Environment Key'
                        : 'Disabled (BYOK Only)'}
                  </p>
                </div>
                <div className="rounded-[20px] border border-white/[0.09] bg-white/[0.03] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
                  <div className="flex items-center justify-between">
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-[#F7EFEA]/50">
                      Provider &amp; Masked Key
                    </p>
                    <KeyRound className="h-3.5 w-3.5 text-[#F07A00]" />
                  </div>
                  <p className="mt-2 truncate font-mono text-[13.5px] font-semibold text-[#FFB266]">
                    {keyStatus?.enabled && keyStatus.provider
                      ? `${keyStatus.provider.toUpperCase()} · ${keyStatus.maskedKey}`
                      : 'No active default key'}
                  </p>
                </div>
                <div className="rounded-[20px] border border-white/[0.09] bg-white/[0.03] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
                  <div className="flex items-center justify-between">
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-[#F7EFEA]/50">
                      Active Default Model
                    </p>
                    <Cpu className="h-3.5 w-3.5 text-emerald-400" />
                  </div>
                  <p className="mt-2 truncate text-[14px] font-semibold text-[#F7EFEA]">
                    {keyStatus?.defaultModel || 'Not set'}
                  </p>
                </div>
              </div>

              {/* Change Default API Key Form */}
              <form
                onSubmit={handleVerifyAndSaveDefaultKey}
                className="space-y-4 rounded-[22px] border border-white/[0.1] bg-black/38 p-4 sm:p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[15px] font-semibold text-[#F7EFEA]">
                    Change / Replace Default API Key
                  </h3>
                  <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-0.5 text-[11px] text-[#F7EFEA]/60">
                    Verified live before saving
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {PROVIDERS.map((p) => {
                    const active = keyProvider === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setKeyProvider(p.id)}
                        className={`min-h-[38px] rounded-full px-4 text-[12.5px] font-medium transition-all ${
                          active
                            ? 'bg-gradient-to-r from-[#F07A00] to-[#FF9436] text-[#050000] font-semibold shadow-[0_4px_14px_rgba(240,122,0,0.3)]'
                            : 'border border-white/[0.1] bg-white/[0.04] text-[#F7EFEA]/80 hover:bg-white/[0.1]'
                        }`}
                      >
                        {p.name}
                      </button>
                    );
                  })}
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#F7EFEA]/75">
                    New {PROVIDERS.find((p) => p.id === keyProvider)?.name} API Key
                  </label>
                  <div className="mt-1.5 flex items-center rounded-[16px] border border-white/[0.12] bg-[#070101]/80 px-3.5 transition-colors focus-within:border-[#F07A00] focus-within:ring-2 focus-within:ring-[#F07A00]/20">
                    <input
                      type={showApiKey ? 'text' : 'password'}
                      value={newApiKey}
                      onChange={(e) => setNewApiKey(e.target.value)}
                      placeholder={PROVIDERS.find((p) => p.id === keyProvider)?.placeholder || 'Paste API key…'}
                      className="min-h-[44px] flex-1 bg-transparent text-[13.5px] text-[#F7EFEA] placeholder:text-[#F7EFEA]/35 focus:outline-none"
                    />
                    <button
                      type="button"
                      aria-label="Toggle API key visibility"
                      onClick={() => setShowApiKey((v) => !v)}
                      className="text-[#F7EFEA]/55 hover:text-[#F7EFEA]"
                    >
                      {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="submit"
                    disabled={keyBusy || !newApiKey.trim()}
                    className={`inline-flex min-h-[42px] items-center gap-2 rounded-full px-5 text-[13px] font-semibold transition-all ${
                      newApiKey.trim()
                        ? 'bg-gradient-to-r from-[#F07A00] to-[#FF9436] text-[#050000] shadow-[0_6px_20px_rgba(240,122,0,0.3)] hover:brightness-110'
                        : 'border border-white/[0.1] bg-white/[0.06] text-[#F7EFEA]/45 cursor-not-allowed'
                    }`}
                  >
                    {keyBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Check className="h-4 w-4" />
                    )}
                    <span>Verify &amp; Save Default Key</span>
                  </button>

                  {keyStatus?.envAvailable && keyStatus.source !== 'env' && (
                    <button
                      type="button"
                      disabled={keyBusy}
                      onClick={() => void handleDisableOrResetKey('reset-env')}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.06] px-4 text-[12.5px] font-medium text-[#F7EFEA]/85 hover:bg-white/[0.12]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Use .env Key ({keyStatus.envProvider})</span>
                    </button>
                  )}

                  {keyStatus?.enabled && (
                    <button
                      type="button"
                      disabled={keyBusy}
                      onClick={() => void handleDisableOrResetKey('disable')}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#FF7B54]/30 bg-[#D93A00]/14 px-4 text-[12.5px] font-medium text-[#FF9B82] hover:bg-[#D93A00]/25"
                    >
                      <span>Turn Off Default Key</span>
                    </button>
                  )}
                </div>
              </form>

              {/* Default Model Picker */}
              {keyStatus?.enabled && liveProviderModels.length > 0 && (
                <div className="rounded-[22px] border border-white/[0.1] bg-black/38 p-4 sm:p-5 space-y-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
                  <label
                    htmlFor="admin-default-model-select"
                    className="block text-[14px] font-semibold text-[#F7EFEA]"
                  >
                    Default Chat Model
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <select
                      id="admin-default-model-select"
                      value={selectedDefModel}
                      onChange={(e) => setSelectedDefModel(e.target.value)}
                      className="min-h-[44px] flex-1 rounded-[16px] border border-white/[0.12] bg-[#070101]/90 px-3.5 text-[13.5px] text-[#F7EFEA] focus:border-[#F07A00] focus:outline-none"
                    >
                      {liveProviderModels.map((m) => {
                        const raw = m.rawId || (m.id.includes(':') ? m.id.split(':').slice(1).join(':') : m.id);
                        return (
                          <option key={m.id} value={raw}>
                            {m.displayName} ({raw})
                          </option>
                        );
                      })}
                    </select>
                    <button
                      type="button"
                      disabled={keyBusy || !selectedDefModel}
                      onClick={() => void handleUpdateDefaultModelOnly(selectedDefModel)}
                      className="min-h-[44px] rounded-full border border-white/[0.12] bg-white/[0.08] px-5 text-[13px] font-semibold text-[#F7EFEA] transition-colors hover:bg-white/[0.16] disabled:opacity-50"
                    >
                      Set Default Model
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {/* TAB 2: BRAND & COPY */}
          {tab === 'brand' && (
            <motion.div
              key="admin-tab-brand"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: EASE_STUDIO }}
              className="space-y-5"
            >
              <div>
                <h2 className="text-[19px] font-semibold text-[#F7EFEA]">
                  Branding, Logo &amp; Copy Customization
                </h2>
                <p className="mt-1 text-[13px] text-[#F7EFEA]/60">
                  Customize the app name, logo, creator attribution, headings, placeholders, and announcement bar everywhere.
                </p>
              </div>

              {/* Logo Upload + URL */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 rounded-[20px] border border-white/[0.09] bg-black/40 p-4">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/95 p-1.5 ring-2 ring-[#F07A00]/45">
                  <img
                    src={draft.logoUrl || '/loga-ml-mark.png'}
                    alt="Logo preview"
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-2 w-full">
                  <div className="flex flex-wrap gap-2">
                    <input
                      ref={logoFileRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleLogoFilePick(e)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => logoFileRef.current?.click()}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#F07A00] px-3.5 text-[12.5px] font-semibold text-[#050000]"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>Upload Logo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, logoUrl: '/loga-ml-mark.png' }))}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-white/[0.07] px-3.5 text-[12.5px] text-[#F7EFEA]/85 hover:bg-white/[0.12]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Reset Default</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    value={draft.logoUrl}
                    onChange={(e) => setDraft((p) => ({ ...p, logoUrl: e.target.value }))}
                    placeholder="/loga-ml-mark.png or https://..."
                    className="w-full rounded-xl border border-white/[0.1] bg-black/50 px-3 py-2 text-[12.5px] text-[#F7EFEA]"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <FieldInput
                  label="App / Website Name"
                  value={draft.appName}
                  onChange={(v) => setDraft((p) => ({ ...p, appName: v }))}
                />
                <FieldInput
                  label="Creator / Owner Name"
                  value={draft.creatorName}
                  onChange={(v) => setDraft((p) => ({ ...p, creatorName: v }))}
                />
                <FieldInput
                  label="Home Greeting"
                  value={draft.homeGreeting}
                  onChange={(v) => setDraft((p) => ({ ...p, homeGreeting: v }))}
                />
                <FieldInput
                  label="Home Headline"
                  value={draft.homeHeadline}
                  onChange={(v) => setDraft((p) => ({ ...p, homeHeadline: v }))}
                />
                <FieldInput
                  label="Home Input Placeholder"
                  value={draft.homePlaceholder}
                  onChange={(v) => setDraft((p) => ({ ...p, homePlaceholder: v }))}
                />
                <FieldInput
                  label="Chat Input Placeholder"
                  value={draft.chatPlaceholder}
                  onChange={(v) => setDraft((p) => ({ ...p, chatPlaceholder: v }))}
                />
                <FieldInput
                  label="Working / Thinking Label"
                  value={draft.workingLabel}
                  onChange={(v) => setDraft((p) => ({ ...p, workingLabel: v }))}
                />
              </div>

              {/* Announcement Banner */}
              <div className="rounded-[20px] border border-white/[0.09] bg-black/40 p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[14px] font-semibold text-[#F7EFEA]">
                      Global Announcement Banner
                    </p>
                    <p className="text-[12px] text-[#F7EFEA]/55">
                      Show a top notice bar to all users on Home &amp; Chat screens.
                    </p>
                  </div>
                  <SwitchToggle
                    checked={draft.announcementEnabled}
                    onChange={(v) => setDraft((p) => ({ ...p, announcementEnabled: v }))}
                    ariaLabel="Toggle announcement banner"
                  />
                </div>
                <input
                  type="text"
                  value={draft.announcementText}
                  onChange={(e) => setDraft((p) => ({ ...p, announcementText: e.target.value }))}
                  placeholder="e.g. New Share Chat & Exam PDF Engine is now live!"
                  className="w-full rounded-xl border border-white/[0.1] bg-black/50 px-3.5 py-2.5 text-[13px] text-[#F7EFEA]"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={() => void handleSaveConfig(draft, 'Brand & copy saved!')}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#F07A00] px-5 text-[13px] font-semibold text-[#050000]"
                >
                  <Save className="h-4 w-4" />
                  <span>Save Brand Settings</span>
                </button>
              </div>
            </motion.div>
          )}

          {/* TAB 3: COLORS & THEME */}
          {tab === 'theme' && (
            <motion.div
              key="admin-tab-theme"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: EASE_STUDIO }}
              className="space-y-6"
            >
              {/* Live Brand + Color + Bubble Preview Card */}
              <div
                className="relative overflow-hidden rounded-[22px] border border-white/[0.12] p-4 sm:p-5"
                style={{
                  background: `radial-gradient(circle at top right, ${draft.glowColor}55 0%, rgba(12,3,2,0.92) 70%)`,
                }}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-white/95 p-1">
                      <img
                        src={draft.logoUrl || '/loga-ml-mark.png'}
                        alt=""
                        className="h-full w-full object-contain"
                      />
                    </div>
                    <div>
                      <p className="text-[13px] font-semibold text-[#F7EFEA]">{draft.appName}</p>
                      <p className="text-[11px] text-[#F7EFEA]/55">{draft.homeGreeting}</p>
                    </div>
                  </div>
                  <div
                    className={`rounded-2xl rounded-br-sm px-3.5 py-2 text-[12px] font-medium ${
                      draft.userBubbleStyle === 'glass'
                        ? 'border border-white/15 bg-white/[0.08] text-[#F7EFEA]'
                        : draft.userBubbleStyle === 'solid'
                          ? 'text-[#050000]'
                          : 'text-[#F7EFEA]'
                    }`}
                    style={
                      draft.userBubbleStyle === 'glass'
                        ? undefined
                        : draft.userBubbleStyle === 'solid'
                          ? { backgroundColor: draft.accentColor }
                          : {
                              background: `linear-gradient(135deg, ${draft.accentColor} 0%, ${draft.accentSecondary} 100%)`,
                            }
                    }
                  >
                    Live bubble preview
                  </div>
                </div>
              </div>
              <div>
                <h2 className="text-[19px] font-semibold text-[#F7EFEA]">
                  Colors, Palette &amp; Bubble Style
                </h2>
                <p className="mt-1 text-[13px] text-[#F7EFEA]/60">
                  Pick a signature color preset or set custom hex colors for accents, glows, default theme, and chat bubbles.
                </p>
              </div>

              <div>
                <p className="mb-2.5 text-[12.5px] font-medium text-[#F7EFEA]/75">
                  One-Click Color Presets
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {COLOR_PRESETS.map((preset) => {
                    const active =
                      draft.accentColor.toLowerCase() === preset.accent.toLowerCase();
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() =>
                          setDraft((p) => ({
                            ...p,
                            accentColor: preset.accent,
                            accentSecondary: preset.secondary,
                            glowColor: preset.glow,
                          }))
                        }
                        className={`flex items-center gap-2.5 rounded-2xl border p-3 text-left transition-colors ${
                          active
                            ? 'border-[#F07A00] bg-white/[0.09]'
                            : 'border-white/[0.08] bg-black/40 hover:bg-white/[0.06]'
                        }`}
                      >
                        <span
                          className="h-6 w-6 shrink-0 rounded-full ring-1 ring-white/30"
                          style={{
                            background: `linear-gradient(135deg, ${preset.accent}, ${preset.secondary})`,
                          }}
                        />
                        <span className="truncate text-[12.5px] font-medium text-[#F7EFEA]">
                          {preset.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <ColorField
                  label="Primary Accent"
                  value={draft.accentColor}
                  onChange={(v) => setDraft((p) => ({ ...p, accentColor: v }))}
                />
                <ColorField
                  label="Secondary Accent"
                  value={draft.accentSecondary}
                  onChange={(v) => setDraft((p) => ({ ...p, accentSecondary: v }))}
                />
                <ColorField
                  label="Ambient Glow"
                  value={draft.glowColor}
                  onChange={(v) => setDraft((p) => ({ ...p, glowColor: v }))}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#F7EFEA]/75">
                    Default Theme Mode
                  </label>
                  <select
                    value={draft.defaultTheme}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, defaultTheme: e.target.value as ThemeMode }))
                    }
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/[0.12] bg-black/55 px-3 text-[13px] text-[#F7EFEA]"
                  >
                    <option value="ember">Ember (Molten)</option>
                    <option value="dark">Obsidian Dark</option>
                    <option value="light">Warm Light</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#F7EFEA]/75">
                    Default Font Size
                  </label>
                  <select
                    value={draft.defaultFontSize}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        defaultFontSize: e.target.value as FontSizeOption,
                      }))
                    }
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/[0.12] bg-black/55 px-3 text-[13px] text-[#F7EFEA]"
                  >
                    <option value="small">Small</option>
                    <option value="medium">Medium</option>
                    <option value="large">Large</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#F7EFEA]/75">
                    User Bubble Style
                  </label>
                  <select
                    value={draft.userBubbleStyle}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        userBubbleStyle: e.target.value as SiteConfig['userBubbleStyle'],
                      }))
                    }
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/[0.12] bg-black/55 px-3 text-[13px] text-[#F7EFEA]"
                  >
                    <option value="gradient">Molten Gradient</option>
                    <option value="glass">Translucent Glass</option>
                    <option value="solid">Solid Accent</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={() => void handleSaveConfig(draft, 'Theme & colors saved!')}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#F07A00] px-5 text-[13px] font-semibold text-[#050000]"
                >
                  <Save className="h-4 w-4" />
                  <span>Apply Theme</span>
                </button>
              </div>
            </motion.div>
          )}

          {/* TAB 4: AI & LIMITS */}
          {tab === 'ai' && (
            <motion.div
              key="admin-tab-ai"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: EASE_STUDIO }}
              className="space-y-5"
            >
              <div>
                <h2 className="text-[19px] font-semibold text-[#F7EFEA]">
                  AI Behavior, Global System Prompt &amp; Limits
                </h2>
                <p className="mt-1 text-[13px] text-[#F7EFEA]/60">
                  Configure global system instructions applied to all chats, default reasoning effort, PDF reading limit, and max output tokens.
                </p>
              </div>

              <div>
                <label className="block text-[12.5px] font-medium text-[#F7EFEA]/80">
                  Global Admin System Prompt (Optional)
                </label>
                <textarea
                  rows={5}
                  value={draft.globalSystemPrompt}
                  onChange={(e) => setDraft((p) => ({ ...p, globalSystemPrompt: e.target.value }))}
                  placeholder="Add domain instructions, brand tone rules, or tutoring style applied to every conversation…"
                  className="mt-1.5 w-full rounded-2xl border border-white/[0.12] bg-black/50 p-3.5 text-[13.5px] text-[#F7EFEA] placeholder:text-[#F7EFEA]/35 focus:border-[#F07A00] focus:outline-none"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#F7EFEA]/75">
                    Default Response Style
                  </label>
                  <select
                    value={draft.defaultResponseStyle}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        defaultResponseStyle: e.target.value as ResponseStyle,
                      }))
                    }
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/[0.12] bg-black/55 px-3 text-[13px] text-[#F7EFEA]"
                  >
                    {RESPONSE_STYLES.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#F7EFEA]/75">
                    Default Effort
                  </label>
                  <select
                    value={draft.defaultEffort}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, defaultEffort: e.target.value as PromptEffort }))
                    }
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/[0.12] bg-black/55 px-3 text-[13px] text-[#F7EFEA]"
                  >
                    {PROMPT_EFFORTS.map((eff) => (
                      <option key={eff} value={eff}>
                        {eff}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#F7EFEA]/75">
                    Default Language
                  </label>
                  <select
                    value={draft.defaultLanguage}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        defaultLanguage: e.target.value as PreferredLanguage,
                      }))
                    }
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/[0.12] bg-black/55 px-3 text-[13px] text-[#F7EFEA]"
                  >
                    {LANGUAGE_OPTIONS.map((lang) => (
                      <option key={lang.id} value={lang.id}>
                        {lang.nativeLabel}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-4">
                  <div className="flex justify-between text-[12.5px]">
                    <span className="font-medium text-[#F7EFEA]">Max PDF Characters Read</span>
                    <span className="font-semibold text-[#F07A00]">
                      {draft.maxPdfChars.toLocaleString()}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={20000}
                    max={120000}
                    step={5000}
                    value={draft.maxPdfChars}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, maxPdfChars: Number(e.target.value) }))
                    }
                    className="mt-3 w-full accent-[#F07A00]"
                  />
                </div>

                <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-4">
                  <div className="flex justify-between text-[12.5px]">
                    <span className="font-medium text-[#F7EFEA]">Max Output Tokens</span>
                    <span className="font-semibold text-[#F07A00]">
                      {draft.maxOutputTokens.toLocaleString()}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1024}
                    max={16384}
                    step={1024}
                    value={draft.maxOutputTokens}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, maxOutputTokens: Number(e.target.value) }))
                    }
                    className="mt-3 w-full accent-[#F07A00]"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={() => void handleSaveConfig(draft, 'AI instructions & limits saved!')}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#F07A00] px-5 text-[13px] font-semibold text-[#050000]"
                >
                  <Save className="h-4 w-4" />
                  <span>Save AI Config</span>
                </button>
              </div>
            </motion.div>
          )}

          {/* TAB 5: PROMPT CARDS */}
          {tab === 'templates' && (
            <motion.div
              key="admin-tab-templates"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: EASE_STUDIO }}
              className="space-y-5"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-[19px] font-semibold text-[#F7EFEA]">
                    Custom Prompt Library Cards
                  </h2>
                  <p className="mt-1 text-[13px] text-[#F7EFEA]/60">
                    Add, edit, or delete quick-action prompt templates displayed on the Home screen.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      promptLibrary: [
                        ...p.promptLibrary,
                        {
                          id: `tpl-${Date.now()}`,
                          title: 'New template',
                          desc: 'Short description',
                          prompt: 'Write a clear, helpful guide about: ',
                        },
                      ],
                    }))
                  }
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full bg-[#F07A00] px-4 text-[12.5px] font-semibold text-[#050000]"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add Card</span>
                </button>
              </div>

              <div className="space-y-3">
                {draft.promptLibrary.map((item, idx) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-white/[0.1] bg-black/45 p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[#F07A00]">
                        Template #{idx + 1}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${item.title}`}
                        onClick={() =>
                          setDraft((p) => ({
                            ...p,
                            promptLibrary: p.promptLibrary.filter((c) => c.id !== item.id),
                          }))
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-full text-[#FF9B82] hover:bg-[#D93A00]/20"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <input
                        type="text"
                        value={item.title}
                        placeholder="Card title"
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            promptLibrary: p.promptLibrary.map((c) =>
                              c.id === item.id ? { ...c, title: e.target.value } : c,
                            ),
                          }))
                        }
                        className="rounded-xl border border-white/[0.1] bg-black/55 px-3 py-2 text-[13px] text-[#F7EFEA]"
                      />
                      <input
                        type="text"
                        value={item.desc}
                        placeholder="Short description"
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            promptLibrary: p.promptLibrary.map((c) =>
                              c.id === item.id ? { ...c, desc: e.target.value } : c,
                            ),
                          }))
                        }
                        className="rounded-xl border border-white/[0.1] bg-black/55 px-3 py-2 text-[13px] text-[#F7EFEA]"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={item.prompt}
                      placeholder="Prompt text sent when tapped"
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          promptLibrary: p.promptLibrary.map((c) =>
                            c.id === item.id ? { ...c, prompt: e.target.value } : c,
                          ),
                        }))
                      }
                      className="w-full rounded-xl border border-white/[0.1] bg-black/55 p-3 text-[12.5px] text-[#F7EFEA]"
                    />
                  </div>
                ))}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={() => void handleSaveConfig(draft, 'Prompt cards saved!')}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#F07A00] px-5 text-[13px] font-semibold text-[#050000]"
                >
                  <Save className="h-4 w-4" />
                  <span>Save Prompt Cards</span>
                </button>
              </div>
            </motion.div>
          )}

          {/* TAB 6: FEATURES, SHARES & SECURITY */}
          {tab === 'security' && (
            <motion.div
              key="admin-tab-security"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: EASE_STUDIO }}
              className="space-y-6"
            >
              <div>
                <h2 className="text-[19px] font-semibold text-[#F7EFEA]">
                  Feature Controls, Shared Chats &amp; Admin Security
                </h2>
                <p className="mt-1 text-[13px] text-[#F7EFEA]/60">
                  Enable or disable capabilities globally, moderate shared chat links, and manage your admin passcode.
                </p>
              </div>

              {/* Feature Toggles */}
              <div className="grid gap-2.5 sm:grid-cols-2">
                {(
                  [
                    ['allowGuestLogin', 'Allow Guest Login', 'Visitors can enter without signing up'],
                    ['allowBiometricLogin', 'Allow Biometric Fingerprint', 'Fingerprint passkey quick sign-in'],
                    ['allowVoiceMode', 'Allow Voice Chat Mode', 'Live microphone orb & spoken replies'],
                    ['allowFileUploads', 'Allow Photos, PDFs & Files', 'Attach documents and images in chat'],
                    ['allowChatSharing', 'Allow Chat Sharing', 'Users can create /share/ links'],
                    ['allowByok', 'Allow BYOK Keys', 'Users can verify their own API keys'],
                    ['maintenanceMode', 'Maintenance Mode', 'Show maintenance screen to non-admin users'],
                  ] as Array<[keyof SiteConfig, string, string]>
                ).map(([key, label, hint]) => (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-black/40 p-3.5"
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-[#F7EFEA]">{label}</p>
                      <p className="text-[11.5px] text-[#F7EFEA]/50">{hint}</p>
                    </div>
                    <SwitchToggle
                      checked={Boolean(draft[key])}
                      onChange={(v) => setDraft((p) => ({ ...p, [key]: v }))}
                      ariaLabel={label}
                    />
                  </div>
                ))}
              </div>

              {draft.maintenanceMode && (
                <div>
                  <label className="block text-[12px] font-medium text-[#F7EFEA]/75">
                    Maintenance Message
                  </label>
                  <input
                    type="text"
                    value={draft.maintenanceMessage}
                    onChange={(e) => setDraft((p) => ({ ...p, maintenanceMessage: e.target.value }))}
                    className="mt-1.5 w-full rounded-xl border border-[#FF7B54]/40 bg-black/50 px-3.5 py-2.5 text-[13px] text-[#F7EFEA]"
                  />
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={() => void handleSaveConfig(draft, 'Feature switches saved!')}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#F07A00] px-5 text-[13px] font-semibold text-[#050000]"
                >
                  <Save className="h-4 w-4" />
                  <span>Save Feature Settings</span>
                </button>
              </div>

              {/* Shared Links Moderation */}
              <div className="rounded-[22px] border border-white/[0.1] bg-black/40 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-[14.5px] font-semibold text-[#F7EFEA]">
                    Active Shared Chats ({overview?.shares.length ?? 0})
                  </h3>
                  <Sliders className="h-4 w-4 text-[#F07A00]" />
                </div>
                {!overview || overview.shares.length === 0 ? (
                  <p className="text-[12.5px] text-[#F7EFEA]/50">No public shared chats right now.</p>
                ) : (
                  <div className="max-h-[210px] space-y-2 overflow-y-auto pr-1 no-scrollbar">
                    {overview.shares.map((s) => (
                      <div
                        key={s.shareId}
                        className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-medium text-[#F7EFEA]">
                            {s.title}
                          </p>
                          <p className="truncate text-[11px] text-[#F7EFEA]/50">
                            /share/{s.shareId} · {s.messageCount} msgs
                            {s.authorName ? ` · by ${s.authorName}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenSharePreview(s.shareId)}
                          className="flex h-8 w-8 items-center justify-center rounded-full text-[#F7EFEA]/70 hover:bg-white/[0.1]"
                          title="Open shared chat"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteShare(s.shareId)}
                          className="flex h-8 w-8 items-center justify-center rounded-full text-[#FF9B82] hover:bg-[#D93A00]/25"
                          title="Delete shared chat"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* App Software Update Publisher */}
              <div className="rounded-[22px] border border-sky-400/25 bg-black/40 p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-[14.5px] font-semibold text-[#F7EFEA]">
                      In-App Software Update Popup
                    </h3>
                    <p className="text-[12px] text-[#F7EFEA]/55">
                      Show the &ldquo;Software Update&rdquo; download &amp; install popup inside the Android app.
                    </p>
                  </div>
                  <SwitchToggle
                    checked={updateDraft.enabled}
                    ariaLabel="Enable Software Update popup"
                    onChange={(enabled) => setUpdateDraft((u) => ({ ...u, enabled }))}
                  />
                </div>

                <div className="grid gap-2.5 sm:grid-cols-3">
                  <FieldInput
                    label="Version Name"
                    value={updateDraft.versionName}
                    onChange={(v) => setUpdateDraft((u) => ({ ...u, versionName: v }))}
                  />
                  <FieldInput
                    label="Version Code"
                    value={String(updateDraft.versionCode)}
                    onChange={(v) =>
                      setUpdateDraft((u) => ({
                        ...u,
                        versionCode: Math.max(1, Number.parseInt(v, 10) || 1),
                      }))
                    }
                  />
                  <FieldInput
                    label="Headline"
                    value={updateDraft.title}
                    onChange={(v) => setUpdateDraft((u) => ({ ...u, title: v }))}
                  />
                </div>

                <FieldInput
                  label="APK Direct Download URL (https://...)"
                  value={updateDraft.apkUrl}
                  onChange={(v) => setUpdateDraft((u) => ({ ...u, apkUrl: v }))}
                />

                <div>
                  <label className="block text-[12px] font-medium text-[#F7EFEA]/75">
                    Release Notes
                  </label>
                  <textarea
                    rows={3}
                    value={updateDraft.notes}
                    onChange={(e) => setUpdateDraft((u) => ({ ...u, notes: e.target.value }))}
                    className="mt-1.5 w-full rounded-xl border border-white/[0.12] bg-black/55 px-3.5 py-2.5 text-[13px] text-[#F7EFEA] focus:border-[#F07A00] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-[#F7EFEA]/80">
                    <input
                      type="checkbox"
                      checked={updateDraft.mandatory}
                      onChange={(e) =>
                        setUpdateDraft((u) => ({ ...u, mandatory: e.target.checked }))
                      }
                      className="h-4 w-4 accent-[#F07A00]"
                    />
                    <span>Mandatory update (hide Remind Me Later)</span>
                  </label>

                  <button
                    type="button"
                    disabled={savingUpdate}
                    onClick={async () => {
                      setSavingUpdate(true);
                      try {
                        const saved = await saveAdminAppUpdate(token, updateDraft);
                        setUpdateDraft(saved);
                        showToast(`Software Update v${saved.versionName} saved`);
                      } catch (err) {
                        setErrorBanner(
                          err instanceof Error ? err.message : 'Failed to save update.',
                        );
                      } finally {
                        setSavingUpdate(false);
                      }
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-gradient-to-r from-[#0284C7] to-[#2563EB] px-4 text-[12.5px] font-semibold text-white hover:brightness-110 disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{savingUpdate ? 'Saving…' : 'Publish Update'}</span>
                  </button>
                </div>
              </div>

              {/* Change Admin Passcode */}
              <form
                onSubmit={handleChangePasscode}
                className="rounded-[22px] border border-white/[0.1] bg-black/40 p-4 space-y-3"
              >
                <h3 className="text-[14.5px] font-semibold text-[#F7EFEA]">
                  Change Admin Passcode
                </h3>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <input
                    type="password"
                    value={currPass}
                    onChange={(e) => setCurrPass(e.target.value)}
                    placeholder="Current passcode"
                    className="rounded-xl border border-white/[0.1] bg-black/55 px-3 py-2.5 text-[13px] text-[#F7EFEA]"
                  />
                  <input
                    type="password"
                    value={nextPass}
                    onChange={(e) => setNextPass(e.target.value)}
                    placeholder="New passcode (min 4 chars)"
                    className="rounded-xl border border-white/[0.1] bg-black/55 px-3 py-2.5 text-[13px] text-[#F7EFEA]"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={passBusy || !currPass || nextPass.trim().length < 4}
                    className="min-h-[38px] rounded-full bg-white/[0.12] px-4 text-[12.5px] font-semibold text-[#F7EFEA] hover:bg-white/[0.2] disabled:opacity-45"
                  >
                    {passBusy ? 'Updating…' : 'Update Passcode'}
                  </button>

                  <button
                    type="button"
                    disabled={savingConfig}
                    onClick={() => void handleResetAllSiteConfig()}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#FF7B54]/30 px-4 text-[12.5px] text-[#FF9B82] hover:bg-[#D93A00]/20"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset All Customizations</span>
                  </button>
                </div>
              </form>
            </motion.div>
          )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};

const FieldInput: React.FC<{
  label: string;
  value: string;
  onChange: (value: string) => void;
}> = ({ label, value, onChange }) => (
  <div>
    <label className="block text-[12px] font-medium text-[#F7EFEA]/75">{label}</label>
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/[0.12] bg-black/55 px-3.5 text-[13px] text-[#F7EFEA] focus:border-[#F07A00] focus:outline-none"
    />
  </div>
);

const ColorField: React.FC<{
  label: string;
  value: string;
  onChange: (value: string) => void;
}> = ({ label, value, onChange }) => (
  <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-3.5">
    <label className="block text-[12px] font-medium text-[#F7EFEA]/75">{label}</label>
    <div className="mt-2 flex items-center gap-2.5">
      <input
        type="color"
        value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : '#F07A00'}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-11 cursor-pointer rounded-lg border border-white/15 bg-transparent"
      />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-w-0 flex-1 rounded-xl border border-white/[0.1] bg-black/55 px-2.5 py-1.5 font-mono text-[12.5px] text-[#F7EFEA]"
      />
    </div>
  </div>
);
