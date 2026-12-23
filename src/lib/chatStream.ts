import {
  AttachmentItem,
  ChatErrorCode,
  ChatErrorInfo,
  GeminiModelInfo,
  PreferredLanguage,
  PromptEffort,
  ProviderId,
  ResponseStyle,
  TokenUsageStats,
} from '../types/ember';
import { apiUrl } from './apiConfig';

export class ChatStreamError extends Error {
  code: ChatErrorCode;

  constructor(code: ChatErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

export interface ApiModelsResponse {
  provider?: ProviderId;
  models: GeminiModelInfo[];
  errorCode?: ChatErrorCode;
  error?: string;
}

export interface DefaultModelsResponse {
  provider: ProviderId | null;
  models: GeminiModelInfo[];
  defaultKeyConfigured: boolean;
  error?: string;
}

export async function fetchDefaultModels(): Promise<DefaultModelsResponse> {
  try {
    const res = await fetch(apiUrl('/api/default-models'));
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as Partial<DefaultModelsResponse>;
      return {
        provider: errData.provider ?? null,
        models: [],
        defaultKeyConfigured: Boolean(errData.defaultKeyConfigured),
        error: errData.error,
      };
    }
    return (await res.json()) as DefaultModelsResponse;
  } catch {
    return { provider: null, models: [], defaultKeyConfigured: false };
  }
}

export async function fetchProviderModels(
  provider: ProviderId,
  apiKey: string,
): Promise<ApiModelsResponse> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      models: [],
      errorCode: 'NO_INTERNET',
      error: 'You are offline. Reconnect to verify your key and load models.',
    };
  }
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    return {
      models: [],
      errorCode: 'MISSING_KEY',
      error: 'Paste your API key before tapping Verify.',
    };
  }

  try {
    const res = await fetch(apiUrl('/api/models'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-ember-provider': provider,
        'x-ember-api-key': cleanKey,
      },
      body: JSON.stringify({ provider }),
    });
    return (await res.json()) as ApiModelsResponse;
  } catch {
    return {
      models: [],
      errorCode: 'NO_INTERNET',
      error: 'Unable to reach the Loga ML Ai proxy to verify your key.',
    };
  }
}

export async function requestAutoTitle(
  prompt: string,
  model?: string,
  provider?: ProviderId,
  apiKey?: string,
  useServerDefault = false,
): Promise<string> {
  try {
    if ((!apiKey && !useServerDefault) || !provider) throw new Error('No key');
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'x-ember-provider': provider,
    };
    if (apiKey) {
      headers['x-ember-api-key'] = apiKey;
    }
    const res = await fetch(apiUrl('/api/title'), {
      method: 'POST',
      headers,
      body: JSON.stringify({ prompt, model, provider }),
    });
    if (!res.ok) throw new Error('Title error');
    const data = (await res.json()) as { title?: string };
    return data.title?.trim() || prompt.slice(0, 40);
  } catch {
    const words = prompt.trim().split(/\s+/).slice(0, 5).join(' ');
    return words || 'New conversation';
  }
}

export interface OutgoingMessage {
  role: 'user' | 'assistant';
  content: string;
  attachments?: AttachmentItem[];
}

export interface PersonalizationContext {
  callMe?: string;
  workType?: string;
  responseStyle?: ResponseStyle;
  language?: PreferredLanguage;
  memories?: string[];
}

export interface StreamChatParams {
  provider?: ProviderId;
  apiKey?: string;
  useServerDefault?: boolean;
  messages: OutgoingMessage[];
  model?: string;
  customInstructions?: string;
  personalization?: PersonalizationContext;
  effort?: PromptEffort;
  webSearch?: boolean;
  commandKey?: string;
  voiceMode?: boolean;
  enabledPlugins?: Partial<Record<string, boolean>>;
  signal?: AbortSignal;
  onToken: (chunk: string) => void;
  onUsage?: (usage: TokenUsageStats) => void;
}

let cachedCoords: { latitude: number; longitude: number; fetchedAt: number } | null = null;
let geoAttempted = false;

async function getBrowserCoords(forcePrompt = false): Promise<{ latitude: number; longitude: number } | null> {
  if (cachedCoords && Date.now() - cachedCoords.fetchedAt < 10 * 60 * 1000) {
    return { latitude: cachedCoords.latitude, longitude: cachedCoords.longitude };
  }
  if (typeof navigator === 'undefined' || !navigator.geolocation) return null;
  if (!forcePrompt && geoAttempted) return null;

  try {
    if (!forcePrompt && navigator.permissions?.query) {
      const status = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
      if (status.state !== 'granted') return null;
    }
  } catch {
    if (!forcePrompt) return null;
  }

  geoAttempted = true;
  return await new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        cachedCoords = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          fetchedAt: Date.now(),
        };
        resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
      },
      () => resolve(null),
      { timeout: 3500, maximumAge: 300_000, enableHighAccuracy: false },
    );
  });
}

export async function streamChatReply({
  provider,
  apiKey,
  useServerDefault = false,
  messages,
  model,
  customInstructions,
  personalization,
  effort,
  webSearch,
  commandKey,
  voiceMode = false,
  enabledPlugins,
  signal,
  onToken,
  onUsage,
}: StreamChatParams): Promise<void> {
  if ((!apiKey && !useServerDefault) || !provider) {
    throw new ChatStreamError(
      'MISSING_KEY',
      'No verified API key active. Open Settings → API Keys, choose a provider, paste your key, and tap Verify.',
    );
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new ChatStreamError(
      'NO_INTERNET',
      'No internet connection detected. Check your network and tap Retry.',
    );
  }

  let res: Response;
  try {
    const now = new Date();
    const timeZone =
      Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const localDateTime = new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
      timeZone,
      timeZoneName: 'short',
    }).format(now);
    const lastUserText = [...messages].reverse().find((m) => m.role === 'user')?.content || '';
    const isWeatherQuery = /(weather|temperature|temp|climate|forecast|rain|வானிலை|மழை|வெயில்)/i.test(
      lastUserText,
    );
    const coords = await getBrowserCoords(isWeatherQuery);

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'x-ember-provider': provider,
    };
    if (apiKey) {
      headers['x-ember-api-key'] = apiKey;
    }
    res = await fetch(apiUrl('/api/chat'), {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        provider,
        customInstructions,
        personalization,
        effort,
        webSearch,
        commandKey,
        voiceMode,
        enabledPlugins,
        clientContext: {
          nowIso: now.toISOString(),
          localDateTime,
          timeZone,
          ...(coords ? { latitude: coords.latitude, longitude: coords.longitude } : {}),
        },
        messages: messages.map((m) => ({
          role: m.role,
          content: m.content,
          attachments: m.attachments?.map((a) => ({
            name: a.name,
            mimeType: a.mimeType,
            dataBase64: a.dataBase64,
            previewText: a.previewText,
          })),
        })),
      }),
      signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new ChatStreamError(
      'NO_INTERNET',
      'Could not connect to Loga ML Ai proxy. Check your internet connection or local server and retry.',
    );
  }

  if (!res.ok) {
    let code: ChatErrorCode =
      res.status === 429
        ? 'RATE_LIMIT'
        : res.status === 402
          ? 'QUOTA_EXHAUSTED'
          : res.status === 401
            ? 'INVALID_KEY'
            : 'UPSTREAM_ERROR';
    let message = `Request failed (HTTP ${res.status}).`;
    try {
      const data = (await res.json()) as Partial<ChatErrorInfo>;
      if (data.code) code = data.code;
      if ((data as { errorCode?: ChatErrorCode }).errorCode) {
        code = (data as { errorCode: ChatErrorCode }).errorCode;
      }
      if ((data as { error?: string }).error) {
        message = (data as { error: string }).error;
      }
    } catch {
      // Ignore parse error
    }
    throw new ChatStreamError(code, message);
  }

  const reader = res.body?.getReader();
  if (!reader) {
    throw new ChatStreamError('UPSTREAM_ERROR', 'Streaming response body unavailable.');
  }

  const decoder = new TextDecoder();
  let buffer = '';

  const wordQueue: string[] = [];
  let draining = false;
  let streamFinished = false;
  let resolveDrain: (() => void) | null = null;

  const waitForDrain = () =>
    new Promise<void>((resolve) => {
      if (!draining && wordQueue.length === 0) {
        resolve();
      } else {
        resolveDrain = resolve;
      }
    });

  const kickDrain = () => {
    if (draining) return;
    draining = true;

    const step = () => {
      if (signal?.aborted) {
        wordQueue.length = 0;
        draining = false;
        resolveDrain?.();
        return;
      }
      const next = wordQueue.shift();
      if (next !== undefined) {
        onToken(next);
        window.setTimeout(step, voiceMode ? 12 : 16);
        return;
      }
      draining = false;
      if (streamFinished) {
        resolveDrain?.();
      }
    };

    step();
  };

  let capturedUsage: TokenUsageStats | null = null;

  while (!signal?.aborted) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const raw = line.slice(5).trim();
      if (!raw) continue;

      let parsed: {
        delta?: string;
        done?: boolean;
        usage?: TokenUsageStats;
        error?: string;
        errorCode?: ChatErrorCode;
      };
      try {
        parsed = JSON.parse(raw) as {
          delta?: string;
          done?: boolean;
          usage?: TokenUsageStats;
          error?: string;
          errorCode?: ChatErrorCode;
        };
      } catch {
        continue;
      }

      if (parsed.error) {
        throw new ChatStreamError(parsed.errorCode || 'UPSTREAM_ERROR', parsed.error);
      }

      if (parsed.usage) {
        capturedUsage = parsed.usage;
      }

      if (typeof parsed.delta === 'string' && parsed.delta.length > 0) {
        const pieces = parsed.delta.split(/(\s+)/).filter(Boolean);
        for (let i = 0; i < pieces.length; i++) {
          const piece = pieces[i];
          if (/^\s+$/.test(piece) && wordQueue.length > 0) {
            wordQueue[wordQueue.length - 1] += piece;
          } else {
            wordQueue.push(piece);
          }
        }
        kickDrain();
      }
    }
  }

  streamFinished = true;
  if (wordQueue.length > 0 || draining) {
    await waitForDrain();
  }
  if (capturedUsage && onUsage) {
    onUsage(capturedUsage);
  }
}
