import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Bot,
  Check,
  CheckCircle2,
  Cpu,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileDown,
  FileSpreadsheet,
  FileText,
  KeyRound,
  LayoutDashboard,
  LayoutGrid,
  Loader2,
  Lock,
  LogOut,
  Menu,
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
  X,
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
import { SwitchToggle } from './SwitchToggle';
import { AdminLoginScreen } from './AdminLoginScreen';
import { UpdateModal } from './UpdateModal';
import {
  AdminActivityEntry,
  logAdminActivity,
  subscribeAdminActivityRealtime,
  subscribeAdminUsersRealtime,
  subscribeAppUpdateRealtime,
} from '../lib/realtimeAdmin';

interface AdminPanelProps {
  siteConfig: SiteConfig;
  defaultModels: GeminiModelInfo[];
  onSiteConfigUpdated: (next: SiteConfig) => void;
  onDefaultKeyChanged: () => Promise<void> | void;
  onOpenSharePreview: (shareId: string) => void;
  onExitAdmin: () => void;
}

type AdminTab =
  | 'overview'
  | 'users'
  | 'updates'
  | 'api-key'
  | 'brand'
  | 'theme'
  | 'ai'
  | 'templates'
  | 'security';

const TABS: Array<{
  id: AdminTab;
  label: string;
  hint: string;
  group: 'CORE' | 'EXPERIENCE' | 'SECURITY';
  icon: React.FC<{ className?: string }>;
  badgeClass: string;
}> = [
  {
    id: 'overview',
    label: 'Overview',
    hint: 'Live stats & activity',
    group: 'CORE',
    icon: LayoutDashboard,
    badgeClass: 'bg-sky-500/20 text-sky-300 ring-sky-400/30',
  },
  {
    id: 'users',
    label: 'All Users',
    hint: 'Real-time & exports',
    group: 'CORE',
    icon: Users,
    badgeClass: 'bg-cyan-500/20 text-cyan-300 ring-cyan-400/25',
  },
  {
    id: 'updates',
    label: 'Software Update',
    hint: 'Push APK popups',
    group: 'CORE',
    icon: Download,
    badgeClass: 'bg-indigo-500/20 text-indigo-300 ring-indigo-400/30',
  },
  {
    id: 'api-key',
    label: 'Default API Key',
    hint: 'Shared key & model',
    group: 'CORE',
    icon: KeyRound,
    badgeClass: 'bg-amber-500/20 text-amber-300 ring-amber-400/30',
  },
  {
    id: 'brand',
    label: 'Brand & Copy',
    hint: 'Name, logo & text',
    group: 'EXPERIENCE',
    icon: Sparkles,
    badgeClass: 'bg-fuchsia-500/20 text-fuchsia-300 ring-fuchsia-400/25',
  },
  {
    id: 'theme',
    label: 'Colors & Theme',
    hint: 'Palette & bubbles',
    group: 'EXPERIENCE',
    icon: Palette,
    badgeClass: 'bg-blue-500/20 text-blue-300 ring-blue-400/25',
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
    label: 'Security & Shares',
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

  const [tab, setTab] = useState<AdminTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [realtimeUsers, setRealtimeUsers] = useState<AdminUserRecord[]>([]);
  const [realtimeLive, setRealtimeLive] = useState(false);
  const [activityLog, setActivityLog] = useState<AdminActivityEntry[]>([]);
  const [previewUpdateOpen, setPreviewUpdateOpen] = useState(false);
  const [newHighlightText, setNewHighlightText] = useState('');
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
    versionName: '1.0.7',
    versionCode: 8,
    title: 'New Update',
    notes: 'Real-time cloud sync, direct share links, notification chat routing, and smoother performance.',
    highlights: [
      'Same chat history across website and Android app',
      'Shared links open directly inside Loga ML Ai',
      'Notification taps jump straight to that chat',
      'Faster and smoother Android performance',
    ],
    apkUrl: '',
    mandatory: false,
    publishedAt: 0,
  });
  const [savingUpdate, setSavingUpdate] = useState(false);

  // Force premium dark Admin theme attribute on <html> while Admin Studio is mounted
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-admin-mode', 'true');
    return () => {
      root.removeAttribute('data-admin-mode');
    };
  }, []);

  // Subscribe to real-time Firestore users, updates, and activity feed after authentication
  useEffect(() => {
    if (!authenticated) return undefined;
    const unsubUsers = subscribeAdminUsersRealtime(
      (rows) => {
        setRealtimeUsers(rows);
        setRealtimeLive(true);
      },
      () => {
        setRealtimeLive(false);
      },
    );
    const unsubUpd = subscribeAppUpdateRealtime((remote) => {
      if (remote) {
        setUpdateDraft(remote);
        setRealtimeLive(true);
      }
    });
    const unsubAct = subscribeAdminActivityRealtime((entries) => {
      setActivityLog(entries);
    });
    return () => {
      unsubUsers();
      unsubUpd();
      unsubAct();
    };
  }, [authenticated]);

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
      void logAdminActivity({
        action: 'Updated Site Config',
        detail: `${saved.appName} · Theme: ${saved.defaultTheme}`,
        category: 'config',
      });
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
      void logAdminActivity({
        action: 'Rotated Default API Key',
        detail: `Provider: ${keyProvider.toUpperCase()}`,
        category: 'key',
      });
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

  const allUsers = useMemo(() => {
    const map = new Map<string, AdminUserRecord>();
    for (const u of overview?.users ?? []) {
      if (u?.uid) map.set(u.uid, u);
    }
    for (const u of realtimeUsers) {
      if (!u?.uid) continue;
      const prev = map.get(u.uid);
      if (!prev || (u.lastActiveAt || 0) >= (prev.lastActiveAt || 0)) {
        map.set(u.uid, u);
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => (b.lastActiveAt || b.lastLoginAt || 0) - (a.lastActiveAt || a.lastLoginAt || 0),
    );
  }, [overview?.users, realtimeUsers]);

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
      <div className="admin-dark-shell admin-panel-bg relative flex min-h-dvh w-full items-center justify-center">
        <Loader2 className="relative z-10 h-7 w-7 animate-spin text-sky-400" />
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
  const activeTabMeta = TABS.find((t) => t.id === tab) ?? TABS[0];
  const totalChats = allUsers.reduce((sum, u) => sum + (u.chatCount || 0), 0);
  const totalMessages = allUsers.reduce((sum, u) => sum + (u.messageCount || 0), 0);
  const signedInCount = allUsers.filter((u) => u.providerId !== 'anonymous').length;
  const guestCount = allUsers.length - signedInCount;
  const providerCounts: Array<{ label: string; count: number; color: string }> = [
    {
      label: 'Google',
      count: allUsers.filter((u) => u.providerId === 'google.com').length,
      color: 'from-sky-400 to-blue-500',
    },
    {
      label: 'Email',
      count: allUsers.filter((u) => u.providerId === 'password').length,
      color: 'from-indigo-400 to-violet-500',
    },
    {
      label: 'Biometric',
      count: allUsers.filter((u) => u.providerId === 'biometric').length,
      color: 'from-emerald-400 to-teal-500',
    },
    {
      label: 'Guest',
      count: guestCount,
      color: 'from-amber-400 to-orange-500',
    },
  ];
  const hasValidApkUrl = /^https:\/\/\S+/i.test((updateDraft.apkUrl || '').trim());
  const updateReadyLive = Boolean(updateDraft.enabled && hasValidApkUrl && updateDraft.versionCode > 0);

  const selectTab = (next: AdminTab) => {
    setTab(next);
    setSidebarOpen(false);
  };

  const renderSidebarInner = (isDrawer: boolean) => (
    <div className="flex h-full flex-col justify-between gap-4">
      <div className="space-y-4 overflow-y-auto no-scrollbar pr-0.5">
        {/* Sidebar Brand Card (replaces top bar) */}
        <div className="flex items-center justify-between gap-2.5 px-1 pt-0.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-sky-400/35 bg-[#0A1A38] p-1 shadow-[0_0_20px_rgba(56,189,248,0.24)]">
              <img
                src={draft.logoUrl || '/loga-ml-mark-clear.png'}
                alt={draft.appName}
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-bold tracking-[-0.02em] text-white">
                {draft.appName}
              </h1>
              <div className="mt-0.5 flex items-center gap-1.5">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    realtimeLive
                      ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                      : 'bg-amber-400'
                  }`}
                />
                <span className="truncate text-[10.5px] font-semibold uppercase tracking-[0.08em] text-sky-300">
                  {realtimeLive ? 'Admin · Live' : 'Admin Studio'}
                </span>
              </div>
            </div>
          </div>

          {isDrawer && (
            <button
              type="button"
              aria-label="Close sidebar"
              onClick={() => setSidebarOpen(false)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-slate-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Navigation Groups */}
        {(['CORE', 'EXPERIENCE', 'SECURITY'] as const).map((groupName) => (
          <div key={groupName} className="space-y-1">
            <p className="px-2.5 pt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              {groupName}
            </p>
            {TABS.filter((t) => t.group === groupName).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectTab(item.id)}
                  className={`relative flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 text-left transition-all ${
                    active
                      ? 'text-white'
                      : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-100'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId={isDrawer ? 'admin-drawer-nav' : 'admin-active-nav'}
                      transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                      className="absolute inset-0 rounded-2xl border border-sky-400/35 bg-gradient-to-r from-sky-500/20 to-blue-600/12 shadow-[inset_0_1px_0_rgba(186,230,253,0.18)]"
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
                    <span className="mt-0.5 block truncate text-[11px] text-slate-400">
                      {item.hint}
                    </span>
                  </span>
                  {item.id === 'users' && allUsers.length > 0 && (
                    <span className="relative z-10 rounded-full bg-cyan-500/20 px-2 py-0.5 text-[10px] font-bold text-cyan-300">
                      {allUsers.length}
                    </span>
                  )}
                  {item.id === 'updates' && updateReadyLive && (
                    <span className="relative z-10 h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* Sidebar Bottom Actions (Save, Open App, Status, Sign Out) */}
      <div className="space-y-2.5 border-t border-white/[0.08] pt-3">
        <button
          type="button"
          disabled={savingConfig}
          onClick={() => void handleSaveConfig(draft)}
          className={`flex min-h-[42px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-[13px] font-semibold transition-all disabled:opacity-55 ${
            hasUnsavedDraft
              ? 'bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-[0_8px_22px_rgba(14,165,233,0.38)] hover:brightness-110'
              : 'border border-sky-400/25 bg-sky-500/12 text-sky-200 hover:bg-sky-500/20'
          }`}
        >
          {savingConfig ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          <span>{hasUnsavedDraft ? 'Save Changes' : 'All Changes Saved'}</span>
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setSidebarOpen(false);
              onExitAdmin();
            }}
            className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] px-2.5 text-[12px] font-medium text-slate-200 hover:bg-white/[0.08]"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-sky-300" />
            <span>Open App</span>
          </button>

          <button
            type="button"
            onClick={() => void handleLogoutAdmin()}
            className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-rose-400/25 bg-rose-500/12 px-2.5 text-[12px] font-medium text-rose-300 hover:bg-rose-500/22"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Lock</span>
          </button>
        </div>

        <div className="rounded-xl border border-white/[0.07] bg-[#040914]/80 px-3 py-2 text-[11px]">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
              <Activity className={`h-3 w-3 ${realtimeLive ? 'text-emerald-400' : 'text-amber-400'}`} />
              {realtimeLive ? 'Realtime Cloud' : 'Server Sync'}
            </span>
            <span className="font-semibold text-emerald-300">
              {overview ? `${Math.max(1, Math.round(overview.serverUptimeSec / 60))}m` : 'Live'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="admin-dark-shell admin-panel-bg relative flex h-dvh w-full overflow-hidden">
      {/* NO Bulky Top Bar — Minimal Floating Mobile Sidebar Trigger + Toast */}
      <button
        type="button"
        aria-label="Open admin sidebar"
        onClick={() => setSidebarOpen(true)}
        className="fixed left-4 top-[calc(var(--safe-top)+12px)] z-30 inline-flex h-11 items-center gap-2 rounded-2xl border border-sky-400/28 bg-[#091225]/92 px-3.5 text-[13px] font-semibold text-white shadow-[0_10px_28px_rgba(2,6,23,0.65)] lg:hidden"
      >
        <Menu className="h-4.5 w-4.5 text-sky-300" />
        <span className="truncate max-w-[140px]">{activeTabMeta.label}</span>
        <span
          className={`h-2 w-2 rounded-full ${
            realtimeLive ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-amber-400'
          }`}
        />
      </button>

      {/* Mobile Slide-In Dark Sidebar Drawer */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 z-50 bg-black/70 lg:hidden"
          >
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              onClick={(e) => e.stopPropagation()}
              className="h-full w-[286px] max-w-[84vw] border-r border-sky-400/20 bg-[#060E20] p-4 pt-[calc(var(--safe-top)+16px)] pb-[calc(var(--safe-bottom)+16px)] shadow-[16px_0_48px_rgba(0,0,0,0.75)]"
            >
              {renderSidebarInner(true)}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Toast & Error Notifications */}
      <div className="pointer-events-none fixed right-4 top-[calc(var(--safe-top)+12px)] z-40 flex max-w-[calc(100vw-32px)] flex-col items-end gap-2">
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-emerald-400/35 bg-[#052e23]/95 px-4 py-2.5 text-[12.5px] font-semibold text-emerald-200 shadow-xl"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{toastMsg}</span>
          </motion.div>
        )}
        {errorBanner && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            role="alert"
            className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-rose-400/40 bg-[#2E0A12]/95 px-4 py-2.5 text-[12.5px] text-rose-200 shadow-xl"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="ml-1 text-rose-300/70 hover:text-white"
              aria-label="Dismiss error"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </div>

      {/* Main Layout: Full-Height Dark Sidebar (lg+) + Spacious Obsidian Workspace */}
      <div className="relative z-10 flex h-full w-full min-w-0 flex-1 gap-4 p-0 lg:p-4">
        {/* Desktop Fixed Premium Dark Sidebar */}
        <aside className="hidden lg:flex w-[276px] shrink-0 flex-col rounded-[26px] border border-sky-400/18 bg-[#081124]/94 p-4 shadow-[0_24px_64px_rgba(2,6,23,0.72)]">
          {renderSidebarInner(false)}
        </aside>

        {/* Right Full-Height Dark Command Workspace */}
        <main className="no-scrollbar relative min-h-0 flex-1 overflow-y-auto px-4 pt-[calc(var(--safe-top)+68px)] pb-[calc(var(--safe-bottom)+92px)] lg:rounded-[28px] lg:border lg:border-white/[0.08] lg:bg-[#081124]/82 lg:p-7 lg:pt-7 lg:pb-10 lg:shadow-[0_24px_64px_rgba(2,6,23,0.72)]">
          <AnimatePresence mode="wait">
          {/* TAB 0: OVERVIEW DASHBOARD (Real-Time) */}
          {tab === 'overview' && (
            <motion.div
              key="admin-tab-overview"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: EASE_STUDIO }}
              className="space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[24px] font-bold tracking-[-0.025em] text-white">
                    Command Center
                  </h2>
                  <p className="mt-0.5 text-[13px] text-slate-400">
                    Real-time overview of {draft.appName} users, chats, API keys, and updates.
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-semibold ${
                    realtimeLive
                      ? 'border-emerald-400/35 bg-emerald-500/12 text-emerald-300'
                      : 'border-amber-400/35 bg-amber-500/12 text-amber-200'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      realtimeLive
                        ? 'bg-emerald-400 animate-pulse shadow-[0_0_8px_#34d399]'
                        : 'bg-amber-400'
                    }`}
                  />
                  {realtimeLive ? 'Firestore Live' : 'Server Snapshot'}
                </span>
              </div>

              {/* KPI Grid */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-[22px] border border-sky-400/20 bg-gradient-to-br from-[#0C1D3D] to-[#081226] p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-sky-300/80">
                    Total Users
                  </p>
                  <p className="mt-1.5 text-[28px] font-bold text-white tabular-nums">
                    {allUsers.length}
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-slate-400">
                    {signedInCount} verified · {guestCount} guest
                  </p>
                </div>

                <div className="rounded-[22px] border border-cyan-400/20 bg-gradient-to-br from-[#0A2033] to-[#081226] p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-cyan-300/80">
                    Chats &amp; Msgs
                  </p>
                  <p className="mt-1.5 text-[28px] font-bold text-white tabular-nums">
                    {totalMessages}
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-slate-400">
                    Across {totalChats} conversations
                  </p>
                </div>

                <div className="rounded-[22px] border border-indigo-400/20 bg-gradient-to-br from-[#13193F] to-[#081226] p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-indigo-300/80">
                    App Update
                  </p>
                  <p className="mt-1.5 text-[20px] font-bold text-white truncate">
                    {updateReadyLive ? `v${updateDraft.versionName}` : 'Not Live'}
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-slate-400">
                    {updateReadyLive ? 'Popup active for APK' : 'Add URL to publish'}
                  </p>
                </div>

                <div className="rounded-[22px] border border-emerald-400/20 bg-gradient-to-br from-[#092329] to-[#081226] p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-emerald-300/80">
                    Shared Links
                  </p>
                  <p className="mt-1.5 text-[28px] font-bold text-white tabular-nums">
                    {overview?.shares.length ?? 0}
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-slate-400">
                    {keyStatus?.enabled ? `${keyStatus.provider?.toUpperCase()} Key Live` : 'BYOK Only'}
                  </p>
                </div>
              </div>

              {/* Quick Actions */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <button
                  type="button"
                  onClick={() => selectTab('updates')}
                  className="flex flex-col items-start gap-2 rounded-[20px] border border-indigo-400/25 bg-indigo-500/12 p-3.5 text-left transition-colors hover:bg-indigo-500/20"
                >
                  <Download className="h-5 w-5 text-indigo-300" />
                  <span className="text-[13px] font-semibold text-white">Push Update</span>
                </button>
                <button
                  type="button"
                  onClick={() => selectTab('users')}
                  className="flex flex-col items-start gap-2 rounded-[20px] border border-cyan-400/25 bg-cyan-500/12 p-3.5 text-left transition-colors hover:bg-cyan-500/20"
                >
                  <Users className="h-5 w-5 text-cyan-300" />
                  <span className="text-[13px] font-semibold text-white">View Users</span>
                </button>
                <button
                  type="button"
                  onClick={() => selectTab('api-key')}
                  className="flex flex-col items-start gap-2 rounded-[20px] border border-amber-400/25 bg-amber-500/12 p-3.5 text-left transition-colors hover:bg-amber-500/20"
                >
                  <KeyRound className="h-5 w-5 text-amber-300" />
                  <span className="text-[13px] font-semibold text-white">API Key</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportUsersToPdf(allUsers, draft.appName);
                    showToast('Exported users PDF');
                  }}
                  className="flex flex-col items-start gap-2 rounded-[20px] border border-rose-400/25 bg-rose-500/12 p-3.5 text-left transition-colors hover:bg-rose-500/20"
                >
                  <FileDown className="h-5 w-5 text-rose-300" />
                  <span className="text-[13px] font-semibold text-white">Export PDF</span>
                </button>
              </div>

              {/* Provider Breakdown & Activity Feed */}
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-[24px] border border-white/[0.08] bg-[#0B162E]/90 p-5 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[15px] font-semibold text-white">Sign-In Breakdown</h3>
                    <span className="text-[11.5px] text-slate-400">{allUsers.length} total</span>
                  </div>
                  <div className="space-y-3">
                    {providerCounts.map((p) => {
                      const pct = allUsers.length > 0 ? Math.round((p.count / allUsers.length) * 100) : 0;
                      return (
                        <div key={p.label} className="space-y-1">
                          <div className="flex justify-between text-[12.5px]">
                            <span className="text-slate-300">{p.label}</span>
                            <span className="font-semibold text-white tabular-nums">
                              {p.count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
                            <div
                              className={`h-full rounded-full bg-gradient-to-r ${p.color} transition-all duration-300`}
                              style={{ width: `${Math.max(p.count > 0 ? 6 : 0, pct)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-[24px] border border-white/[0.08] bg-[#0B162E]/90 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[15px] font-semibold text-white">Recent Activity</h3>
                    <Activity className="h-4 w-4 text-sky-400" />
                  </div>
                  {activityLog.length === 0 ? (
                    <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4 text-[12.5px] text-slate-400">
                      Actions like publishing updates, rotating keys, and saving themes will stream here live.
                    </div>
                  ) : (
                    <div className="max-h-[210px] space-y-2 overflow-y-auto no-scrollbar">
                      {activityLog.slice(0, 8).map((ev) => (
                        <div
                          key={ev.id}
                          className="flex items-start justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-[12.5px] font-semibold text-white">
                              {ev.action}
                            </p>
                            <p className="truncate text-[11px] text-slate-400">{ev.detail}</p>
                          </div>
                          <span className="shrink-0 text-[10.5px] text-slate-500 whitespace-nowrap">
                            {formatShortDate(ev.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Latest Users Preview */}
              <div className="rounded-[24px] border border-white/[0.08] bg-[#0B162E]/90 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-[15px] font-semibold text-white">Recently Active Users</h3>
                  <button
                    type="button"
                    onClick={() => selectTab('users')}
                    className="text-[12px] font-semibold text-sky-400 hover:text-sky-300"
                  >
                    See all →
                  </button>
                </div>
                {allUsers.length === 0 ? (
                  <p className="text-[12.5px] text-slate-400">
                    Waiting for users to sign in. Once Firestore rules are enabled, every user appears here in real time.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {allUsers.slice(0, 5).map((u) => (
                      <div
                        key={u.uid}
                        className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.03] px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold text-white">
                            {u.fullName || 'User'}
                          </p>
                          <p className="truncate text-[11.5px] text-slate-400">
                            {u.email || 'Guest session'}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="rounded-full bg-sky-500/18 px-2.5 py-0.5 text-[10.5px] font-semibold text-sky-300">
                            {formatProviderLabel(u.providerId)}
                          </span>
                          <span className="hidden sm:inline text-[11px] text-slate-500">
                            {u.messageCount || 0} msgs
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* TAB: SOFTWARE UPDATE PUBLISHER (Dedicated & Real-Time) */}
          {tab === 'updates' && (
            <motion.div
              key="admin-tab-updates"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: EASE_STUDIO }}
              className="space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
                <div>
                  <h2 className="text-[22px] font-bold tracking-[-0.02em] text-white">
                    Software Update Publisher
                  </h2>
                  <p className="mt-1 text-[13px] text-slate-400">
                    Push the &ldquo;Software Update&rdquo; download &amp; install popup live to all installed Android apps.
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-semibold ${
                    updateReadyLive
                      ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                      : 'border-amber-400/35 bg-amber-500/15 text-amber-200'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      updateReadyLive ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                    }`}
                  />
                  {updateReadyLive ? `Live · v${updateDraft.versionName}` : 'Incomplete / Off'}
                </span>
              </div>

              {/* Pre-flight Diagnostic Checklist (explains clearly why popup might not trigger) */}
              <div className="rounded-[22px] border border-sky-400/20 bg-[#0B162E]/90 p-4 space-y-2">
                <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-sky-300">
                  Popup Readiness Check
                </p>
                <div className="grid gap-2 sm:grid-cols-3 text-[12.5px]">
                  <div className="flex items-center gap-2">
                    {updateDraft.enabled ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-amber-400" />
                    )}
                    <span className={updateDraft.enabled ? 'text-emerald-200' : 'text-amber-200'}>
                      Toggle Enabled
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {hasValidApkUrl ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-rose-400" />
                    )}
                    <span className={hasValidApkUrl ? 'text-emerald-200' : 'text-rose-200'}>
                      {hasValidApkUrl ? 'HTTPS APK URL set' : 'APK URL missing!'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {updateDraft.versionCode > 7 ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-amber-400" />
                    )}
                    <span
                      className={updateDraft.versionCode > 7 ? 'text-emerald-200' : 'text-amber-200'}
                    >
                      Version Code &gt; 7 (current APK)
                    </span>
                  </div>
                </div>
                {!hasValidApkUrl && (
                  <p className="pt-1 text-[11.5px] text-slate-400">
                    Tip: Upload your newest `.apk` to <strong className="text-slate-200">GitHub Releases</strong> and paste its direct `.apk` HTTPS link below.
                  </p>
                )}
              </div>

              {/* Editor Form */}
              <div className="rounded-[24px] border border-white/[0.08] bg-[#0B162E]/90 p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[14.5px] font-semibold text-white">Enable Update Popup</p>
                    <p className="text-[12px] text-slate-400">
                      Instantly notifies open User APKs via real-time cloud sync.
                    </p>
                  </div>
                  <SwitchToggle
                    checked={updateDraft.enabled}
                    ariaLabel="Enable Software Update popup"
                    onChange={(enabled) => setUpdateDraft((u) => ({ ...u, enabled }))}
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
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
                  <label className="block text-[12px] font-medium text-slate-300">
                    Release Notes
                  </label>
                  <textarea
                    rows={3}
                    value={updateDraft.notes}
                    onChange={(e) => setUpdateDraft((u) => ({ ...u, notes: e.target.value }))}
                    className="mt-1.5 w-full rounded-xl border border-white/[0.12] bg-[#040914] px-3.5 py-2.5 text-[13px] text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                  />
                </div>

                {/* Highlights Editor */}
                <div className="space-y-2">
                  <label className="block text-[12px] font-medium text-slate-300">
                    What&apos;s New Bullet Highlights
                  </label>
                  <div className="space-y-1.5">
                    {(updateDraft.highlights || []).map((h, i) => (
                      <div
                        key={`${h}-${i}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#040914] px-3 py-2 text-[12.5px] text-slate-200"
                      >
                        <span className="truncate">{h}</span>
                        <button
                          type="button"
                          aria-label="Remove highlight"
                          onClick={() =>
                            setUpdateDraft((u) => ({
                              ...u,
                              highlights: (u.highlights || []).filter((_, idx) => idx !== i),
                            }))
                          }
                          className="text-rose-400 hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newHighlightText}
                      onChange={(e) => setNewHighlightText(e.target.value)}
                      placeholder="Add highlight bullet…"
                      className="min-h-[40px] flex-1 rounded-xl border border-white/[0.12] bg-[#040914] px-3 text-[12.5px] text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const clean = newHighlightText.trim();
                        if (!clean) return;
                        setUpdateDraft((u) => ({
                          ...u,
                          highlights: [...(u.highlights || []), clean].slice(0, 6),
                        }));
                        setNewHighlightText('');
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-sky-400/30 bg-sky-500/15 px-3.5 text-[12.5px] font-semibold text-sky-200 hover:bg-sky-500/25"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Add</span>
                    </button>
                  </div>
                </div>

                <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-slate-200">
                  <input
                    type="checkbox"
                    checked={updateDraft.mandatory}
                    onChange={(e) =>
                      setUpdateDraft((u) => ({ ...u, mandatory: e.target.checked }))
                    }
                    className="h-4 w-4 accent-sky-400"
                  />
                  <span>Mandatory update (hide Remind Me Later)</span>
                </label>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={savingUpdate}
                    onClick={async () => {
                      setSavingUpdate(true);
                      setErrorBanner(null);
                      try {
                        const { appUpdate: saved, cloudSaved } = await saveAdminAppUpdate(
                          token,
                          updateDraft,
                        );
                        setUpdateDraft(saved);
                        void logAdminActivity({
                          action: saved.enabled
                            ? `Published Update v${saved.versionName}`
                            : 'Paused Update Popup',
                          detail: saved.apkUrl || 'No APK URL configured',
                          category: 'update',
                        });
                        showToast(
                          cloudSaved
                            ? `Update v${saved.versionName} pushed live!`
                            : `Update v${saved.versionName} saved (enable Firestore rules for permanent sync)`,
                        );
                      } catch (err) {
                        setErrorBanner(
                          err instanceof Error ? err.message : 'Failed to publish update.',
                        );
                      } finally {
                        setSavingUpdate(false);
                      }
                    }}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-gradient-to-r from-sky-500 to-blue-600 px-5 text-[13px] font-semibold text-white shadow-[0_8px_24px_rgba(14,165,233,0.35)] hover:brightness-110 disabled:opacity-50"
                  >
                    {savingUpdate ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    <span>{savingUpdate ? 'Publishing…' : 'Publish Update Live'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPreviewUpdateOpen(true)}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-white/[0.14] bg-white/[0.06] px-4 text-[13px] font-semibold text-slate-100 hover:bg-white/[0.12]"
                  >
                    <Eye className="h-4 w-4 text-sky-300" />
                    <span>Preview Popup</span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}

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
                  <h2 className="text-[22px] font-bold tracking-[-0.02em] text-white">
                    All Registered Users
                  </h2>
                  <p className="mt-1 text-[13px] text-slate-400">
                    Real-time directory synced with {draft.appName}, with PDF, Excel (.xlsx), and Word (.doc) exports.
                  </p>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-auto">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-500/15 px-3 py-1 text-[12px] font-semibold text-sky-300">
                    <Users className="h-3.5 w-3.5" />
                    <span>{allUsers.length} User{allUsers.length === 1 ? '' : 's'}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleRefreshUsers()}
                    disabled={usersRefreshing}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.05] px-3 text-[12px] font-medium text-slate-200 hover:bg-white/[0.1] disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${usersRefreshing ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                </div>
              </div>

              {/* KPI Cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-[18px] border border-white/[0.09] bg-[#0B162E] p-3.5">
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                    Total Users
                  </p>
                  <p className="mt-1 text-[22px] font-bold text-white">{allUsers.length}</p>
                </div>
                <div className="rounded-[18px] border border-sky-400/20 bg-[#0B162E] p-3.5">
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                    Signed-In
                  </p>
                  <p className="mt-1 text-[22px] font-bold text-sky-400">
                    {allUsers.filter((u) => u.providerId !== 'anonymous').length}
                  </p>
                </div>
                <div className="rounded-[18px] border border-amber-400/20 bg-[#0B162E] p-3.5">
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                    Guests
                  </p>
                  <p className="mt-1 text-[22px] font-bold text-amber-400">
                    {allUsers.filter((u) => u.providerId === 'anonymous').length}
                  </p>
                </div>
                <div className="rounded-[18px] border border-emerald-400/20 bg-[#0B162E] p-3.5">
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                    Total Messages
                  </p>
                  <p className="mt-1 text-[22px] font-bold text-emerald-400">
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
                              <span className="inline-flex items-center rounded-full border border-sky-400/30 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-300">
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
                            <span className="rounded-full border border-sky-400/30 bg-sky-500/15 px-2.5 py-0.5 text-[10.5px] font-semibold text-sky-300">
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
        </main>
      </div>

      {/* Floating Unsaved Changes Action Pill (appears only when edited) */}
      <AnimatePresence>
        {hasUnsavedDraft && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            transition={{ duration: 0.2 }}
            className="fixed bottom-[calc(var(--safe-bottom)+14px)] left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 rounded-full border border-sky-400/35 bg-[#09152E]/96 py-1.5 pl-4 pr-1.5 shadow-[0_14px_38px_rgba(2,6,23,0.85)]"
          >
            <span className="text-[12.5px] font-medium text-sky-100 whitespace-nowrap">
              Unsaved changes
            </span>
            <button
              type="button"
              disabled={savingConfig}
              onClick={() => void handleSaveConfig(draft)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-gradient-to-r from-sky-500 to-blue-600 px-4 text-[12.5px] font-semibold text-white hover:brightness-110 disabled:opacity-55"
            >
              {savingConfig ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              <span>Save</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Live Preview of User Software Update Popup */}
      <UpdateModal
        open={previewUpdateOpen}
        update={{ ...updateDraft, enabled: true }}
        currentVersion="1.0.6"
        onRemindLater={() => setPreviewUpdateOpen(false)}
      />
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
