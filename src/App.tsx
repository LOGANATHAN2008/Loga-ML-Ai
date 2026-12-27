import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, MotionConfig, motion } from 'framer-motion';
import { Mic } from 'lucide-react';
import { PhoneFrame } from './components/PhoneFrame';
import { MoltenBackground } from './components/MoltenBackground';
import { HomeScreen } from './components/HomeScreen';
import { VoicePhase, VoiceScreen } from './components/VoiceScreen';
import { ChatScreen } from './components/ChatScreen';
import { CodeWorkspace } from './components/CodeWorkspace';
import { SettingsModal } from './components/SettingsModal';
import { SetupScreen } from './components/SetupScreen';
import { ShareChatModal } from './components/ShareChatModal';
import { SharedChatView } from './components/SharedChatView';
import { AdminPanel } from './components/AdminPanel';
import { LoginScreen } from './components/LoginScreen';
import { UpdateModal } from './components/UpdateModal';
import {
  CloudSyncStatus,
  deleteThreadFromCloud,
  loadDeletedThreadIds,
  recordDeletedThreadId,
  syncWorkspaceWithCloud,
} from './lib/cloudSync';
import {
  consumePendingNativeLaunch,
  getNativeAppInfo,
  openUserApp,
  subscribeNativeLaunch,
  type NativeLaunchAction,
} from './lib/nativeLaunch';
import {
  dismissUpdateForLater,
  fetchAvailableAppUpdate,
  getCurrentAppVersion,
  isUpdateDismissedRecently,
  isUpdateNewer,
} from './lib/appUpdater';
import {
  subscribeAppUpdateRealtime,
  subscribeSiteConfigRealtime,
} from './lib/realtimeAdmin';
import { createOrUpdateShare, deleteShareLink } from './lib/shareApi';
import {
  applySiteConfigToDocument,
  fetchPublicSiteConfig,
  syncUserDirectoryRecord,
} from './lib/adminApi';
import { useVoiceEngine } from './hooks/useVoiceEngine';
import { useWakeWord } from './hooks/useWakeWord';
import {
  persistActiveBiometricSession,
  removeBiometricsForUid,
  updateBiometricAccountMetadata,
} from './lib/biometrics';
import {
  checkGoogleRedirectResult,
  clearOnboardingRecord,
  getOnboardingRecord,
  signOutFirebase,
  subscribeFirebaseAuth,
} from './lib/firebase';
import {
  clearAllConversations,
  clearAllLocalDbData,
  clearAllMemories,
  clearAllSessions,
  clearAllUsage,
  deleteConversation,
  deleteMemoryItem,
  extractMemoriesFromPrompt,
  getAllConversations,
  getAllMemories,
  getAllUsage,
  loadAccountProfile,
  loadSettings,
  loadTwoFactorConfig,
  recordModelUsage,
  registerCurrentSession,
  revokeSessionById,
  saveAccountProfile,
  saveConversation,
  saveMemoryItem,
  saveSettings,
  saveTwoFactorConfig,
  setDbScope,
} from './lib/db';
import {
  clearAllBrowserKeys,
  isSetupDismissed,
  loadSelectedModelId,
  loadVault,
  removeProviderKey,
  saveSelectedModelId,
  saveVerifiedProviderKey,
  setKeyStoreScope,
  setSetupDismissed,
  updateProviderModels,
} from './lib/keyStore';
import {
  ChatStreamError,
  fetchDefaultModels,
  fetchProviderModels,
  requestAutoTitle,
  streamChatReply,
} from './lib/chatStream';
import { speakText, stopSpeaking, unlockSpeechSynthesis } from './lib/speech';
import { isNativeApp } from './lib/apiConfig';
import {
  createNotificationItem,
  ensureNotificationServiceWorker,
  getNotificationStatusAsync,
  loadNotifications,
  playNotificationChime,
  playWakeChime,
  requestBrowserNotificationPermission,
  saveNotifications,
  setNotificationScope,
  showOsNotification,
} from './lib/notifications';
import {
  AccountProfile,
  ActiveSession,
  AppSettings,
  AppUpdateConfig,
  AttachmentItem,
  AuthUserSummary,
  ChatErrorCode,
  ChatErrorInfo,
  ChatMessage,
  ConversationThread,
  DEFAULT_ACCOUNT_PROFILE,
  DEFAULT_SETTINGS,
  DEFAULT_SITE_CONFIG,
  FeedbackRating,
  GeminiModelInfo,
  MemoryItem,
  ModelUsageEntry,
  NotificationCategory,
  PromptBarSendMeta,
  PromptEffort,
  ProviderId,
  ScreenView,
  SettingsSectionId,
  SharedChatSnapshot,
  SiteConfig,
  StoredProviderKey,
  TwoFactorConfig,
} from './types/ember';

const FORCE_LOGOUT_LS_KEY = 'ember_force_logout_ts';
const PENDING_FORK_SS_KEY = 'ember_pending_fork_share';

function parseShareIdFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  const match = window.location.pathname.match(/^\/share\/([a-zA-Z0-9_-]{8,64})\/?$/);
  return match ? match[1] : null;
}

function parseAdminRouteFromLocation(): boolean {
  if (typeof window === 'undefined') return false;
  return /^\/admin\/?$/.test(window.location.pathname);
}

export function App() {
  const [routeShareId, setRouteShareId] = useState<string | null>(() =>
    parseShareIdFromLocation(),
  );
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() =>
    parseAdminRouteFromLocation(),
  );
  const [isStandaloneAdminApp, setIsStandaloneAdminApp] = useState(false);
  const [appModeReady, setAppModeReady] = useState<boolean>(() => !isNativeApp());
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>({
    state: 'idle',
    backend: 'none',
    lastSyncedAt: 0,
  });
  const [availableUpdate, setAvailableUpdate] = useState<AppUpdateConfig | null>(null);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [installedVersionName, setInstalledVersionName] = useState<string>(
    typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.4',
  );
  const pendingLaunchThreadIdRef = useRef<string | null>(null);
  const cloudSyncTimerRef = useRef<number | null>(null);
  const lastCloudPullRef = useRef<number>(0);
  const [siteConfig, setSiteConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);
  const [shareTargetThreadId, setShareTargetThreadId] = useState<string | null>(null);
  const [screen, setScreen] = useState<ScreenView>('home');
  const [threads, setThreads] = useState<ConversationThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [profile, setProfile] = useState<AccountProfile>(DEFAULT_ACCOUNT_PROFILE);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [usage, setUsage] = useState<ModelUsageEntry[]>([]);
  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const [twoFactor, setTwoFactor] = useState<TwoFactorConfig>({
    enabled: false,
    secretBase32: '',
  });

  // BYOK vault stored per-account strictly in browser localStorage (preserved across logout)
  // plus server-configured default provider models loaded safely from /api/default-models
  const [storedKeys, setStoredKeys] = useState<Partial<Record<ProviderId, StoredProviderKey>>>({});
  const [defaultModels, setDefaultModels] = useState<GeminiModelInfo[]>([]);
  const [defaultKeyLoaded, setDefaultKeyLoaded] = useState<boolean>(false);
  const [selectedModelId, setSelectedModelId] = useState<string>('');
  const [modelsLoading, setModelsLoading] = useState<boolean>(false);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [modelsErrorCode, setModelsErrorCode] = useState<ChatErrorCode | undefined>(undefined);

  // Firebase authentication & new-user onboarding gate ("app open -> Login -> Name -> Age -> App")
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUserSummary | null>(null);
  const [onboardingDone, setOnboardingDone] = useState(false);
  const [loadedWorkspaceUid, setLoadedWorkspaceUid] = useState<string | null>(null);

  // Onboarding setup & UI overlay state
  const [setupOpen, setSetupOpen] = useState<boolean>(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState(false);
  const [focusSearchTick, setFocusSearchTick] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSectionId>('account');

  // Streaming & Voice loop state
  const [effort, setEffort] = useState<PromptEffort>('Medium');
  const [activeSources, setActiveSources] = useState<string[]>([]);
  const [isWorking, setIsWorking] = useState(false);
  const [streamingId, setStreamingId] = useState<string | null>(null);
  const [voicePhase, setVoicePhase] = useState<VoicePhase>('listening');
  const [voiceReplyText, setVoiceReplyText] = useState('');
  const [voiceError, setVoiceError] = useState<ChatErrorInfo | null>(null);
  const [lastVoicePrompt, setLastVoicePrompt] = useState('');

  const abortRef = useRef<AbortController | null>(null);
  const screenRef = useRef<ScreenView>(screen);
  screenRef.current = screen;
  const activeThreadIdRef = useRef<string | null>(activeThreadId);
  activeThreadIdRef.current = activeThreadId;

  const models: GeminiModelInfo[] = useMemo(() => {
    const deprecatedGroq = /^groq:.*(allam|orpheus|whisper|playai|guard)/i;
    const defaultById = new Map(defaultModels.map((m) => [m.id, m]));
    const personalRaw = Object.values(storedKeys).flatMap((entry) =>
      (entry?.models ?? []).filter((m) => !deprecatedGroq.test(m.id)),
    );
    const groqHasVision =
      defaultModels.some((m) => m.provider === 'groq' && m.capabilities.images) ||
      personalRaw.some(
        (m) =>
          m.provider === 'groq' &&
          (m.capabilities.images || /vision|llama-4|qwen3\.8/i.test(m.rawId || m.id)),
      );

    const personal = personalRaw.map((m) => {
      const fresh = defaultById.get(m.id);
      if (fresh) {
        return { ...m, capabilities: fresh.capabilities };
      }
      if (m.provider === 'groq') {
        return {
          ...m,
          capabilities: {
            ...m.capabilities,
            images: m.capabilities.images || groqHasVision,
            pdf: true,
            voice: true,
          },
        };
      }
      return m;
    });

    const seen = new Set(personal.map((m) => m.id));
    return [
      ...personal,
      ...defaultModels.filter((m) => !seen.has(m.id) && !deprecatedGroq.test(m.id)),
    ];
  }, [defaultModels, storedKeys]);

  const hasVerifiedKey = useMemo(
    () => Object.keys(storedKeys).length > 0 || defaultModels.length > 0,
    [defaultModels.length, storedKeys],
  );

  const targetModelObj = useMemo(() => {
    if (!selectedModelId || /^groq:.*(allam|orpheus|whisper|playai|guard)/i.test(selectedModelId)) {
      return models[0] ?? null;
    }
    return models.find((m) => m.id === selectedModelId) ?? models[0] ?? null;
  }, [models, selectedModelId]);
  const selectedModel = targetModelObj;

  const effectiveModelId = selectedModel?.id || selectedModelId || '';
  const voiceAllowed = siteConfig.allowVoiceMode && hasVerifiedKey && Boolean(selectedModel);
  const voiceDisabledReason = !siteConfig.allowVoiceMode
    ? 'Voice mode is disabled by the admin.'
    : !hasVerifiedKey
      ? 'Verify an API key first to unlock Voice.'
      : 'Select a model to start Voice conversation.';

  const sttCredential = useMemo(() => {
    const groqEntry = storedKeys.groq;
    if (groqEntry?.apiKey) return { provider: 'groq' as const, apiKey: groqEntry.apiKey };
    const openAiEntry = storedKeys.openai;
    if (openAiEntry?.apiKey) return { provider: 'openai' as const, apiKey: openAiEntry.apiKey };
    return { provider: undefined, apiKey: undefined };
  }, [storedKeys]);

  const voice = useVoiceEngine({
    sessionOpen: screen === 'voice' && voiceAllowed,
    isListeningPhase: voicePhase === 'listening',
    inputLanguage: settings.inputLanguage,
    autoListenLoop: settings.autoListenLoop,
    sttProvider: sttCredential.provider,
    sttApiKey: sttCredential.apiKey,
    onTranscriptCommit: (transcript) => {
      const clean = (transcript || '').trim();
      const letters = clean.match(/[\p{L}\p{N}]/gu) ?? [];
      if (letters.length < 2) {
        voice.resetTranscript();
        return;
      }
      voice.resetTranscript();
      void startConversationTurn(clean, undefined, 'voice');
    },
  });

  // Real-time "Hey Loga" hands-free wake word (like Gemini's "Hey Google")
  const wakeWord = useWakeWord({
    enabled: Boolean(settings.wakeWordEnabled && authUser && onboardingDone && voiceAllowed),
    suspended: screen === 'voice',
    lang: settings.inputLanguage,
    onWake: (inlineCommand) => {
      unlockSpeechSynthesis();
      stopSpeaking();
      playWakeChime();
      voice.resetTranscript();
      setVoiceReplyText('');
      setVoiceError(null);
      setScreen('voice');
      if (inlineCommand && inlineCommand.trim().length >= 2) {
        setVoicePhase('thinking');
        void startConversationTurn(inlineCommand.trim(), undefined, 'voice');
      } else {
        setVoicePhase('listening');
      }
    },
  });

  const activeThread = threads.find((t) => t.id === activeThreadId) ?? null;
  const activeMessages = activeThread?.messages ?? [];

  // Apply live Theme, Font Size, Reduce Motion, and Winter Snow to root <html> element
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', settings.theme);
    root.setAttribute('data-font-size', settings.fontSize);
    root.setAttribute('data-reduce-motion', String(settings.reduceMotion));
    root.setAttribute('data-snow', settings.winterSnow === false ? 'off' : 'on');
  }, [settings.theme, settings.fontSize, settings.reduceMotion, settings.winterSnow]);

  const handleSelectModel = useCallback((id: string) => {
    setSelectedModelId(id);
    saveSelectedModelId(id);
  }, []);

  // Keep selectedModelId valid and honor settings.defaultModelId when unset
  useEffect(() => {
    if (models.length === 0) {
      if (selectedModelId) {
        setSelectedModelId('');
        saveSelectedModelId('');
      }
      return;
    }
    if (!models.some((m) => m.id === selectedModelId)) {
      const preferred =
        settings.defaultModelId && models.some((m) => m.id === settings.defaultModelId)
          ? settings.defaultModelId
          : models[0].id;
      setSelectedModelId(preferred);
      saveSelectedModelId(preferred);
    }
  }, [models, selectedModelId, settings.defaultModelId]);

  const handleVerifyProviderKey = useCallback(
    async (provider: ProviderId, rawKey: string) => {
      setModelsLoading(true);
      setModelsError(null);
      setModelsErrorCode(undefined);
      const data = await fetchProviderModels(provider, rawKey);
      setModelsLoading(false);

      if (data.error) {
        setModelsError(data.error);
        setModelsErrorCode(data.errorCode);
        return {
          ok: false,
          error: data.error,
          errorCode: data.errorCode,
        };
      }

      if (data.models.length === 0) {
        const msg = 'No chat models were returned for this API key.';
        return { ok: false, error: msg, errorCode: 'MODEL_NOT_FOUND' as ChatErrorCode };
      }

      const nextVault = saveVerifiedProviderKey(provider, rawKey, data.models);
      setStoredKeys({ ...nextVault });
      setSetupDismissed(true);

      const firstModelId = data.models[0].id;
      setSelectedModelId(firstModelId);
      saveSelectedModelId(firstModelId);

      return { ok: true, count: data.models.length };
    },
    [],
  );

  const handleRefreshProviderModels = useCallback(
    async (provider: ProviderId) => {
      const entry = storedKeys[provider];
      if (!entry?.apiKey) return;
      setModelsLoading(true);
      setModelsError(null);
      setModelsErrorCode(undefined);
      const data = await fetchProviderModels(provider, entry.apiKey);
      setModelsLoading(false);
      if (data.error) {
        setModelsError(data.error);
        setModelsErrorCode(data.errorCode);
        return;
      }
      const nextVault = updateProviderModels(provider, data.models);
      setStoredKeys({ ...nextVault });
    },
    [storedKeys],
  );

  const handleRefreshAllModels = useCallback(async () => {
    const entries = Object.values(storedKeys).filter(
      (e): e is StoredProviderKey => Boolean(e),
    );
    if (entries.length === 0) {
      setModelsError('No API keys verified yet. Add a key in Settings → API Keys.');
      setModelsErrorCode('MISSING_KEY');
      return;
    }
    setModelsLoading(true);
    setModelsError(null);
    setModelsErrorCode(undefined);
    let latestVault = { ...storedKeys };
    for (const entry of entries) {
      const data = await fetchProviderModels(entry.provider, entry.apiKey);
      if (data.error) {
        setModelsError(data.error);
        setModelsErrorCode(data.errorCode);
      } else {
        latestVault = updateProviderModels(entry.provider, data.models);
      }
    }
    setStoredKeys({ ...latestVault });
    setModelsLoading(false);
  }, [storedKeys]);

  const handleRemoveProviderKey = useCallback((provider: ProviderId) => {
    const nextVault = removeProviderKey(provider);
    setStoredKeys({ ...nextVault });
    setModelsError(null);
    setModelsErrorCode(undefined);
  }, []);

  const refreshServerDefaultModels = useCallback(async () => {
    const res = await fetchDefaultModels();
    const fresh = Array.isArray(res.models) ? res.models : [];
    setDefaultModels(fresh);
    setDefaultKeyLoaded(true);
    if (fresh.length > 0) {
      setSelectedModelId(fresh[0].id);
      saveSelectedModelId(fresh[0].id);
    } else if (Object.keys(storedKeys).length === 0) {
      setSelectedModelId('');
      saveSelectedModelId('');
    }
  }, [storedKeys]);

  // Fetch server-configured shared default models & live Admin site config once on app start
  useEffect(() => {
    let active = true;
    void fetchPublicSiteConfig().then((cfg) => {
      if (!active) return;
      setSiteConfig(cfg);
      applySiteConfigToDocument(cfg);
      setEffort(cfg.defaultEffort || 'Medium');
    });
    void fetchDefaultModels().then((res) => {
      if (!active) return;
      if (Array.isArray(res.models) && res.models.length > 0) {
        setDefaultModels(res.models);
      }
      setDefaultKeyLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    applySiteConfigToDocument(siteConfig, settings.theme);
  }, [siteConfig, settings.theme]);

  // Load isolated per-account IndexedDB & BYOK vault whenever authenticated user changes
  useEffect(() => {
    const uid = authUser?.uid;
    if (!uid || !onboardingDone) {
      return;
    }

    let cancelled = false;
    setDbScope(uid);
    setKeyStoreScope(uid);
    setNotificationScope(uid);
    loadNotifications();
    void ensureNotificationServiceWorker();

    const scopedVault = loadVault();
    setStoredKeys({ ...scopedVault });
    setSelectedModelId(loadSelectedModelId());
    setSetupOpen(
      siteConfig.allowByok &&
        defaultKeyLoaded &&
        Object.keys(scopedVault).length === 0 &&
        defaultModels.length === 0 &&
        !isSetupDismissed(),
    );

    void (async () => {
      const [
        loadedThreads,
        loadedSettings,
        loadedProfile,
        loadedMemories,
        loadedUsage,
        loaded2Fa,
        activeSessions,
      ] = await Promise.all([
        getAllConversations().catch(() => []),
        loadSettings({
          theme: siteConfig.defaultTheme,
          fontSize: siteConfig.defaultFontSize,
          responseStyle: siteConfig.defaultResponseStyle,
          language: siteConfig.defaultLanguage,
        }).catch(() => DEFAULT_SETTINGS),
        loadAccountProfile().catch(() => DEFAULT_ACCOUNT_PROFILE),
        getAllMemories().catch(() => []),
        getAllUsage().catch(() => []),
        loadTwoFactorConfig().catch(() => ({ enabled: false, secretBase32: '' })),
        registerCurrentSession().catch(() => []),
      ]);
      if (cancelled) return;

      const onboardRecord = getOnboardingRecord(uid);
      const fallbackName =
        loadedProfile.fullName || onboardRecord?.name || authUser.displayName || '';
      const mergedProfile: AccountProfile = {
        ...loadedProfile,
        firebaseUid: uid,
        fullName: fallbackName,
        callMe: loadedProfile.callMe || fallbackName.split(/\s+/)[0] || '',
        age: loadedProfile.age ?? onboardRecord?.age,
        email: loadedProfile.email || authUser.email || '',
        avatarDataUrl: loadedProfile.avatarDataUrl || authUser.photoURL || '',
      };

      let nextThreads = loadedThreads;
      try {
        const pendingRaw = sessionStorage.getItem(PENDING_FORK_SS_KEY);
        if (pendingRaw) {
          sessionStorage.removeItem(PENDING_FORK_SS_KEY);
          const snap = JSON.parse(pendingRaw) as SharedChatSnapshot;
          if (snap && Array.isArray(snap.messages) && snap.messages.length > 0) {
            const now = Date.now();
            const forkedThread: ConversationThread = {
              id: `chat-${now}-${Math.random().toString(36).slice(2, 6)}`,
              title: snap.title || 'Shared conversation',
              modelId:
                (snap.modelId && models.some((m) => m.id === snap.modelId)
                  ? snap.modelId
                  : effectiveModelId) || snap.modelId || '',
              createdAt: now,
              updatedAt: now,
              messages: snap.messages.map((m, idx) => ({
                id: `${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
                role: m.role,
                content: m.content,
                attachments: m.attachments,
                createdAt: m.createdAt || now,
              })),
            };
            await saveConversation(forkedThread).catch(() => {});
            nextThreads = [forkedThread, ...loadedThreads];
            setActiveThreadId(forkedThread.id);
            setScreen('chat');
          }
        }
      } catch {
        // Ignore invalid pending share payload
      }

      setThreads(nextThreads);
      setSettings(loadedSettings);
      setProfile(mergedProfile);
      setMemories(loadedMemories);
      setUsage(loadedUsage);
      setTwoFactor(loaded2Fa);
      setSessions(activeSessions);
      setLoadedWorkspaceUid(uid);

      // Navigate straight to a pending notification thread if cold-started from one
      if (pendingLaunchThreadIdRef.current) {
        const targetId = pendingLaunchThreadIdRef.current;
        if (nextThreads.some((t) => t.id === targetId)) {
          pendingLaunchThreadIdRef.current = null;
          setActiveThreadId(targetId);
          setScreen('chat');
        }
      }

      // Immediately pull & merge cloud history so Website & Android APK share the same chats
      void (async () => {
        setSyncStatus((s) => ({ ...s, state: 'syncing' }));
        const { merged, status } = await syncWorkspaceWithCloud(authUser, {
          threads: nextThreads,
          deletedThreadIds: loadDeletedThreadIds(uid),
          memories: loadedMemories,
          profile: mergedProfile,
        });
        if (cancelled) return;
        setSyncStatus(status);
        lastCloudPullRef.current = Date.now();
        if (status.state === 'synced') {
          setThreads(merged.threads);
          setMemories(merged.memories);
          await Promise.all([
            ...merged.threads.map((t) => saveConversation(t).catch(() => {})),
            ...merged.memories.map((m) => saveMemoryItem(m).catch(() => {})),
          ]);
          if (merged.profile) {
            setProfile(merged.profile);
            await saveAccountProfile(merged.profile).catch(() => {});
          }
          if (pendingLaunchThreadIdRef.current) {
            const targetId = pendingLaunchThreadIdRef.current;
            if (merged.threads.some((t) => t.id === targetId)) {
              pendingLaunchThreadIdRef.current = null;
              setActiveThreadId(targetId);
              setScreen('chat');
            }
          }
        }
      })();

      void syncUserDirectoryRecord({
        uid,
        fullName: mergedProfile.fullName || authUser.displayName || 'User',
        callMe: mergedProfile.callMe,
        email: mergedProfile.email || authUser.email || '',
        age: mergedProfile.age,
        workType: mergedProfile.workType,
        providerId: authUser.providerId,
        chatCount: nextThreads.length,
        messageCount: nextThreads.reduce((sum, t) => sum + t.messages.length, 0),
        isLoginEvent: true,
      });

      if (
        !loadedProfile.firebaseUid ||
        (!loadedProfile.avatarDataUrl && mergedProfile.avatarDataUrl) ||
        (!loadedProfile.fullName && mergedProfile.fullName)
      ) {
        void saveAccountProfile(mergedProfile).catch(() => {});
      }

      if (loadedSettings.defaultModelId) {
        const all = Object.values(scopedVault).flatMap((v) => v?.models ?? []);
        if (all.some((m) => m.id === loadedSettings.defaultModelId)) {
          setSelectedModelId(loadedSettings.defaultModelId);
          saveSelectedModelId(loadedSettings.defaultModelId);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authUser?.displayName, authUser?.email, authUser?.photoURL, authUser?.uid, defaultKeyLoaded, defaultModels.length, onboardingDone]);

  // Keep server Admin directory synced when user updates profile or chats
  const totalThreadMessages = useMemo(
    () => threads.reduce((sum, t) => sum + t.messages.length, 0),
    [threads],
  );
  useEffect(() => {
    const uid = authUser?.uid;
    if (!uid || !onboardingDone || loadedWorkspaceUid !== uid) return;
    const timer = window.setTimeout(() => {
      void syncUserDirectoryRecord({
        uid,
        fullName: profile.fullName || authUser.displayName || 'User',
        callMe: profile.callMe,
        email: profile.email || authUser.email || '',
        age: profile.age,
        workType: profile.workType,
        providerId: authUser.providerId,
        chatCount: threads.length,
        messageCount: totalThreadMessages,
      });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [
    authUser?.displayName,
    authUser?.email,
    authUser?.providerId,
    authUser?.uid,
    loadedWorkspaceUid,
    onboardingDone,
    profile.age,
    profile.callMe,
    profile.email,
    profile.fullName,
    profile.workType,
    threads.length,
    totalThreadMessages,
  ]);

  // Listen for Service Worker notification click routing
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onSwMessage = (event: MessageEvent) => {
      const data = event.data as
        | { type?: string; threadId?: string; actionView?: ScreenView }
        | undefined;
      if (!data || data.type !== 'LOGA_NOTIFICATION_CLICK') return;
      if (data.threadId) {
        setActiveThreadId(data.threadId);
        setScreen('chat');
      } else if (data.actionView) {
        setScreen(data.actionView);
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onSwMessage);
  }, []);

  const pushNotification = useCallback(
    (input: {
      title: string;
      body: string;
      category: NotificationCategory;
      threadId?: string;
      actionView?: ScreenView;
    }) => {
      const item = createNotificationItem(input);
      const existing = loadNotifications();
      saveNotifications([item, ...existing]);

      if (settings.notifySound) {
        playNotificationChime();
      }
      // Always deliver a real native OS / Service Worker notification (no fake in-app banner)
      void showOsNotification({
        title: item.title,
        body: item.body,
        notificationId: item.id,
        threadId: item.threadId,
        actionView: item.actionView,
        onClick: () => {
          if (item.threadId) {
            setActiveThreadId(item.threadId);
            setScreen('chat');
          } else if (item.actionView) {
            setScreen(item.actionView);
          }
        },
      });
    },
    [settings.notifySound],
  );

  // Multi-tab cross-device logout listener
  const abortActiveStream = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, []);

  const performLocalLogout = useCallback(() => {
    stopSpeaking();
    abortActiveStream();
    void signOutFirebase();
    // Preserve this account's API keys & IndexedDB workspace for next login; only clear active memory state
    setDbScope('anon');
    setKeyStoreScope('anon');
    setThreads([]);
    setMemories([]);
    setUsage([]);
    setSessions([]);
    setSettings(DEFAULT_SETTINGS);
    setProfile(DEFAULT_ACCOUNT_PROFILE);
    setTwoFactor({ enabled: false, secretBase32: '' });
    setStoredKeys({});
    setSelectedModelId('');
    setModelsError(null);
    setModelsErrorCode(undefined);
    setIsWorking(false);
    setStreamingId(null);
    setActiveThreadId(null);
    setVoicePhase('listening');
    setVoiceReplyText('');
    setVoiceError(null);
    setScreen('home');
    setSettingsOpen(false);
    setMobileDrawerOpen(false);
    setAuthUser(null);
    setOnboardingDone(false);
    setLoadedWorkspaceUid(null);
    setSetupOpen(false);
  }, [abortActiveStream]);

  const handleAuthUserReady = useCallback(
    (user: AuthUserSummary) => {
      setDbScope(user.uid);
      setKeyStoreScope(user.uid);
      setAuthUser(user);

      const record = getOnboardingRecord(user.uid);
      const done = !user.isNewUser && Boolean(record?.completed);
      setOnboardingDone(done);

      if (done) {
        const scopedVault = loadVault();
        setStoredKeys({ ...scopedVault });
        setSelectedModelId(loadSelectedModelId());
        setSetupOpen(
          siteConfig.allowByok &&
            defaultKeyLoaded &&
            Object.keys(scopedVault).length === 0 &&
            defaultModels.length === 0 &&
            !isSetupDismissed(),
        );
      }
    },
    [defaultKeyLoaded, defaultModels.length],
  );

  const handleCompleteOnboarding = useCallback(
    async ({ uid, name, age }: { uid: string; name: string; age: number }) => {
      setDbScope(uid);
      setKeyStoreScope(uid);
      const existing = await loadAccountProfile().catch(() => DEFAULT_ACCOUNT_PROFILE);
      const firstName = name.trim().split(/\s+/)[0] || name.trim();
      const nextProfile: AccountProfile = {
        ...existing,
        firebaseUid: uid,
        fullName: name.trim(),
        callMe: firstName,
        age,
        email: existing.email || authUser?.email || '',
        avatarDataUrl: existing.avatarDataUrl || authUser?.photoURL || '',
        updatedAt: Date.now(),
      };
      setProfile(nextProfile);
      await saveAccountProfile(nextProfile).catch(() => {});
      updateBiometricAccountMetadata(uid, {
        displayName: nextProfile.fullName,
        email: nextProfile.email,
        photoURL: nextProfile.avatarDataUrl,
      });
      if (authUser && authUser.providerId === 'biometric') {
        persistActiveBiometricSession({
          ...authUser,
          displayName: nextProfile.fullName,
          email: nextProfile.email,
          photoURL: nextProfile.avatarDataUrl,
          isNewUser: false,
        });
      }
      setOnboardingDone(true);
      const scopedVault = loadVault();
      setStoredKeys({ ...scopedVault });
      setSelectedModelId(loadSelectedModelId());
      setSetupOpen(
        siteConfig.allowByok &&
          defaultKeyLoaded &&
          Object.keys(scopedVault).length === 0 &&
          defaultModels.length === 0 &&
          !isSetupDismissed(),
      );
    },
    [authUser, defaultKeyLoaded, defaultModels.length],
  );

  useEffect(() => {
    let active = true;
    void checkGoogleRedirectResult().then((redirectUser) => {
      if (!active || !redirectUser) return;
      handleAuthUserReady(redirectUser);
    });
    const unsubscribe = subscribeFirebaseAuth((fbUser) => {
      if (!active) return;
      if (fbUser) {
        handleAuthUserReady(fbUser);
      } else {
        setAuthUser(null);
        setOnboardingDone(false);
      }
      setAuthReady(true);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [handleAuthUserReady]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (authUser?.uid && e.key === `${FORCE_LOGOUT_LS_KEY}_${authUser.uid}`) {
        performLocalLogout();
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [authUser?.uid, performLocalLogout]);

  // Detect mobile soft keyboard opening & hide bottom navigation bar smoothly
  useEffect(() => {
    const root = document.documentElement;
    let baselineHeight = window.visualViewport?.height || window.innerHeight;
    let blurTimer: number | null = null;

    const isEditable = (el: EventTarget | null): boolean => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable;
    };

    const isMobileLike = () => window.innerWidth < 1024 || isNativeApp();

    const syncKbState = (forceFocused?: boolean) => {
      if (!isMobileLike()) {
        root.removeAttribute('data-kb-open');
        return;
      }
      const vvHeight = window.visualViewport?.height || window.innerHeight;
      if (vvHeight > baselineHeight) baselineHeight = vvHeight;
      const shrunk = baselineHeight - vvHeight > 110;
      const focused =
        forceFocused !== undefined ? forceFocused : isEditable(document.activeElement);
      if (focused || shrunk) {
        root.setAttribute('data-kb-open', 'true');
      } else {
        root.removeAttribute('data-kb-open');
      }
    };

    const onFocusIn = (e: FocusEvent) => {
      if (!isEditable(e.target)) return;
      if (blurTimer) {
        window.clearTimeout(blurTimer);
        blurTimer = null;
      }
      syncKbState(true);
    };

    const onFocusOut = () => {
      if (blurTimer) window.clearTimeout(blurTimer);
      blurTimer = window.setTimeout(() => {
        syncKbState(isEditable(document.activeElement));
      }, 90);
    };

    const onViewportChange = () => syncKbState();

    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    window.addEventListener('resize', onViewportChange);
    window.visualViewport?.addEventListener('resize', onViewportChange);

    return () => {
      if (blurTimer) window.clearTimeout(blurTimer);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      window.removeEventListener('resize', onViewportChange);
      window.visualViewport?.removeEventListener('resize', onViewportChange);
      root.removeAttribute('data-kb-open');
    };
  }, []);

  // Handle incoming deep links (/share/<id>), notification taps (cold start & warm resume), and ?thread= query param
  useEffect(() => {
    const applyLaunchAction = (action: NativeLaunchAction) => {
      if (action.type === 'share' && action.shareId) {
        setSettingsOpen(false);
        setMobileDrawerOpen(false);
        setRouteShareId(action.shareId);
        try {
          window.history.pushState({}, '', `/share/${action.shareId}`);
        } catch {
          // Ignore pushState restrictions inside WebView
        }
      } else if (action.type === 'notification') {
        setRouteShareId(null);
        setIsAdminRoute(false);
        setSettingsOpen(false);
        setMobileDrawerOpen(false);
        if (action.threadId) {
          pendingLaunchThreadIdRef.current = action.threadId;
          setActiveThreadId(action.threadId);
          setScreen('chat');
        } else if (action.actionView) {
          setScreen(action.actionView as ScreenView);
        }
      }
    };

    try {
      const qs = new URLSearchParams(window.location.search);
      const threadParam = qs.get('thread');
      if (threadParam) {
        pendingLaunchThreadIdRef.current = threadParam;
        setActiveThreadId(threadParam);
        setScreen('chat');
        window.history.replaceState({}, '', window.location.pathname);
      }
    } catch {
      // Ignore query parse error
    }

    void consumePendingNativeLaunch().then((action) => {
      if (action) applyLaunchAction(action);
    });
    const unsub = subscribeNativeLaunch(applyLaunchAction);
    return () => unsub();
  }, []);

  // Check whether this APK is the standalone Loga ML Admin app (in.loganathanm.admin)
  useEffect(() => {
    if (!isNativeApp()) {
      setAppModeReady(true);
      return;
    }
    let active = true;
    void getNativeAppInfo().then((info) => {
      if (!active) return;
      if (info.isAdminApp) {
        setIsStandaloneAdminApp(true);
        setIsAdminRoute(true);
      }
      setAppModeReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Check for Software Update on startup AND subscribe in real time via Firestore (user app only)
  useEffect(() => {
    if (isStandaloneAdminApp || !appModeReady) return;
    let active = true;
    void fetchAvailableAppUpdate().then((res) => {
      if (!active) return;
      setInstalledVersionName(res.current.versionName);
      if (res.hasUpdate && res.update) {
        setAvailableUpdate(res.update);
        setUpdateModalOpen(true);
      }
    });

    // Live listener: pop up Software Update immediately whenever Admin publishes a newer version
    const unsubUpdate = subscribeAppUpdateRealtime((remoteUpdate) => {
      if (!active || !remoteUpdate) return;
      void getCurrentAppVersion().then((current) => {
        if (!active) return;
        setInstalledVersionName(current.versionName);
        if (isUpdateNewer(remoteUpdate, current)) {
          if (remoteUpdate.mandatory || !isUpdateDismissedRecently(remoteUpdate.versionName)) {
            setAvailableUpdate(remoteUpdate);
            setUpdateModalOpen(true);
          }
        }
      });
    });

    // Live listener: apply branding / headline / announcement / maintenance updates immediately
    const unsubConfig = subscribeSiteConfigRealtime((remoteCfg) => {
      if (!active) return;
      setSiteConfig((prev) => {
        const merged = { ...prev, ...remoteCfg };
        applySiteConfigToDocument(merged);
        return merged;
      });
    });

    return () => {
      active = false;
      unsubUpdate();
      unsubConfig();
    };
  }, [appModeReady, isStandaloneAdminApp]);

  const handleCheckForUpdates = useCallback(async () => {
    const res = await fetchAvailableAppUpdate({ ignoreDismiss: true });
    setInstalledVersionName(res.current.versionName);
    if (res.update && res.hasUpdate) {
      setAvailableUpdate(res.update);
      setUpdateModalOpen(true);
    } else if (res.update) {
      setAvailableUpdate({ ...res.update });
      window.alert(`You're on the latest version (v${res.current.versionName}).`);
    } else {
      window.alert(`You're up to date (v${res.current.versionName}).`);
    }
  }, []);

  // Trigger bidirectional Cloud Sync (pull + merge + push)
  const triggerCloudSync = useCallback(
    async (opts?: { changedThreadIds?: string[]; silent?: boolean }) => {
      if (!authUser || !onboardingDone) return;
      if (!opts?.silent) setSyncStatus((s) => ({ ...s, state: 'syncing' }));
      const [localThreads, localMemories, localProfile] = await Promise.all([
        getAllConversations().catch(() => [] as ConversationThread[]),
        getAllMemories().catch(() => [] as MemoryItem[]),
        loadAccountProfile().catch(() => null),
      ]);
      const { merged, status } = await syncWorkspaceWithCloud(
        authUser,
        {
          threads: localThreads,
          deletedThreadIds: loadDeletedThreadIds(authUser.uid),
          memories: localMemories,
          profile: localProfile,
        },
        opts?.changedThreadIds,
      );
      setSyncStatus(status);
      lastCloudPullRef.current = Date.now();
      if (status.state === 'synced') {
        setThreads(merged.threads);
        setMemories(merged.memories);
        await Promise.all([
          ...merged.threads.map((t) => saveConversation(t).catch(() => {})),
          ...merged.memories.map((m) => saveMemoryItem(m).catch(() => {})),
        ]);
        if (merged.profile) {
          setProfile(merged.profile);
          await saveAccountProfile(merged.profile).catch(() => {});
        }
      }
    },
    [authUser, onboardingDone],
  );

  // Auto-pull latest chats when user switches back from Website <-> Android App
  useEffect(() => {
    if (!authUser || !onboardingDone) return;
    const onResume = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastCloudPullRef.current < 15_000) return;
      void triggerCloudSync({ silent: true });
    };
    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('focus', onResume);
    return () => {
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('focus', onResume);
    };
  }, [authUser, onboardingDone, triggerCloudSync]);

  // Global keyboard shortcuts: Ctrl/Cmd+K (search chats) & Ctrl/Cmd+, (Settings)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (window.innerWidth >= 1024) {
          setDesktopSidebarCollapsed(false);
        } else {
          setMobileDrawerOpen(true);
        }
        setFocusSearchTick((t) => t + 1);
      } else if ((e.ctrlKey || e.metaKey) && e.key === ',') {
        e.preventDefault();
        setSettingsOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const persistThread = useCallback(
    async (thread: ConversationThread) => {
      setThreads((prev) => {
        const exists = prev.some((t) => t.id === thread.id);
        const next = exists
          ? prev.map((t) => (t.id === thread.id ? thread : t))
          : [thread, ...prev];
        return [...next].sort((a, b) => b.updatedAt - a.updatedAt);
      });
      await saveConversation(thread).catch(() => {});
      if (authUser && onboardingDone) {
        if (cloudSyncTimerRef.current) window.clearTimeout(cloudSyncTimerRef.current);
        cloudSyncTimerRef.current = window.setTimeout(() => {
          void triggerCloudSync({ changedThreadIds: [thread.id], silent: true });
        }, 900);
      }
    },
    [authUser, onboardingDone, triggerCloudSync],
  );

  const openSettingsAt = useCallback((section: SettingsSectionId) => {
    setSettingsSection(section);
    setSettingsOpen(true);
  }, []);

  const handleUpdateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        void saveSettings(next).catch(() => {});
        return next;
      });
      if (patch.defaultModelId && models.some((m) => m.id === patch.defaultModelId)) {
        handleSelectModel(patch.defaultModelId);
      }
    },
    [handleSelectModel, models],
  );

  const handleUpdateProfile = useCallback(
    async (next: AccountProfile) => {
      setProfile(next);
      await saveAccountProfile(next).catch(() => {});
      void triggerCloudSync({ silent: true });
    },
    [triggerCloudSync],
  );

  const handleAddMemory = useCallback(async (text: string, source: 'auto' | 'manual' = 'manual') => {
    const item: MemoryItem = {
      id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: text.trim(),
      source,
      createdAt: Date.now(),
    };
    setMemories((prev) => [item, ...prev]);
    await saveMemoryItem(item).catch(() => {});
  }, []);

  const handleDeleteMemory = useCallback(async (id: string) => {
    setMemories((prev) => prev.filter((m) => m.id !== id));
    await deleteMemoryItem(id).catch(() => {});
  }, []);

  const handleClearMemories = useCallback(async () => {
    setMemories([]);
    await clearAllMemories().catch(() => {});
  }, []);

  const handleSaveTwoFactor = useCallback(async (next: TwoFactorConfig) => {
    setTwoFactor(next);
    await saveTwoFactorConfig(next).catch(() => {});
  }, []);

  const handleRevokeSession = useCallback(async (id: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== id));
    await revokeSessionById(id).catch(() => {});
  }, []);

  const handleSignOutAllDevices = useCallback(async () => {
    await clearAllSessions().catch(() => {});
    setSessions([]);
    if (authUser?.uid) {
      try {
        window.localStorage.setItem(
          `${FORCE_LOGOUT_LS_KEY}_${authUser.uid}`,
          String(Date.now()),
        );
      } catch {
        // Ignore
      }
    }
    performLocalLogout();
  }, [authUser?.uid, performLocalLogout]);

  const handleResetUsage = useCallback(async () => {
    setUsage([]);
    await clearAllUsage().catch(() => {});
  }, []);

  const handleClearAllLocalData = useCallback(async () => {
    abortActiveStream();
    stopSpeaking();
    const uid = authUser?.uid || profile.firebaseUid || '';
    if (uid) {
      setDbScope(uid);
      setKeyStoreScope(uid);
      clearOnboardingRecord(uid);
      removeBiometricsForUid(uid);
    }
    clearAllBrowserKeys();
    await clearAllLocalDbData().catch(() => {});
    void signOutFirebase();
    setDbScope('anon');
    setKeyStoreScope('anon');
    setThreads([]);
    setActiveThreadId(null);
    setStoredKeys({});
    setSelectedModelId('');
    setSettings(DEFAULT_SETTINGS);
    setProfile(DEFAULT_ACCOUNT_PROFILE);
    setMemories([]);
    setUsage([]);
    setSessions([]);
    setTwoFactor({ enabled: false, secretBase32: '' });
    setAuthUser(null);
    setOnboardingDone(false);
    setLoadedWorkspaceUid(null);
    setSetupOpen(false);
    setSettingsOpen(false);
    setMobileDrawerOpen(false);
    setIsWorking(false);
    setStreamingId(null);
    setScreen('home');
  }, [abortActiveStream, authUser?.uid, profile.firebaseUid]);

  const executeAssistantTurn = useCallback(
    async (
      baseThread: ConversationThread,
      assistantMsgId: string,
      opts: {
        voiceMode: boolean;
        shouldAutoTitle?: boolean;
        firstPrompt?: string;
        effort?: PromptEffort;
        webSearch?: boolean;
        commandKey?: string;
      },
    ) => {
      abortActiveStream();
      setIsWorking(true);
      setStreamingId(assistantMsgId);

      const controller = new AbortController();
      abortRef.current = controller;

      const targetModelId = baseThread.modelId || effectiveModelId;
      const targetModelObj = models.find((m) => m.id === targetModelId) ?? selectedModel;
      const provider = targetModelObj?.provider;
      const apiKey = provider ? storedKeys[provider]?.apiKey : undefined;
      const useServerDefault = Boolean(
        !apiKey &&
          provider &&
          (targetModelObj?.isServerDefault || defaultModels.some((m) => m.provider === provider)),
      );

      const conversationSoFar = baseThread.messages
        .filter((m) => m.id !== assistantMsgId && !m.error)
        .map((m) => ({
          role: m.role,
          content: m.content,
          attachments: m.attachments,
        }));

      let accumulated = '';
      let latestTitle = baseThread.title;
      let latestThread = baseThread;
      let pendingRaf = 0;

      const flushStreamUi = () => {
        pendingRaf = 0;
        if (opts.voiceMode) {
          setVoiceReplyText(accumulated);
        }
        latestThread = {
          ...latestThread,
          title: latestTitle,
          updatedAt: Date.now(),
          messages: latestThread.messages.map((m) =>
            m.id === assistantMsgId ? { ...m, content: accumulated, error: undefined } : m,
          ),
        };
        setThreads((prev) =>
          prev.map((t) =>
            t.id === latestThread.id ? { ...latestThread, title: latestTitle } : t,
          ),
        );
      };

      if (opts.shouldAutoTitle && opts.firstPrompt && provider && (apiKey || useServerDefault)) {
        void requestAutoTitle(
          opts.firstPrompt,
          targetModelObj?.id,
          provider,
          apiKey,
          useServerDefault,
        ).then(
          (title) => {
            latestTitle = title;
            latestThread = { ...latestThread, title };
            setThreads((prev) =>
              prev.map((t) => {
                if (t.id !== baseThread.id) return t;
                const renamed = { ...t, title };
                void saveConversation(renamed).catch(() => {});
                return renamed;
              }),
            );
          },
        );
      }

      try {
        await streamChatReply({
          provider,
          apiKey,
          useServerDefault,
          messages: conversationSoFar,
          model: targetModelObj?.id || targetModelId,
          customInstructions: settings.customInstructions,
          personalization: {
            callMe: profile.callMe,
            workType: profile.workType,
            responseStyle: settings.responseStyle,
            language: settings.language,
            memories: settings.memoryEnabled ? memories.map((m) => m.text) : [],
          },
          effort: opts.effort ?? effort,
          webSearch: opts.webSearch ?? activeSources.includes('web'),
          commandKey: opts.commandKey,
          voiceMode: opts.voiceMode,
          enabledPlugins: settings.enabledPlugins,
          signal: controller.signal,
          onToken: (chunk) => {
            accumulated += chunk;
            if (!pendingRaf) {
              pendingRaf = window.requestAnimationFrame(flushStreamUi);
            }
          },
          onUsage: (stats) => {
            if (targetModelObj) {
              void recordModelUsage({
                modelId: targetModelObj.id,
                displayName: targetModelObj.displayName,
                provider: targetModelObj.provider,
                inputTokens: stats.inputTokens,
                outputTokens: stats.outputTokens,
              })
                .then(setUsage)
                .catch(() => {});
            }
          },
        });

        if (pendingRaf) {
          window.cancelAnimationFrame(pendingRaf);
        }
        flushStreamUi();

        await saveConversation(latestThread).catch(() => {});

        // Real OS notifications: ONLY when user is away from that chat/voice screen (went back, switched chat, or tab hidden)
        const responseNotifyMode =
          settings.notifyResponses ?? (settings.notifyLongReply ? 'smart' : 'off');
        const trimmedReply = accumulated.trim();
        const isTabHidden = typeof document !== 'undefined' && document.hidden;
        const isViewingThisThread =
          !isTabHidden &&
          ((opts.voiceMode && screenRef.current === 'voice') ||
            (screenRef.current === 'chat' && activeThreadIdRef.current === latestThread.id));
        const shouldNotifyReply =
          !controller.signal.aborted &&
          trimmedReply.length > 0 &&
          responseNotifyMode !== 'off' &&
          !isViewingThisThread;

        if (shouldNotifyReply) {
          pushNotification({
            title: `${siteConfig.appName} finished replying`,
            body:
              trimmedReply.slice(0, 140) + (trimmedReply.length > 140 ? '…' : ''),
            category: 'response',
            threadId: latestThread.id,
            actionView: opts.voiceMode ? 'voice' : 'chat',
          });
        }

        if (opts.voiceMode && screenRef.current === 'voice' && !controller.signal.aborted) {
          setVoicePhase('speaking');
          speakText(accumulated, {
            voiceName: settings.voiceName,
            voicePersonaId: settings.voicePersonaId,
            rate: settings.voiceRate,
            emotionMode: settings.voiceEmotion,
            expressive: settings.voiceExpressiveMode !== false,
            lang:
              voice.detectedLanguage ||
              (settings.inputLanguage === 'auto' ? undefined : settings.inputLanguage),
            onEnd: () => {
              if (screenRef.current !== 'voice') return;
              if (settings.autoListenLoop) {
                voice.resetTranscript();
                setVoiceReplyText('');
                setVoicePhase('listening');
              } else {
                setVoicePhase('listening');
              }
            },
            onError: () => {
              if (screenRef.current === 'voice') {
                voice.resetTranscript();
                setVoicePhase('listening');
              }
            },
          });
        }
      } catch (err) {
        if (controller.signal.aborted) {
          await saveConversation({ ...latestThread, title: latestTitle }).catch(() => {});
          return;
        }
        const errInfo: ChatErrorInfo =
          err instanceof ChatStreamError
            ? { code: err.code, message: err.message }
            : {
                code: 'UPSTREAM_ERROR',
                message: err instanceof Error ? err.message : 'Unexpected failure.',
              };

        latestThread = {
          ...latestThread,
          title: latestTitle,
          updatedAt: Date.now(),
          messages: latestThread.messages.map((m) =>
            m.id === assistantMsgId ? { ...m, error: errInfo } : m,
          ),
        };
        await persistThread(latestThread);

        if (opts.voiceMode && screenRef.current === 'voice') {
          setVoiceError(errInfo);
          setVoicePhase('error');
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          setIsWorking(false);
          setStreamingId(null);
        }
      }
    },
    [
      abortActiveStream,
      defaultModels,
      effectiveModelId,
      memories,
      models,
      persistThread,
      profile.callMe,
      profile.workType,
      pushNotification,
      selectedModel,
      settings.autoListenLoop,
      settings.customInstructions,
      settings.enabledPlugins,
      settings.inputLanguage,
      settings.language,
      settings.memoryEnabled,
      settings.notifyLongReply,
      settings.notifyResponses,
      settings.responseStyle,
      settings.voiceEmotion,
      settings.voiceExpressiveMode,
      settings.voiceName,
      settings.voicePersonaId,
      settings.voiceRate,
      siteConfig.appName,
      storedKeys,
      voice,
    ],
  );

  const startConversationTurn = useCallback(
    async (
      text: string,
      attachments: AttachmentItem[] | undefined,
      mode: 'chat' | 'voice',
      meta?: PromptBarSendMeta,
    ) => {
      if (settings.memoryEnabled) {
        const extracted = extractMemoriesFromPrompt(text);
        for (const snippet of extracted) {
          const alreadyExists = memories.some(
            (m) => m.text.toLowerCase() === snippet.toLowerCase(),
          );
          if (!alreadyExists) {
            void handleAddMemory(snippet, 'auto');
          }
        }
      }

      const now = Date.now();
      const userMsg: ChatMessage = {
        id: `u-${now}`,
        role: 'user',
        content: text,
        attachments,
        createdAt: now,
      };
      const assistantMsgId = `a-${now + 1}`;
      const placeholderMsg: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        createdAt: now + 1,
      };

      const isBrandNew = !activeThread;
      const targetThread: ConversationThread = activeThread
        ? {
            ...activeThread,
            modelId: effectiveModelId || activeThread.modelId,
            updatedAt: now,
            messages: [...activeThread.messages, userMsg, placeholderMsg],
          }
        : {
            id: `chat-${now}`,
            title: text.trim().split(/\s+/).slice(0, 5).join(' ') || 'New conversation',
            modelId: effectiveModelId,
            createdAt: now,
            updatedAt: now,
            messages: [userMsg, placeholderMsg],
          };

      setActiveThreadId(targetThread.id);
      await persistThread(targetThread);

      if (mode === 'chat') {
        setScreen('chat');
      } else {
        setLastVoicePrompt(text);
        setVoiceError(null);
        setVoiceReplyText('');
        setVoicePhase('thinking');
      }

      // Ask OS notification permission once on user send gesture if not yet decided
      if (
        (settings.notifyResponses ?? (settings.notifyLongReply ? 'smart' : 'off')) !== 'off'
      ) {
        if (isNativeApp()) {
          void getNotificationStatusAsync().then((st) => {
            if (st === 'default') void requestBrowserNotificationPermission();
          });
        } else if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
          void requestBrowserNotificationPermission();
        }
      }

      await executeAssistantTurn(targetThread, assistantMsgId, {
        voiceMode: mode === 'voice',
        shouldAutoTitle: isBrandNew,
        firstPrompt: text,
        effort: meta?.effort ?? effort,
        webSearch: meta?.activeSources?.includes('web') ?? activeSources.includes('web'),
        commandKey: meta?.commandKey,
      });
    },
    [
      activeSources,
      activeThread,
      effort,
      effectiveModelId,
      executeAssistantTurn,
      handleAddMemory,
      memories,
      persistThread,
      settings.memoryEnabled,
    ],
  );

  const handleRegenerate = async (assistantMessageId: string) => {
    if (!activeThread || isWorking) return;
    const idx = activeThread.messages.findIndex((m) => m.id === assistantMessageId);
    if (idx < 0) return;

    const freshAssistant: ChatMessage = {
      id: `a-${Date.now()}`,
      role: 'assistant',
      content: '',
      createdAt: Date.now(),
    };
    const truncated: ConversationThread = {
      ...activeThread,
      modelId: effectiveModelId || activeThread.modelId,
      updatedAt: Date.now(),
      messages: [...activeThread.messages.slice(0, idx), freshAssistant],
    };

    await persistThread(truncated);
    await executeAssistantTurn(truncated, freshAssistant.id, { voiceMode: false });
  };

  const handleEditAndResend = async (userMessageId: string, newContent: string) => {
    if (!activeThread || isWorking) return;
    const idx = activeThread.messages.findIndex((m) => m.id === userMessageId);
    if (idx < 0) return;

    const editedUser: ChatMessage = {
      ...activeThread.messages[idx],
      content: newContent,
      createdAt: Date.now(),
    };
    const freshAssistant: ChatMessage = {
      id: `a-${Date.now() + 1}`,
      role: 'assistant',
      content: '',
      createdAt: Date.now() + 1,
    };
    const updated: ConversationThread = {
      ...activeThread,
      modelId: effectiveModelId || activeThread.modelId,
      updatedAt: Date.now(),
      messages: [...activeThread.messages.slice(0, idx), editedUser, freshAssistant],
    };

    await persistThread(updated);
    await executeAssistantTurn(updated, freshAssistant.id, { voiceMode: false });
  };

  const handleSetFeedback = async (messageId: string, feedback: FeedbackRating) => {
    if (!activeThread) return;
    const updated: ConversationThread = {
      ...activeThread,
      messages: activeThread.messages.map((m) =>
        m.id === messageId ? { ...m, feedback } : m,
      ),
    };
    await persistThread(updated);
  };

  const handleNewChat = () => {
    stopSpeaking();
    // Let any in-flight reply keep finishing in the background so it can notify when done
    setIsWorking(false);
    setStreamingId(null);
    setActiveThreadId(null);
    if (settings.defaultModelId && models.some((m) => m.id === settings.defaultModelId)) {
      handleSelectModel(settings.defaultModelId);
    }
    voice.resetTranscript();
    setVoicePhase('listening');
    setScreen('home');
  };

  const handleCloseToHome = () => {
    stopSpeaking();
    // Let any in-flight reply keep finishing in the background so it can notify when done
    setIsWorking(false);
    setStreamingId(null);
    setActiveThreadId(null);
    voice.resetTranscript();
    setVoicePhase('listening');
    setVoiceReplyText('');
    setVoiceError(null);
    setScreen('home');
  };

  const handleSelectThread = (thread: ConversationThread) => {
    stopSpeaking();
    // Let any in-flight reply keep finishing in the background so it can notify when done
    setIsWorking(false);
    setStreamingId(null);
    setActiveThreadId(thread.id);
    if (thread.modelId && models.some((m) => m.id === thread.modelId)) {
      handleSelectModel(thread.modelId);
    }
    setScreen('chat');
  };

  const handleRenameThread = async (id: string, title: string) => {
    const existing = threads.find((t) => t.id === id);
    if (!existing) return;
    await persistThread({ ...existing, title });
  };

  const handleDeleteThread = async (id: string) => {
    setThreads((prev) => prev.filter((t) => t.id !== id));
    if (activeThreadId === id) {
      setActiveThreadId(null);
      if (screen === 'chat') setScreen('home');
    }
    await deleteConversation(id).catch(() => {});
    if (authUser?.uid) {
      recordDeletedThreadId(authUser.uid, id);
      void deleteThreadFromCloud(authUser, id);
    }
  };

  const handleDeleteAllChats = async () => {
    abortActiveStream();
    setThreads([]);
    setActiveThreadId(null);
    setScreen('home');
    await clearAllConversations().catch(() => {});
  };

  const openVoiceMode = () => {
    if (!voiceAllowed) return;
    unlockSpeechSynthesis();
    stopSpeaking();
    voice.resetTranscript();
    setVoiceReplyText('');
    setVoiceError(null);
    setVoicePhase('listening');
    setScreen('voice');
  };

  const navigateToPath = useCallback((path: string) => {
    if (typeof window === 'undefined') return;
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setRouteShareId(parseShareIdFromLocation());
    setIsAdminRoute(parseAdminRouteFromLocation());
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRouteShareId(parseShareIdFromLocation());
      setIsAdminRoute(parseAdminRouteFromLocation());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleContinueSharedConversation = useCallback(
    async (snap: SharedChatSnapshot) => {
      if (!authUser || !onboardingDone) {
        try {
          sessionStorage.setItem(PENDING_FORK_SS_KEY, JSON.stringify(snap));
        } catch {
          // Ignore storage failure
        }
        navigateToPath('/');
        return;
      }

      const now = Date.now();
      const forked: ConversationThread = {
        id: `chat-${now}-${Math.random().toString(36).slice(2, 6)}`,
        title: snap.title || 'Shared conversation',
        modelId:
          (snap.modelId && models.some((m) => m.id === snap.modelId)
            ? snap.modelId
            : effectiveModelId) || snap.modelId || '',
        createdAt: now,
        updatedAt: now,
        messages: snap.messages.map((m, idx) => ({
          id: `${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          role: m.role,
          content: m.content,
          attachments: m.attachments,
          createdAt: m.createdAt || now,
        })),
      };

      setThreads((prev) => [forked, ...prev]);
      setActiveThreadId(forked.id);
      await saveConversation(forked).catch(() => {});
      setScreen('chat');
      navigateToPath('/');
    },
    [authUser, effectiveModelId, models, navigateToPath, onboardingDone],
  );

  const shareTargetThread = useMemo(
    () => threads.find((t) => t.id === shareTargetThreadId) ?? null,
    [threads, shareTargetThreadId],
  );

  const handleCreateOrUpdateThreadShare = useCallback(
    async (includeAuthor: boolean) => {
      if (!shareTargetThread) return;
      const targetModel =
        models.find((m) => m.id === shareTargetThread.modelId) ?? selectedModel;
      const modelLabel = targetModel?.displayName || shareTargetThread.modelId || 'Loga ML Ai';
      const authorFirst = (profile.callMe || profile.fullName || '').trim().split(/\s+/)[0] || '';
      const res = await createOrUpdateShare(
        shareTargetThread,
        modelLabel,
        includeAuthor ? authorFirst : undefined,
      );
      const updated: ConversationThread = {
        ...shareTargetThread,
        shareId: res.shareId,
        shareOwnerToken: res.ownerToken,
        sharedAt: res.snapshot.updatedAt,
        sharedMessageCount: shareTargetThread.messages.length,
      };
      await persistThread(updated);
    },
    [models, persistThread, profile.callMe, profile.fullName, selectedModel, shareTargetThread],
  );

  const handleDeleteThreadShare = useCallback(async () => {
    if (!shareTargetThread?.shareId || !shareTargetThread.shareOwnerToken) return;
    await deleteShareLink(shareTargetThread.shareId, shareTargetThread.shareOwnerToken);
    const updated: ConversationThread = {
      ...shareTargetThread,
      shareId: undefined,
      shareOwnerToken: undefined,
      sharedAt: undefined,
      sharedMessageCount: undefined,
    };
    await persistThread(updated);
  }, [persistThread, shareTargetThread]);

  if (!appModeReady) {
    return (
      <MotionConfig reducedMotion={settings.reduceMotion ? 'always' : 'user'}>
        <div className="relative flex min-h-dvh w-full items-center justify-center bg-[#06122B]" />
      </MotionConfig>
    );
  }

  if (isAdminRoute || isStandaloneAdminApp) {
    return (
      <MotionConfig reducedMotion={settings.reduceMotion ? 'always' : 'user'}>
        <AdminPanel
          siteConfig={siteConfig}
          defaultModels={defaultModels}
          onSiteConfigUpdated={(next) => {
            setSiteConfig(next);
            applySiteConfigToDocument(next);
          }}
          onDefaultKeyChanged={refreshServerDefaultModels}
          onOpenSharePreview={(id) => {
            if (isStandaloneAdminApp) {
              void openUserApp(`https://ai.loganathanm.in/share/${id}`);
            } else {
              navigateToPath(`/share/${id}`);
            }
          }}
          onExitAdmin={() => {
            if (isStandaloneAdminApp) {
              void openUserApp('https://ai.loganathanm.in');
            } else {
              navigateToPath('/');
            }
          }}
        />
      </MotionConfig>
    );
  }

  if (siteConfig.maintenanceMode) {
    return (
      <MotionConfig reducedMotion={settings.reduceMotion ? 'always' : 'user'}>
        <div className="relative flex min-h-dvh w-full items-center justify-center overflow-hidden bg-[#050000] p-4">
          <MoltenBackground mode="home" theme={siteConfig.defaultTheme} />
          <div className="ember-glass-strong relative z-10 w-full max-w-[440px] rounded-[28px] border border-white/[0.12] bg-[#180402]/90 p-7 text-center shadow-[0_24px_70px_rgba(0,0,0,0.8)]">
            <div className="mx-auto flex h-14 w-14 items-center justify-center overflow-hidden rounded-full bg-white/95 p-2 ring-1 ring-white/40">
              <img
                src={siteConfig.logoUrl || '/loga-ml-mark.png'}
                alt={siteConfig.appName}
                className="h-full w-full object-contain"
              />
            </div>
            <h1 className="mt-4 text-[21px] font-semibold text-[#F7EFEA]">
              {siteConfig.appName} — Maintenance
            </h1>
            <p className="mt-2 text-[14px] leading-relaxed text-[#F7EFEA]/70">
              {siteConfig.maintenanceMessage}
            </p>
          </div>
        </div>
      </MotionConfig>
    );
  }

  if (routeShareId) {
    return (
      <MotionConfig reducedMotion={settings.reduceMotion ? 'always' : 'user'}>
        <SharedChatView
          shareId={routeShareId}
          siteConfig={siteConfig}
          theme={settings.theme}
          isAuthenticated={Boolean(authUser && onboardingDone)}
          onContinueConversation={(snap) => void handleContinueSharedConversation(snap)}
          onGoHome={() => navigateToPath('/')}
        />
      </MotionConfig>
    );
  }

  if (!authReady) {
    return (
      <MotionConfig reducedMotion={settings.reduceMotion ? 'always' : 'user'}>
        <div className="relative flex min-h-dvh w-full items-center justify-center overflow-hidden bg-[#050000]">
          <MoltenBackground mode="home" theme={settings.theme} />
          <div className="relative z-10 flex flex-col items-center gap-3">
            <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-full bg-white/95 p-2 ring-1 ring-white/40 shadow-[0_8px_28px_rgba(240,122,0,0.35)]">
              <img
                src={siteConfig.logoUrl || '/loga-ml-mark.png'}
                alt={siteConfig.appName}
                className="h-full w-full object-contain"
              />
            </div>
            <span className="text-[12.5px] font-medium tracking-[0.04em] text-[#F7EFEA]/65">
              Checking session…
            </span>
          </div>
        </div>
      </MotionConfig>
    );
  }

  if (!authUser || !onboardingDone) {
    return (
      <MotionConfig reducedMotion={settings.reduceMotion ? 'always' : 'user'}>
        <LayoutGroup>
          <div className="relative min-h-dvh w-full overflow-x-hidden bg-[#020617]">
            <AnimatePresence mode="wait">
              <LoginScreen
                key="login-gate"
                siteConfig={siteConfig}
                pendingAuthUser={authUser}
                onAuthUserReady={handleAuthUserReady}
                onCompleteOnboarding={handleCompleteOnboarding}
              />
            </AnimatePresence>
          </div>
        </LayoutGroup>
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion={settings.reduceMotion ? 'always' : 'user'}>
      <LayoutGroup>
        <PhoneFrame
          siteConfig={siteConfig}
          profile={profile}
          threads={threads}
          activeThreadId={activeThreadId}
          mobileDrawerOpen={mobileDrawerOpen}
          desktopSidebarCollapsed={desktopSidebarCollapsed}
          focusSearchTick={focusSearchTick}
          voiceAllowed={voiceAllowed}
          voiceDisabledReason={voiceDisabledReason}
          hasVerifiedKey={hasVerifiedKey}
          onOpenMobileDrawer={() => setMobileDrawerOpen(true)}
          onCloseMobileDrawer={() => setMobileDrawerOpen(false)}
          onToggleDesktopSidebar={() => setDesktopSidebarCollapsed((c) => !c)}
          onNewChat={handleNewChat}
          onSelectThread={handleSelectThread}
          onRenameThread={(id, title) => void handleRenameThread(id, title)}
          onShareThread={(thread) => setShareTargetThreadId(thread.id)}
          onDeleteThread={(id) => void handleDeleteThread(id)}
          onOpenVoice={openVoiceMode}
          onOpenCode={() => setScreen('code')}
          onOpenSettings={() => openSettingsAt('account')}
          onOpenApiKeys={() => openSettingsAt('api-keys')}
          onOpenPrivacy={() => openSettingsAt('privacy')}
          onLogout={performLocalLogout}
        >
          <MoltenBackground mode={screen} theme={settings.theme} />

          <AnimatePresence initial={true}>
            {screen === 'home' && (
              <HomeScreen
                key="home"
                siteConfig={siteConfig}
                profile={profile}
                threads={threads}
                models={models}
                defaultModels={defaultModels}
                storedKeys={storedKeys}
                selectedModel={selectedModel}
                selectedModelId={effectiveModelId}
                hasVerifiedKey={hasVerifiedKey}
                onSelectModel={handleSelectModel}
                modelsLoading={modelsLoading}
                modelsError={modelsError}
                modelsErrorCode={modelsErrorCode}
                onRetryModels={() => void handleRefreshAllModels()}
                effort={effort}
                onSelectEffort={setEffort}
                activeSources={activeSources}
                onToggleSource={(key) =>
                  setActiveSources((prev) =>
                    prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
                  )
                }
                onSelectThread={handleSelectThread}
                onOpenVoice={openVoiceMode}
                sttProvider={sttCredential.provider}
                sttApiKey={sttCredential.apiKey}
                onSubmitPrompt={(text, meta) => {
                  void startConversationTurn(text, meta?.attachments, 'chat', meta);
                }}
                onOpenHistory={() => {
                  if (window.innerWidth >= 1024) {
                    setDesktopSidebarCollapsed((c) => !c);
                  } else {
                    setMobileDrawerOpen(true);
                  }
                }}
                onOpenSettings={() => openSettingsAt('account')}
                onOpenApiKeys={() => openSettingsAt('api-keys')}
                onOpenSetup={() => setSetupOpen(true)}
                onOpenCodeWorkspace={() => setScreen('code')}
              />
            )}

            {screen === 'code' && (
              <div
                key="code-desktop"
                className="absolute inset-0 z-10 flex flex-col pt-[calc(var(--safe-top)+14px)] pb-[calc(var(--safe-bottom)+18px)]"
              >
                <div className="mx-auto flex h-full w-full max-w-[1260px] flex-col">
                  <CodeWorkspace
                    selectedModel={selectedModel}
                    storedKeys={storedKeys}
                    defaultModels={defaultModels}
                    hasVerifiedKey={hasVerifiedKey}
                    onOpenApiKeys={() => openSettingsAt('api-keys')}
                    isDesktopFull
                    onExitDesktop={() => setScreen('home')}
                    onTaskComplete={({ changedFiles }) => {
                      if (settings.notifyCodeTasks === false) return;
                      const isViewingCode =
                        typeof document !== 'undefined' &&
                        !document.hidden &&
                        screenRef.current === 'code';
                      if (isViewingCode) return;
                      const summary =
                        changedFiles.length > 0
                          ? `Updated ${changedFiles.length} file${changedFiles.length === 1 ? '' : 's'}: ${changedFiles.slice(0, 3).join(', ')}`
                          : 'Code agent finished your request.';
                      pushNotification({
                        title: 'Loga ML Code task complete',
                        body: summary,
                        category: 'code',
                        actionView: 'code',
                      });
                    }}
                  />
                </div>
              </div>
            )}

            {screen === 'voice' && (
              <VoiceScreen
                key="voice"
                theme={settings.theme}
                phase={voicePhase}
                micState={voice.micState}
                engineMode={voice.engineMode}
                hasCapturedSpeech={voice.hasCapturedSpeech}
                audioLevel={voice.audioLevel}
                confirmedText={voice.confirmedText}
                pendingText={voice.pendingText}
                fallbackText={voice.fallbackText}
                assistantReplyText={voiceReplyText}
                lastUserPrompt={lastVoicePrompt}
                voiceError={voiceError}
                autoListenLoop={settings.autoListenLoop}
                hasConversationMessages={activeMessages.length > 0}
                detectedLanguage={voice.detectedLanguage || undefined}
                onFallbackChange={voice.setFallbackText}
                onTogglePause={voice.togglePause}
                onRetryMic={voice.retryMic}
                onFlushRecording={voice.flushRecording}
                onCancelThinking={() => {
                  abortActiveStream();
                  stopSpeaking();
                  setIsWorking(false);
                  setStreamingId(null);
                  voice.resetTranscript();
                  setVoiceReplyText('');
                  setVoicePhase('listening');
                }}
                onSkipSpeaking={() => {
                  stopSpeaking();
                  voice.resetTranscript();
                  setVoiceReplyText('');
                  setVoicePhase('listening');
                }}
                onRetryTurn={() => {
                  if (lastVoicePrompt) {
                    void startConversationTurn(lastVoicePrompt, undefined, 'voice');
                  } else {
                    setVoiceError(null);
                    setVoicePhase('listening');
                  }
                }}
                onOpenApiKeys={() => openSettingsAt('api-keys')}
                onClose={handleCloseToHome}
                onSwitchToChat={() => {
                  stopSpeaking();
                  setScreen('chat');
                }}
                onSend={(transcript) => {
                  voice.resetTranscript();
                  void startConversationTurn(transcript, undefined, 'voice');
                }}
              />
            )}

            {screen === 'chat' && (
              <ChatScreen
                key="chat"
                siteConfig={siteConfig}
                messages={activeMessages}
                isWorking={isWorking}
                streamingMessageId={streamingId}
                models={models}
                selectedModel={selectedModel}
                selectedModelId={effectiveModelId}
                hasVerifiedKey={hasVerifiedKey}
                onSelectModel={handleSelectModel}
                modelsLoading={modelsLoading}
                modelsError={modelsError}
                modelsErrorCode={modelsErrorCode}
                onRetryModels={() => void handleRefreshAllModels()}
                onOpenApiKeys={() => openSettingsAt('api-keys')}
                effort={effort}
                onSelectEffort={setEffort}
                activeSources={activeSources}
                onToggleSource={(key) =>
                  setActiveSources((prev) =>
                    prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
                  )
                }
                settings={settings}
                onClose={handleCloseToHome}
                onNewChat={handleNewChat}
                onShareChat={() => {
                  if (activeThreadId) setShareTargetThreadId(activeThreadId);
                }}
                onOpenHistory={() => {
                  if (window.innerWidth >= 1024) {
                    setDesktopSidebarCollapsed((c) => !c);
                  } else {
                    setMobileDrawerOpen(true);
                  }
                }}
                onOpenVoice={openVoiceMode}
                sttProvider={sttCredential.provider}
                sttApiKey={sttCredential.apiKey}
                onSendMessage={(text, meta) => {
                  void startConversationTurn(text, meta?.attachments, 'chat', meta);
                }}
                onStopGenerating={() => {
                  abortActiveStream();
                  setIsWorking(false);
                  setStreamingId(null);
                }}
                onRegenerate={(msgId) => void handleRegenerate(msgId)}
                onEditAndResend={(msgId, nextText) =>
                  void handleEditAndResend(msgId, nextText)
                }
                onSetFeedback={(msgId, fb) => void handleSetFeedback(msgId, fb)}
              />
            )}
          </AnimatePresence>

          <SetupScreen
            open={setupOpen && siteConfig.allowByok}
            onVerifyKey={handleVerifyProviderKey}
            onDismiss={() => {
              setSetupDismissed(true);
              setSetupOpen(false);
            }}
            onOpenSettingsKeys={() => openSettingsAt('api-keys')}
          />

          <ShareChatModal
            open={Boolean(shareTargetThread)}
            thread={shareTargetThread}
            modelLabel={
              models.find((m) => m.id === shareTargetThread?.modelId)?.displayName ||
              selectedModel?.displayName ||
              shareTargetThread?.modelId ||
              'Loga ML Ai'
            }
            authorDisplayName={
              (profile.callMe || profile.fullName || '').trim().split(/\s+/)[0] || ''
            }
            onCreateOrUpdate={handleCreateOrUpdateThreadShare}
            onDeleteShare={handleDeleteThreadShare}
            onOpenShareUrl={(id) => {
              setShareTargetThreadId(null);
              navigateToPath(`/share/${id}`);
            }}
            onClose={() => setShareTargetThreadId(null)}
          />

          <SettingsModal
            open={settingsOpen}
            initialSection={settingsSection}
            settings={settings}
            profile={profile}
            memories={memories}
            models={models}
            hasDefaultServerKey={defaultModels.length > 0}
            allowByok={siteConfig.allowByok}
            storedKeys={storedKeys}
            threads={threads}
            usage={usage}
            sessions={sessions}
            twoFactor={twoFactor}
            syncStatus={syncStatus}
            onSyncNow={() => triggerCloudSync()}
            onCheckForUpdates={handleCheckForUpdates}
            onUpdateSettings={handleUpdateSettings}
            onUpdateProfile={handleUpdateProfile}
            onAddMemory={(text) => handleAddMemory(text, 'manual')}
            onDeleteMemory={handleDeleteMemory}
            onClearMemories={handleClearMemories}
            onVerifyProviderKey={handleVerifyProviderKey}
            onRefreshProviderModels={handleRefreshProviderModels}
            onRemoveProviderKey={handleRemoveProviderKey}
            onLogout={performLocalLogout}
            onDeleteAccount={handleClearAllLocalData}
            onDeleteAllChats={handleDeleteAllChats}
            onClearAllLocalData={handleClearAllLocalData}
            onRevokeSession={handleRevokeSession}
            onSignOutAllDevices={handleSignOutAllDevices}
            onSaveTwoFactor={handleSaveTwoFactor}
            onResetUsage={handleResetUsage}
            onClose={() => setSettingsOpen(false)}
          />

          {/* Subtle "Hey Loga" live wake-word indicator when active */}
          <AnimatePresence>
            {settings.wakeWordEnabled && screen !== 'voice' && wakeWord.status !== 'off' && (
              <motion.button
                key="hey-loga-pill"
                type="button"
                initial={{ opacity: 0, y: 10, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.94 }}
                transition={{ duration: 0.22 }}
                onClick={openVoiceMode}
                title="Say 'Hey Loga' or tap to open Voice Mode"
                className="pointer-events-auto fixed top-[calc(var(--safe-top)+14px)] left-1/2 z-[65] hidden -translate-x-1/2 sm:inline-flex items-center gap-1.5 rounded-full border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] px-3 py-1 text-[11.5px] font-medium text-[var(--ember-text)] shadow-sm backdrop-blur-md hover:brightness-95"
              >
                <span className="relative flex h-2 w-2">
                  {wakeWord.status === 'listening' && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--ember-orange)] opacity-60" />
                  )}
                  <span
                    className={`relative inline-flex h-2 w-2 rounded-full ${
                      wakeWord.status === 'denied'
                        ? 'bg-rose-500'
                        : wakeWord.status === 'triggered'
                          ? 'bg-emerald-500'
                          : wakeWord.status === 'unsupported'
                            ? 'bg-amber-500'
                            : 'bg-[var(--ember-orange)]'
                    }`}
                  />
                </span>
                <Mic className="h-3 w-3 text-[var(--ember-orange)]" />
                <span>
                  {wakeWord.status === 'denied'
                    ? 'Mic blocked for Hey Loga'
                    : wakeWord.status === 'unsupported'
                      ? 'Wake word unavailable'
                      : wakeWord.status === 'triggered'
                        ? 'Hey Loga!'
                        : 'Say “Hey Loga”'}
                </span>
              </motion.button>
            )}
          </AnimatePresence>

          <UpdateModal
            open={updateModalOpen}
            update={availableUpdate}
            currentVersion={installedVersionName}
            onRemindLater={() => {
              if (availableUpdate?.versionName) {
                dismissUpdateForLater(availableUpdate.versionName);
              }
              setUpdateModalOpen(false);
            }}
          />

        </PhoneFrame>
      </LayoutGroup>
    </MotionConfig>
  );
}

export default App;
