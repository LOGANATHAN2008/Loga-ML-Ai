import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractText, getDocumentProxy } from 'unpdf';
import { registerCodeWorkspaceRoutes } from './codeWorkspace.js';
import { buildRealtimeClockBlock, ClientTimeContext, tryDirectClockAnswer } from './realtime.js';
import { executeEnabledPlugins, PluginId } from './plugins.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

const app = express();
app.use(express.json({ limit: '25mb' }));

// CORS support for Capacitor Android/iOS apps (https://localhost, capacitor://localhost) and custom production domain
const ALLOWED_CORS_ORIGINS = new Set([
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
  'http://localhost:5173',
  'https://ai.loganathanm.in',
  'https://loganathanm.in',
]);
app.use((req, res, next) => {
  const origin = req.get('origin');
  if (
    origin &&
    (ALLOWED_CORS_ORIGINS.has(origin) ||
      /^https:\/\/([a-z0-9-]+\.)*loganathanm\.in$/i.test(origin) ||
      /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin) ||
      /^http:\/\/(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))\.\d+\.\d+(:\d+)?$/i.test(origin))
  ) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type,Authorization,x-ember-provider,x-ember-api-key,x-admin-token,x-share-owner-token',
    );
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

const PORT = Number(process.env.PORT || 3001);
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const OPENAI_API_BASE = 'https://api.openai.com/v1';
const ANTHROPIC_API_BASE = 'https://api.anthropic.com/v1';
const GROQ_API_BASE = 'https://api.groq.com/openai/v1';
const OPENROUTER_API_BASE = 'https://openrouter.ai/api/v1';

type ProviderId = 'gemini' | 'openai' | 'anthropic' | 'groq' | 'openrouter';

interface IncomingAttachment {
  name: string;
  mimeType: string;
  dataBase64?: string;
  previewText?: string;
}

interface IncomingMessage {
  role: 'user' | 'assistant';
  content: string;
  attachments?: IncomingAttachment[];
}

interface PersonalizationPayload {
  callMe?: string;
  workType?: string;
  responseStyle?: 'balanced' | 'concise' | 'detailed' | 'technical' | 'creative';
  language?: 'en' | 'ta' | 'es' | 'fr' | 'hi' | 'ja';
  memories?: string[];
}

type PromptEffort = 'Low' | 'Medium' | 'High' | 'Extra' | 'Max';

interface ChatRequestBody {
  messages?: IncomingMessage[];
  model?: string;
  provider?: ProviderId;
  customInstructions?: string;
  personalization?: PersonalizationPayload;
  effort?: PromptEffort;
  webSearch?: boolean;
  commandKey?: string;
  voiceMode?: boolean;
  clientContext?: ClientTimeContext;
  enabledPlugins?: Partial<Record<PluginId, boolean>>;
}

interface TitleRequestBody {
  prompt?: string;
  model?: string;
  provider?: ProviderId;
}

interface ModelCapabilities {
  images: boolean;
  pdf: boolean;
  voice: boolean;
  thinking: boolean;
  reasons: {
    images?: string;
    pdf?: string;
    voice?: string;
  };
}

interface NormalizedModel {
  id: string;
  rawId: string;
  provider: ProviderId;
  displayName: string;
  description: string;
  inputTokenLimit: number;
  outputTokenLimit: number;
  thinking: boolean;
  capabilities: ModelCapabilities;
}

type ErrorCode =
  | 'MISSING_KEY'
  | 'INVALID_KEY'
  | 'QUOTA_EXHAUSTED'
  | 'RATE_LIMIT'
  | 'MODEL_NOT_FOUND'
  | 'UNSUPPORTED_FEATURE'
  | 'NO_INTERNET'
  | 'UPSTREAM_ERROR';

const VALID_PROVIDERS = new Set<ProviderId>([
  'gemini',
  'openai',
  'anthropic',
  'groq',
  'openrouter',
]);

function parseProvider(value?: string): ProviderId | null {
  const normalized = (value || '').trim().toLowerCase() as ProviderId;
  return VALID_PROVIDERS.has(normalized) ? normalized : null;
}

function buildStrictCsp(nonce: string): string {
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    `script-src 'self' 'nonce-${nonce}' https://apis.google.com https://www.gstatic.com`,
    `style-src 'self' 'nonce-${nonce}'`,
    "img-src 'self' data: blob: https://*.googleusercontent.com https://*.ggpht.com https://*.google.com",
    "font-src 'self' data:",
    "connect-src 'self' https://*.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com",
    "frame-src 'self' https://*.firebaseapp.com https://*.web.app https://accounts.google.com",
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
  ].join('; ');
}

// Baseline strict security headers for all responses (allow OAuth popups while keeping strict isolation)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'microphone=(self), camera=(), geolocation=(), payment=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Cache-Control', 'no-store');
  next();
});

function sanitizeSecret(text: string, rawKey?: string): string {
  let clean = text.replace(
    /AIza[0-9A-Za-z_-]{10,}|AQ\.[0-9A-Za-z._-]{10,}|gsk_[0-9A-Za-z_-]{10,}|sk-or-[0-9A-Za-z_-]{10,}|sk-ant-[0-9A-Za-z_-]{10,}|sk-[0-9A-Za-z_-]{10,}/g,
    '[redacted]',
  );
  if (rawKey && rawKey.length > 6) {
    clean = clean.split(rawKey).join('[redacted]');
  }
  return clean;
}

function providerLabel(provider: ProviderId): string {
  switch (provider) {
    case 'gemini':
      return 'Gemini';
    case 'openai':
      return 'OpenAI';
    case 'anthropic':
      return 'Anthropic';
    case 'groq':
      return 'Groq';
    case 'openrouter':
      return 'OpenRouter';
  }
}

function classifyHttpError(
  status: number,
  rawBody: string,
  provider: ProviderId,
  apiKey?: string,
  retryAfterHeader?: string | null,
): { code: ErrorCode; message: string } {
  let detail = '';
  let errCode = '';
  try {
    const parsed = JSON.parse(rawBody) as {
      error?: { message?: string; code?: string; type?: string };
      message?: string;
    };
    detail = sanitizeSecret(parsed?.error?.message || parsed?.message || '', apiKey);
    errCode = String(parsed?.error?.code || parsed?.error?.type || '');
  } catch {
    detail = sanitizeSecret(rawBody.slice(0, 260), apiKey);
  }

  const label = providerLabel(provider);
  const combined = `${errCode} ${detail}`.toLowerCase();

  // Invalid or revoked API keys
  if (
    status === 401 ||
    errCode === 'invalid_api_key' ||
    errCode === 'authentication_error' ||
    /api key not valid|api_key_invalid|invalid api key|incorrect api key|invalid x-api-key|invalid token|unauthenticated|revoked/i.test(
      combined,
    )
  ) {
    return {
      code: 'INVALID_KEY',
      message: `${label} rejected your API key. Double-check the key in Settings → API Keys and verify again.${detail ? ` (${detail})` : ''}`,
    };
  }

  // Quota exhausted / billing depleted (note OpenAI & Gemini also use 429 for exhausted credits or limit: 0;
  // per-model Groq RPD/TPM limits are rate limits rather than exhausted account credits)
  const isPerModelRateLimit = /rate limit reached for model|tokens per minute|requests per day|requests per minute/i.test(
    combined,
  );
  if (
    status === 402 ||
    errCode === 'insufficient_quota' ||
    (!isPerModelRateLimit &&
      /insufficient_quota|exceeded your current quota|credit balance is too low|insufficient credits|requires more credits|free tier is not available|billing|limit:\s*0|spending limit|monthly limit reached/i.test(
        combined,
      ))
  ) {
    if (provider === 'gemini' && /free tier is not available|limit:\s*0/i.test(combined)) {
      return {
        code: 'QUOTA_EXHAUSTED',
        message: `Google blocked Free Tier on this Cloud project (limit: 0). Quick fix: create a key in a NEW standalone Google AI Studio project (don't select a Firebase project), OR use Groq (100% free, no card required).${detail ? ` (${detail})` : ''}`,
      };
    }
    return {
      code: 'QUOTA_EXHAUSTED',
      message: `${label} quota or credit balance is exhausted for this key. Check billing/usage on ${label} or switch to another key in Settings → API Keys.${detail ? ` (${detail})` : ''}`,
    };
  }

  if (status === 403) {
    return {
      code: 'INVALID_KEY',
      message: `${label} denied access for this key or project.${detail ? ` (${detail})` : ''}`,
    };
  }

  if (status === 413) {
    return {
      code: 'RATE_LIMIT',
      message: `${label} request exceeded the model's per-minute token size limit. Try a shorter message/PDF or another model.${detail ? ` (${detail})` : ''}`,
    };
  }

  if (status === 429) {
    const retryNote = retryAfterHeader ? ` Try again in ~${retryAfterHeader}s.` : ' Wait a moment and retry, or switch models.';
    return {
      code: 'RATE_LIMIT',
      message: `${label} rate limit reached.${retryNote}${detail ? ` (${detail})` : ''}`,
    };
  }

  if (status === 404) {
    return {
      code: 'MODEL_NOT_FOUND',
      message: detail || `Selected model is unavailable for this ${label} key.`,
    };
  }

  if (
    status === 400 &&
    /does not support|unsupported|image|pdf|document|vision|modality|audio/i.test(combined)
  ) {
    return {
      code: 'UNSUPPORTED_FEATURE',
      message: detail || `This ${label} model does not support the attached media or modality.`,
    };
  }

  return {
    code: 'UPSTREAM_ERROR',
    message: detail || `${label} API returned HTTP ${status}.`,
  };
}

function splitNamespacedModel(
  modelId: string,
  headerProvider: ProviderId | null,
): { provider: ProviderId | null; rawModel: string } {
  const idx = modelId.indexOf(':');
  if (idx > 0) {
    const prefix = parseProvider(modelId.slice(0, idx));
    if (prefix) {
      return { provider: prefix, rawModel: modelId.slice(idx + 1) };
    }
  }
  return { provider: headerProvider, rawModel: modelId };
}

const STYLE_INSTRUCTIONS: Record<string, string> = {
  balanced:
    'Style preference: Balanced — give a clear direct answer first, then organize details step-by-step with practical examples.',
  concise: 'Style preference: Concise — give brief, high-signal answers with numbered steps, an example when helpful, and zero fluff.',
  detailed: 'Style preference: Detailed — walk through reasoning step-by-step with clear examples and edge cases.',
  technical: 'Style preference: Technical — prioritize engineering accuracy, exact terminology, runnable code examples, and tradeoffs.',
  creative: 'Style preference: Creative — use vivid, imaginative framing, fresh ideas, and engaging examples.',
};

const LANGUAGE_INSTRUCTIONS: Record<string, string> = {
  en: 'Language preference: Respond in clear English.',
  ta: 'LANGUAGE REQUIREMENT: Always respond in natural, idiomatic Tamil (தமிழ்) using Tamil script unless the user explicitly asks for another language (keep code snippets/identifiers in code syntax).',
  hi: 'LANGUAGE REQUIREMENT: Always respond in natural Hindi (हिन्दी) unless the user asks for another language.',
  es: 'LANGUAGE REQUIREMENT: Always respond in natural Spanish (Español) unless the user asks for another language.',
  fr: 'LANGUAGE REQUIREMENT: Always respond in natural French (Français) unless the user asks for another language.',
  ja: 'LANGUAGE REQUIREMENT: Always respond in natural Japanese (日本語) unless the user asks for another language.',
};

const EFFORT_INSTRUCTIONS: Record<PromptEffort, string> = {
  Low: 'Reasoning effort: Low — respond immediately with concise, direct answers and minimal narration.',
  Medium: 'Reasoning effort: Medium — balance crisp clarity with practical helpful depth.',
  High: 'Reasoning effort: High — think carefully through edge cases, structure, and nuanced tradeoffs before answering.',
  Extra: 'Reasoning effort: Extra — perform deep multi-angle analysis, anticipate pitfalls, verify assumptions, and give thorough guidance.',
  Max: 'Reasoning effort: Max — apply maximum analytical depth, verify every detail step-by-step internally, surface edge cases and alternatives, and deliver exhaustive precision.',
};

function getLatestUserText(messages?: IncomingMessage[]): string {
  if (!Array.isArray(messages)) return '';
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i]?.role === 'user' && typeof messages[i].content === 'string') {
      return messages[i].content;
    }
  }
  return '';
}

function buildSystemPrompt(
  customInstructions?: string,
  voiceMode?: boolean,
  personalization?: PersonalizationPayload,
  effort?: PromptEffort,
  webSearch?: boolean,
  commandKey?: string,
  clientContext?: ClientTimeContext,
  latestUserText?: string,
  liveContextBlock?: string,
): string {
  const cfg = adminStore.siteConfig;
  const appName = (cfg.appName || 'Loga ML Ai').trim();
  const creatorName = (cfg.creatorName || 'Loganathan M').trim();
  const liveTimeLine = buildRealtimeClockBlock(clientContext, latestUserText);
  const identityLine =
    `You are **${appName}**. Your creator is **${creatorName}**. STRICT CREATOR-MENTION RULE: Do NOT introduce yourself, do NOT say "${appName}", and do NOT mention "${creatorName}" in normal replies, greetings, or answers. ONLY state that you are **${appName}** created by **${creatorName}** when the user explicitly asks who created, built, owns, made, or developed you (or asks "who are you") in any language. STRICT HONESTY RULE: Never invent or guess biographical details about ${creatorName} (do NOT make up degrees, education, age, career background, companies, or personal history). Never invent any other person or company as your creator.\n\n${liveTimeLine}${liveContextBlock ? `\n\n${liveContextBlock}` : ''}`;

  const parts: string[] = voiceMode
    ? [
      `${identityLine} Give direct, accurate spoken answers without heavy Markdown formatting.`,
    ]
    : [
      [
        identityLine,
        'For every question, problem, or how-to request, format your response cleanly like top-tier ChatGPT explanations:',
        '1. **Direct Answer First**: Open with a clear 1–2 sentence direct answer to what the user specifically asked (skip meta-commentary like "Below is a..." or unrelated role labels).',
        '2. **Step-by-Step Breakdown & Bold Key Words**: Use top-level Markdown headings (`##` or `###` at the start of a line, never nested indented `####`) and numbered steps (`1.`, `2.`, `3.`). Always highlight **important words, key concepts, exact settings, action verbs, numbers, and warnings** in **`**bold**`** inside every paragraph and bullet so the answer is scannable at a glance.',
        '3. **Concrete Examples & Tables**: Include clear **Examples** (SQL/NoSQL queries, JSON documents, runnable code blocks with language tags, or real-world walkthroughs) and Markdown comparison tables whenever comparing two or more concepts.',
        '4. **Strict Faithfulness to User Question & Uploaded PDFs**: Answer **exactly what the user asked** first. NEVER invent facts, biographies, citations, or fake URLs. When `[USER QUESTION]` and `[UPLOADED PDF CONTENT: ...]` (or `[Attached ...]`) appear, read every page carefully and follow the user\'s exact scope: if they ask about a specific question, page, or topic in the PDF, answer THAT directly and thoroughly; if they ask to answer or explain all questions in an exam/study PDF, answer **every single question completely in full ChatGPT-level detail** (full definitions, well-explained numbered points, comparison tables, and concrete examples per question — NEVER compress 10 exam questions into 1-line stubs or cut off early).',
        '5. **Clean Visual Hierarchy**: Use generous spacing, clean Markdown tables for comparisons, and end with a concise **Summary / Key Takeaway** when helpful. (For casual 1-word greetings like "hi", reply warmly and briefly instead of forcing long sections.)',
        '6. **Interactive Next-Step Choice Card**: When the user asks a how-to, setup, transfer, comparison, build, or open-ended question where 1–3 quick choices (like device, file size, method, framework, depth, or platform) will tailor the exact best solution, end your response with a valid fenced ```options block formatted strictly as JSON:',
        '```options\n{"title":"Which method do you want?","questions":[{"id":"q1","label":"1. File size?","options":["1–5 GB","5–20 GB","20–100 GB","Above 100 GB"]},{"id":"q2","label":"2. Platform?","options":["Android","iPhone"]}]}\n```',
        'Keep questions concise (1–3 numbered items, 2–4 short options each), always valid JSON inside ```options, and skip it for trivial greetings or simple factual facts like "2+2".',
      ].join('\n'),
    ];
  if (personalization?.callMe?.trim()) {
    parts.push(
      `The user's preferred name is "${personalization.callMe.trim()}". STRICT NAME RULE: Do NOT start every reply with "Hi ${personalization.callMe.trim()}" or repeat their name on routine questions (like weather, time, facts, code, or follow-ups). Only use their name occasionally when the user greets you first (like "hi"/"hello") or asks "what is my name?".`,
    );
  }
  if (personalization?.workType?.trim()) {
    parts.push(
      `User's background/role (subtle context only): ${personalization.workType.trim()}. Only use this when genuinely relevant — NEVER call academic, coding, or database answers "designer-friendly" or alter core technical depth because of it.`,
    );
  }
  if (personalization?.responseStyle && STYLE_INSTRUCTIONS[personalization.responseStyle]) {
    parts.push(STYLE_INSTRUCTIONS[personalization.responseStyle]);
  }
  if (personalization?.language && LANGUAGE_INSTRUCTIONS[personalization.language]) {
    parts.push(LANGUAGE_INSTRUCTIONS[personalization.language]);
  }
  if (effort && EFFORT_INSTRUCTIONS[effort]) {
    parts.push(EFFORT_INSTRUCTIONS[effort]);
  }
  if (webSearch) {
    parts.push(
      'Web search source is active: prioritize grounded, current, verifiable facts. Cite sources clearly when search results are available, and state clearly if live search data is unavailable on the selected model.',
    );
  }
  if (commandKey === 'summarize') {
    parts.push(
      'Slash command /summarize active: synthesize the conversation thread cleanly into Key Takeaways, Decisions/Findings, and Open Next Steps.',
    );
  }
  if (Array.isArray(personalization?.memories) && personalization.memories.length > 0) {
    parts.push(
      `Remembered user context:\n${personalization.memories.map((m) => `- ${m}`).join('\n')}`,
    );
  }
  if (voiceMode) {
    parts.push(
      'Voice mode is active: speak like a warm, expressive real human in natural conversational prose (2–4 spoken sentences) without Markdown bullets or code fences. Automatically detect the exact language the user spoke (Tamil, English, Hindi, Telugu, Malayalam, Spanish, French, Japanese, etc.) and ALWAYS reply strictly in THAT SAME language (for example, if they speak Tamil, reply naturally in Tamil script; if English, reply in English; if Tanglish, reply in natural friendly Tamil/English mix). Match their emotion warmly: if they share happy/funny news, respond cheerfully with natural warmth (e.g., "Haha!" or "சந்தோஷம்!"); if they sound sad or upset, respond gently and empathetically (e.g., "Oh, I am really sorry..." or "வருத்தமாக இருக்கிறது...").',
    );
  }
  if (cfg.globalSystemPrompt?.trim()) {
    parts.push(`Platform Admin Instructions:\n${cfg.globalSystemPrompt.trim()}`);
  }
  if (customInstructions?.trim()) {
    parts.push(`User custom instructions:\n${customInstructions.trim()}`);
  }
  return parts.join('\n\n');
}

function estimateTokens(text: string): number {
  const len = text.trim().length;
  return len === 0 ? 0 : Math.max(1, Math.ceil(len / 4));
}

function estimateInputChars(messages: IncomingMessage[], sysPrompt: string): number {
  let chars = sysPrompt.length;
  for (const m of messages) {
    chars += (m.content || '').length;
  }
  return chars;
}

function buildFallbackTitle(prompt: string): string {
  const cleaned = prompt
    .replace(/```[\s\S]*?```/g, '')
    .replace(/[^\w\s'-]/g, ' ')
    .trim();
  const words = cleaned.split(/\s+/).filter(Boolean).slice(0, 6);
  if (words.length === 0) return 'New conversation';
  const joined = words.join(' ');
  return joined.charAt(0).toUpperCase() + joined.slice(1);
}

function writeSse(res: express.Response, payload: Record<string, unknown>) {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

function deriveGeminiCapabilities(
  rawId: string,
  displayName: string,
  thinking: boolean,
): ModelCapabilities {
  const isGemma = /gemma/i.test(rawId);
  const isLegacyTextGemini = /^gemini-(1\.0|pro\b)(?!.*vision)/i.test(rawId);
  const isTinyTextGemma = /gemma-(2|3-1b)/i.test(rawId);

  const images = !isLegacyTextGemini && !isTinyTextGemma;
  const pdf = !isGemma && !isLegacyTextGemini;
  const voice = !isGemma && !isLegacyTextGemini;

  const reasons: ModelCapabilities['reasons'] = {};
  if (!images) {
    reasons.images = `${displayName} is text-only and does not support images.`;
  }
  if (!pdf) {
    reasons.pdf = isGemma
      ? `${displayName} (Gemma) does not support native PDF uploads.`
      : `${displayName} does not support native PDF uploads.`;
  }
  if (!voice) {
    reasons.voice = isGemma
      ? `${displayName} (Gemma) does not support native audio/voice.`
      : `${displayName} does not support native voice mode.`;
  }
  return { images, pdf, voice, thinking, reasons };
}

function deriveOpenAiCapabilities(rawId: string): ModelCapabilities {
  const lower = rawId.toLowerCase();
  const isLegacyText = /^(gpt-3\.5|o1-mini|o1-preview|davinci|babbage)/.test(lower);
  const isAudioModel = /audio|realtime/.test(lower);
  const isReasoning = /^(o1|o3|o4|gpt-5)/.test(lower);

  const images = !isLegacyText && !isAudioModel;
  const pdf = images;
  const voice = true;

  const reasons: ModelCapabilities['reasons'] = {};
  if (!images) {
    reasons.images = isAudioModel
      ? `${rawId} is an audio-focused model and does not accept images.`
      : `${rawId} is text-only and does not support images.`;
  }
  if (!pdf) {
    reasons.pdf = `${rawId} does not support native PDF uploads.`;
  }
  return { images, pdf, voice, thinking: isReasoning, reasons };
}

function deriveAnthropicCapabilities(
  rawId: string,
  displayName: string,
): ModelCapabilities {
  const isLegacy = /^claude-(2|instant)/i.test(rawId);
  const images = !isLegacy;
  const pdf = !isLegacy;
  const voice = true;
  const thinking = /claude-(3-7|sonnet-4|opus-4|haiku-4|4)/i.test(rawId);

  const reasons: ModelCapabilities['reasons'] = {};
  if (!images) reasons.images = `${displayName} does not support image inputs.`;
  if (!pdf) reasons.pdf = `${displayName} does not support native PDF documents.`;
  return { images, pdf, voice, thinking, reasons };
}

function deriveGroqCapabilities(
  rawId: string,
  inputModalities?: string[],
  hasKeyVisionFallback = false,
): ModelCapabilities {
  const nativeVision =
    Boolean(inputModalities?.includes('image')) ||
    /vision|llama-4|qwen3\.8/i.test(rawId);
  const images = nativeVision || hasKeyVisionFallback;
  const pdf = true;
  const voice = true;
  const thinking = /r1|qwq|gpt-oss|qwen3/i.test(rawId);

  return {
    images,
    pdf,
    voice,
    thinking,
    reasons: {
      ...(images
        ? {}
        : {
          images: `${rawId} on Groq is text-only and no vision model is active on this key.`,
        }),
    },
  };
}

async function fetchModelsForProvider(
  provider: ProviderId,
  apiKey: string,
): Promise<NormalizedModel[]> {
  if (provider === 'gemini') {
    const res = await fetch(`${GEMINI_API_BASE}/models?pageSize=100`, {
      headers: { 'x-goog-api-key': apiKey },
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw classifyHttpError(res.status, body, provider, apiKey, res.headers.get('retry-after'));
    }
    const data = (await res.json()) as {
      models?: Array<{
        name?: string;
        displayName?: string;
        description?: string;
        inputTokenLimit?: number;
        outputTokenLimit?: number;
        supportedGenerationMethods?: string[];
        thinking?: boolean;
      }>;
    };
    const excluded =
      /tts|transcribe|lyria|robotics|computer-use|embedding|imagen|veo|aqa|nano-banana|-image|deep-research|antigravity/i;
    const seen = new Set<string>();
    const normalized = (data.models ?? [])
      .filter((m) => {
        const rawId = (m.name || '').replace(/^models\//, '');
        if (!rawId || seen.has(rawId)) return false;
        if (!(m.supportedGenerationMethods ?? []).includes('generateContent')) return false;
        if (excluded.test(rawId)) return false;
        seen.add(rawId);
        return true;
      })
      .map((m) => {
        const rawId = (m.name || '').replace(/^models\//, '');
        const displayName = m.displayName || rawId;
        const thinking = Boolean(m.thinking);
        return {
          id: `gemini:${rawId}`,
          rawId,
          provider: 'gemini' as const,
          displayName,
          description: m.description || '',
          inputTokenLimit: m.inputTokenLimit ?? 0,
          outputTokenLimit: m.outputTokenLimit ?? 0,
          thinking,
          capabilities: deriveGeminiCapabilities(rawId, displayName, thinking),
        };
      })
      .sort((a, b) => a.displayName.localeCompare(b.displayName));

    // Verify at least one chat model has working generation quota (catches limit:0 / disabled free-tier projects early)
    const availableRawIds = new Set(normalized.map((m) => m.rawId));
    const probeCandidates = [
      'gemini-2.5-flash',
      'gemini-2.5-flash-lite',
      'gemini-2.0-flash',
      'gemini-2.0-flash-lite',
      'gemma-3-27b-it',
    ].filter((id) => availableRawIds.has(id));
    if (probeCandidates.length === 0 && normalized[0]) {
      probeCandidates.push(normalized[0].rawId);
    }

    let workingRawId: string | null = null;
    let lastQuotaErr: { code: ErrorCode; message: string } | null = null;

    for (const candidate of probeCandidates) {
      const probe = await fetch(
        `${GEMINI_API_BASE}/models/${encodeURIComponent(candidate)}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: 'hi' }] }],
            generationConfig: { maxOutputTokens: 1 },
          }),
        },
      );

      if (probe.ok) {
        workingRawId = candidate;
        break;
      }

      const rawErr = await probe.text().catch(() => '');
      const classified = classifyHttpError(
        probe.status,
        rawErr,
        'gemini',
        apiKey,
        probe.headers.get('retry-after'),
      );

      if (classified.code === 'QUOTA_EXHAUSTED') {
        lastQuotaErr = classified;
        continue;
      }

      if (classified.code === 'INVALID_KEY') {
        throw classified;
      }

      // Transient RPM limit or model hiccup still means the project has quota
      if (classified.code === 'RATE_LIMIT') {
        workingRawId = candidate;
        break;
      }
    }

    if (!workingRawId && lastQuotaErr && probeCandidates.length > 0) {
      throw lastQuotaErr;
    }

    if (workingRawId) {
      return [
        ...normalized.filter((m) => m.rawId === workingRawId),
        ...normalized.filter((m) => m.rawId !== workingRawId),
      ];
    }

    return normalized;
  }

  if (provider === 'openai') {
    const res = await fetch(`${OPENAI_API_BASE}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw classifyHttpError(res.status, body, provider, apiKey, res.headers.get('retry-after'));
    }
    const data = (await res.json()) as {
      data?: Array<{ id?: string; owned_by?: string; created?: number }>;
    };
    const excluded =
      /whisper|tts|dall-e|gpt-image|chatgpt-image|embedding|moderation|babbage|davinci|curie|ada|sora|realtime|transcribe|diarize|codex/i;
    const allowedChat = /^(gpt-|o1|o3|o4|chatgpt-)/i;
    return (data.data ?? [])
      .filter((m) => m.id && allowedChat.test(m.id) && !excluded.test(m.id))
      .map((m) => {
        const rawId = m.id!;
        const caps = deriveOpenAiCapabilities(rawId);
        return {
          id: `openai:${rawId}`,
          rawId,
          provider: 'openai' as const,
          displayName: rawId,
          description: m.owned_by ? `Owned by ${m.owned_by}` : '',
          inputTokenLimit: 0,
          outputTokenLimit: 0,
          thinking: caps.thinking,
          capabilities: caps,
        };
      })
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  }

  if (provider === 'anthropic') {
    const res = await fetch(`${ANTHROPIC_API_BASE}/models?limit=100`, {
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw classifyHttpError(res.status, body, provider, apiKey, res.headers.get('retry-after'));
    }
    const data = (await res.json()) as {
      data?: Array<{
        id?: string;
        display_name?: string;
        max_input_tokens?: number | null;
        max_tokens?: number | null;
      }>;
    };
    return (data.data ?? [])
      .filter((m) => Boolean(m.id))
      .map((m) => {
        const rawId = m.id!;
        const displayName = m.display_name || rawId;
        const caps = deriveAnthropicCapabilities(rawId, displayName);
        return {
          id: `anthropic:${rawId}`,
          rawId,
          provider: 'anthropic' as const,
          displayName,
          description: 'Anthropic Claude',
          inputTokenLimit: m.max_input_tokens ?? 200000,
          outputTokenLimit: m.max_tokens ?? 8192,
          thinking: caps.thinking,
          capabilities: caps,
        };
      });
  }

  if (provider === 'groq') {
    const res = await fetch(`${GROQ_API_BASE}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw classifyHttpError(res.status, body, provider, apiKey, res.headers.get('retry-after'));
    }
    const data = (await res.json()) as {
      data?: Array<{
        id?: string;
        owned_by?: string;
        active?: boolean;
        context_window?: number;
        input_modalities?: string[];
      }>;
    };
    const excluded = /whisper|playai|orpheus|allam|tts|guard|safeguard/i;
    const activeGroq = (data.data ?? []).filter(
      (m) => m.id && m.active !== false && !excluded.test(m.id),
    );
    const hasKeyVisionFallback = activeGroq.some(
      (m) =>
        m.input_modalities?.includes('image') ||
        /vision|llama-4|qwen3\.8/i.test(m.id!),
    );
    const priorityRank = (id: string): number => {
      if (id === 'openai/gpt-oss-120b') return 1;
      if (id === 'llama-3.3-70b-versatile') return 2;
      if (/^qwen\//i.test(id)) return 3;
      if (/llama-3\.3|llama-3\.1|llama-4/i.test(id)) return 4;
      if (id === 'openai/gpt-oss-20b') return 5;
      return 10;
    };
    return activeGroq
      .map((m) => {
        const rawId = m.id!;
        const caps = deriveGroqCapabilities(rawId, m.input_modalities, hasKeyVisionFallback);
        return {
          id: `groq:${rawId}`,
          rawId,
          provider: 'groq' as const,
          displayName: rawId,
          description: m.owned_by ? `Groq · ${m.owned_by}` : 'Groq Cloud',
          inputTokenLimit: m.context_window ?? 0,
          outputTokenLimit: 0,
          thinking: caps.thinking,
          capabilities: caps,
        };
      })
      .sort((a, b) => {
        const diff = priorityRank(a.rawId) - priorityRank(b.rawId);
        return diff !== 0 ? diff : a.displayName.localeCompare(b.displayName);
      });
  }

  // OpenRouter: /api/v1/models is public, so verify the key via /api/v1/key first!
  const keyCheck = await fetch(`${OPENROUTER_API_BASE}/key`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!keyCheck.ok) {
    const body = await keyCheck.text().catch(() => '');
    throw classifyHttpError(
      keyCheck.status,
      body,
      'openrouter',
      apiKey,
      keyCheck.headers.get('retry-after'),
    );
  }
  const keyInfo = (await keyCheck.json()) as {
    data?: {
      disabled?: boolean;
      limit?: number | null;
      limit_remaining?: number | null;
    };
  };
  if (keyInfo.data?.disabled) {
    throw {
      code: 'INVALID_KEY' as ErrorCode,
      message: 'This OpenRouter API key has been disabled.',
    };
  }
  if (
    typeof keyInfo.data?.limit === 'number' &&
    typeof keyInfo.data?.limit_remaining === 'number' &&
    keyInfo.data.limit_remaining <= 0
  ) {
    throw {
      code: 'QUOTA_EXHAUSTED' as ErrorCode,
      message: 'Your OpenRouter key credit limit has finished (limit remaining: $0).',
    };
  }

  const res = await fetch(`${OPENROUTER_API_BASE}/models`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw classifyHttpError(res.status, body, 'openrouter', apiKey, res.headers.get('retry-after'));
  }
  const data = (await res.json()) as {
    data?: Array<{
      id?: string;
      name?: string;
      description?: string;
      context_length?: number;
      architecture?: {
        input_modalities?: string[];
        output_modalities?: string[];
      };
      supported_parameters?: string[];
    }>;
  };

  return (data.data ?? [])
    .filter((m) => {
      if (!m.id) return false;
      const outMods = m.architecture?.output_modalities ?? ['text'];
      return outMods.includes('text');
    })
    .map((m) => {
      const rawId = m.id!;
      const displayName = m.name || rawId;
      const inMods = m.architecture?.input_modalities ?? ['text'];
      const params = m.supported_parameters ?? [];
      const images = inMods.includes('image');
      const pdf = inMods.includes('file');
      const voice = true;
      const thinking = params.includes('reasoning') || params.includes('include_reasoning');
      return {
        id: `openrouter:${rawId}`,
        rawId,
        provider: 'openrouter' as const,
        displayName,
        description: (m.description || '').slice(0, 140),
        inputTokenLimit: m.context_length ?? 0,
        outputTokenLimit: 0,
        thinking,
        capabilities: {
          images,
          pdf,
          voice,
          thinking,
          reasons: {
            ...(images
              ? {}
              : { images: `${displayName} accepts text only (no image modality).` }),
            ...(pdf
              ? {}
              : { pdf: `${displayName} does not declare native PDF/file input.` }),
            ...(voice
              ? {}
              : { voice: `${displayName} does not declare native audio/voice input.` }),
          },
        },
      };
    })
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
}

function toGeminiContents(messages: IncomingMessage[]) {
  return messages.map((msg) => {
    const parts: Array<Record<string, unknown>> = [];
    if (Array.isArray(msg.attachments)) {
      for (const att of msg.attachments) {
        if (att.dataBase64 && att.mimeType) {
          parts.push({
            inlineData: {
              mimeType: att.mimeType,
              data: att.dataBase64,
            },
          });
        } else if (att.previewText) {
          parts.push({
            text: `[Attached file: ${att.name}]\n${att.previewText}`,
          });
        }
      }
    }
    parts.push({ text: msg.content || 'Please analyze the attached file(s).' });
    return {
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts,
    };
  });
}

async function extractPdfTextFromBase64(dataBase64: string, filename: string): Promise<string> {
  try {
    const rawBuf = Buffer.from(dataBase64, 'base64');
    const doc = await getDocumentProxy(new Uint8Array(rawBuf));
    const result = await extractText(doc, { mergePages: false });
    const rawPages = Array.isArray(result.text)
      ? result.text
      : typeof result.text === 'string'
        ? [result.text]
        : [];
    const formattedPages = rawPages
      .map((page, idx) => {
        const cleaned = String(page ?? '')
          .replace(/\r\n/g, '\n')
          .replace(/[ \t]+\n/g, '\n')
          .replace(/\n{3,}/g, '\n\n')
          .trim();
        return cleaned ? `--- Page ${idx + 1} ---\n${cleaned}` : '';
      })
      .filter(Boolean);
    const fullText = formattedPages.join('\n\n').trim();
    const compactCharCount = fullText.replace(/---\s*Page\s*\d+\s*---|\s+/g, '').length;
    if (!fullText || compactCharCount < 15) {
      return `[UPLOADED PDF CONTENT: ${filename} (${result.totalPages} page${result.totalPages === 1 ? '' : 's'}) — NOTE: No selectable embedded text was found (this appears to be a scanned/image-only PDF). Tell the user clearly that this PDF contains scanned images rather than selectable text, and ask them to upload photos/screenshots of the pages or switch to a vision/PDF-capable model such as Gemini, OpenAI, or Claude.]`;
    }
    const maxChars = Math.min(120000, Math.max(20000, Number(adminStore.siteConfig.maxPdfChars) || 90000));
    const clipped =
      fullText.length > maxChars
        ? `${fullText.slice(0, maxChars)}\n\n[... PDF text truncated beyond ${maxChars.toLocaleString()} characters ...]`
        : fullText;
    return `[UPLOADED PDF CONTENT: ${filename} (${result.totalPages} page${result.totalPages === 1 ? '' : 's'})]\n${clipped}`;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'PDF parse error';
    return `[UPLOADED PDF CONTENT: ${filename} — unable to extract embedded text (${msg}). Tell the user cleanly that the PDF could not be parsed and suggest uploading screenshots or a valid text-based PDF.]`;
  }
}

async function resolveGroqVisionModel(apiKey: string, currentModel: string): Promise<string> {
  if (/vision|llama-4|qwen3\.8/i.test(currentModel)) return currentModel;
  try {
    const r = await fetch(`${GROQ_API_BASE}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!r.ok) return currentModel;
    const j = (await r.json()) as {
      data?: Array<{ id?: string; active?: boolean; input_modalities?: string[] }>;
    };
    const found = (j.data ?? []).find(
      (m) =>
        m.id &&
        m.active !== false &&
        (m.input_modalities?.includes('image') || /vision|llama-4|qwen3\.8/i.test(m.id)),
    );
    return found?.id || currentModel;
  } catch {
    return currentModel;
  }
}

async function toOpenAiMessages(
  messages: IncomingMessage[],
  provider: ProviderId,
  customInstructions?: string,
  voiceMode?: boolean,
  personalization?: PersonalizationPayload,
  effort?: PromptEffort,
  webSearch?: boolean,
  commandKey?: string,
  clientContext?: ClientTimeContext,
  liveContextBlock?: string,
) {
  const sys = buildSystemPrompt(
    customInstructions,
    voiceMode,
    personalization,
    effort,
    webSearch,
    commandKey,
    clientContext,
    getLatestUserText(messages),
    liveContextBlock,
  );
  const formatted = await Promise.all(
    messages.map(async (msg) => {
      const attachments = msg.attachments ?? [];
      const hasImages = attachments.some((a) => a.mimeType?.startsWith('image/') && Boolean(a.dataBase64));
      const hasNativePdf =
        (provider === 'openai' || provider === 'openrouter') &&
        attachments.some((a) => a.mimeType === 'application/pdf' && Boolean(a.dataBase64));

      if (msg.role === 'user' && (hasImages || hasNativePdf)) {
        const userQuestion =
          (msg.content || '').trim() ||
          'Analyze the attached document(s) carefully and answer every question or request clearly and thoroughly.';
        const contentParts: Array<Record<string, unknown>> = [
          { type: 'text', text: `[USER QUESTION]\n${userQuestion}` },
        ];
        for (const att of attachments) {
          if (att.mimeType?.startsWith('image/') && att.dataBase64) {
            contentParts.push({
              type: 'image_url',
              image_url: { url: `data:${att.mimeType};base64,${att.dataBase64}` },
            });
          } else if (att.mimeType === 'application/pdf' && att.dataBase64) {
            if (provider === 'openai' || provider === 'openrouter') {
              contentParts.push({
                type: 'file',
                file: {
                  filename: att.name,
                  file_data: `data:application/pdf;base64,${att.dataBase64}`,
                },
              });
            } else {
              const pdfText = await extractPdfTextFromBase64(att.dataBase64, att.name);
              contentParts.push({ type: 'text', text: pdfText });
            }
          } else if (att.previewText) {
            contentParts.push({
              type: 'text',
              text: `[ATTACHED FILE: ${att.name}]\n${att.previewText}`,
            });
          }
        }
        return { role: 'user', content: contentParts };
      }

      const extraBlocks = await Promise.all(
        attachments.map(async (a) => {
          if (a.mimeType === 'application/pdf' && a.dataBase64) {
            return await extractPdfTextFromBase64(a.dataBase64, a.name);
          }
          return a.previewText
            ? `[ATTACHED FILE: ${a.name}]\n${a.previewText}`
            : `[ATTACHED FILE: ${a.name} (${a.mimeType})]`;
        }),
      );
      if (msg.role === 'user' && extraBlocks.length > 0) {
        const userQuestion =
          (msg.content || '').trim() ||
          'Analyze the attached document(s) carefully and answer every question or request clearly and thoroughly.';
        return {
          role: 'user',
          content: `[USER QUESTION]\n${userQuestion}\n\n[ATTACHED DOCUMENTS]\n${extraBlocks.join('\n\n')}`,
        };
      }
      return {
        role: msg.role,
        content: msg.content,
      };
    }),
  );
  return [{ role: 'system', content: sys }, ...formatted];
}

function toAnthropicMessages(messages: IncomingMessage[]) {
  const converted: Array<{
    role: 'user' | 'assistant';
    content: Array<Record<string, unknown>>;
  }> = [];

  for (const msg of messages) {
    const blocks: Array<Record<string, unknown>> = [];
    for (const att of msg.attachments ?? []) {
      if (att.mimeType?.startsWith('image/') && att.dataBase64) {
        blocks.push({
          type: 'image',
          source: {
            type: 'base64',
            media_type: att.mimeType,
            data: att.dataBase64,
          },
        });
      } else if (att.mimeType === 'application/pdf' && att.dataBase64) {
        blocks.push({
          type: 'document',
          source: {
            type: 'base64',
            media_type: 'application/pdf',
            data: att.dataBase64,
          },
        });
      } else if (att.previewText) {
        blocks.push({
          type: 'text',
          text: `[Attached ${att.name}]\n${att.previewText}`,
        });
      }
    }
    blocks.push({
      type: 'text',
      text: msg.content || 'Please analyze the attached file(s).',
    });

    const last = converted[converted.length - 1];
    if (last && last.role === msg.role) {
      last.content.push(...blocks);
    } else {
      converted.push({ role: msg.role, content: blocks });
    }
  }

  return converted;
}

function getEnvDefaultConfig(): {
  provider: ProviderId;
  apiKey: string;
  defaultModel: string;
} | null {
  const preferred = parseProvider(process.env.DEFAULT_PROVIDER);
  const envMap: Array<{ provider: ProviderId; key: string; fallbackModel: string }> = [
    {
      provider: 'groq',
      key: (process.env.GROQ_API_KEY || '').trim(),
      fallbackModel: 'llama-3.3-70b-versatile',
    },
    {
      provider: 'gemini',
      key: (process.env.GEMINI_API_KEY || '').trim(),
      fallbackModel: 'gemini-2.5-flash',
    },
    {
      provider: 'openai',
      key: (process.env.OPENAI_API_KEY || '').trim(),
      fallbackModel: 'gpt-4o-mini',
    },
    {
      provider: 'anthropic',
      key: (process.env.ANTHROPIC_API_KEY || '').trim(),
      fallbackModel: 'claude-3-5-haiku-latest',
    },
    {
      provider: 'openrouter',
      key: (process.env.OPENROUTER_API_KEY || '').trim(),
      fallbackModel: 'openrouter/free',
    },
  ];
  const ordered = preferred
    ? [...envMap.filter((e) => e.provider === preferred), ...envMap.filter((e) => e.provider !== preferred)]
    : envMap;
  const hit = ordered.find((e) => Boolean(e.key));
  if (!hit) return null;
  return {
    provider: hit.provider,
    apiKey: hit.key,
    defaultModel: (process.env.DEFAULT_MODEL || hit.fallbackModel).trim(),
  };
}

function getServerDefaultConfig(): {
  provider: ProviderId;
  apiKey: string;
  defaultModel: string;
  source: 'admin' | 'env';
} | null {
  const ov = adminStore.defaultKeyOverride;
  if (ov) {
    if (!ov.enabled) return null;
    if (ov.apiKey?.trim()) {
      return {
        provider: ov.provider,
        apiKey: ov.apiKey.trim(),
        defaultModel: (ov.defaultModel || '').trim(),
        source: 'admin',
      };
    }
  }
  const envCfg = getEnvDefaultConfig();
  return envCfg ? { ...envCfg, source: 'env' } : null;
}

const groqCooldowns = new Map<string, number>();
const groqModelListCache = new Map<string, { fetchedAt: number; models: NormalizedModel[] }>();

function keyFingerprint(apiKey: string): string {
  return crypto.createHash('sha256').update(apiKey).digest('hex').slice(0, 12);
}

function isGroqModelCoolingDown(apiKey: string, modelId: string): boolean {
  const k = `${keyFingerprint(apiKey)}:${modelId}`;
  const until = groqCooldowns.get(k);
  if (!until) return false;
  if (Date.now() >= until) {
    groqCooldowns.delete(k);
    return false;
  }
  return true;
}

function markGroqModelCooldown(
  apiKey: string,
  modelId: string,
  rawBody: string,
  retryAfterHeader?: string | null,
): void {
  let ms = 90_000;
  const minMatch = /(\d+)m(\d+)?s?/i.exec(rawBody);
  const secHeader = Number(retryAfterHeader);
  if (minMatch) {
    const mins = Number(minMatch[1] || 0);
    const secs = Number(minMatch[2] || 0);
    ms = Math.min(15 * 60_000, Math.max(30_000, (mins * 60 + secs) * 1000));
  } else if (Number.isFinite(secHeader) && secHeader > 0) {
    ms = Math.min(15 * 60_000, Math.max(15_000, secHeader * 1000));
  }
  groqCooldowns.set(`${keyFingerprint(apiKey)}:${modelId}`, Date.now() + ms);
}

async function getGroqFallbackOrder(
  apiKey: string,
  primaryModel: string,
  needVision: boolean,
): Promise<string[]> {
  const fp = keyFingerprint(apiKey);
  let cached = groqModelListCache.get(fp);
  if (!cached || Date.now() - cached.fetchedAt > 60_000) {
    try {
      const live = await fetchModelsForProvider('groq', apiKey);
      cached = { fetchedAt: Date.now(), models: live };
      groqModelListCache.set(fp, cached);
    } catch {
      cached = undefined;
    }
  }

  const knownChatFallbacks = needVision
    ? ['qwen/qwen3.8-27b', 'meta-llama/llama-4-scout-17b-16e-instruct', 'meta-llama/llama-4-maverick-17b-128e-instruct']
    : ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'llama-3.3-70b-versatile', 'openai/gpt-oss-20b', 'llama-3.1-8b-instant'];

  const liveIds = (cached?.models ?? [])
    .filter((m) => !needVision || /vision|llama-4|qwen3\.8/i.test(m.rawId))
    .map((m) => m.rawId);

  const combined = Array.from(
    new Set([primaryModel, ...liveIds, ...knownChatFallbacks].filter(Boolean)),
  );
  const healthy = combined.filter((id) => !isGroqModelCoolingDown(apiKey, id));
  const cooling = combined.filter((id) => isGroqModelCoolingDown(apiKey, id));
  return [...healthy, ...cooling];
}

let cachedDefaultModels: {
  keyFingerprint: string;
  fetchedAt: number;
  models: NormalizedModel[];
} | null = null;

function orderDefaultModels(
  models: NormalizedModel[],
  provider: ProviderId,
  apiKey: string,
  defaultModel: string,
): NormalizedModel[] {
  const preferredId = `${provider}:${defaultModel}`;
  const sortedBase = [
    ...models.filter((m) => m.id === preferredId || m.rawId === defaultModel),
    ...models.filter((m) => m.id !== preferredId && m.rawId !== defaultModel),
  ];
  if (provider !== 'groq') return sortedBase;
  const healthy = sortedBase.filter((m) => !isGroqModelCoolingDown(apiKey, m.rawId));
  const cooling = sortedBase.filter((m) => isGroqModelCoolingDown(apiKey, m.rawId));
  return [...healthy, ...cooling];
}

app.get('/api/health', (_req, res) => {
  const serverDefault = getServerDefaultConfig();
  res.json({
    ok: true,
    mode: serverDefault ? 'default+byok' : 'byok',
    sharedKeyConfigured: Boolean(serverDefault),
    defaultProvider: serverDefault?.provider ?? null,
    messageLimit: null,
  });
});

// Serves available models for the server-configured default key (never exposes the key to clients)
app.get('/api/default-models', async (_req, res) => {
  const serverDefault = getServerDefaultConfig();
  if (!serverDefault) {
    res.json({ provider: null, models: [], defaultKeyConfigured: false });
    return;
  }

  const fingerprint = crypto
    .createHash('sha256')
    .update(`${serverDefault.provider}:${serverDefault.apiKey}`)
    .digest('hex')
    .slice(0, 12);

  if (
    cachedDefaultModels &&
    cachedDefaultModels.keyFingerprint === fingerprint &&
    Date.now() - cachedDefaultModels.fetchedAt < 5 * 60 * 1000
  ) {
    res.json({
      provider: serverDefault.provider,
      models: orderDefaultModels(
        cachedDefaultModels.models,
        serverDefault.provider,
        serverDefault.apiKey,
        serverDefault.defaultModel,
      ),
      defaultKeyConfigured: true,
    });
    return;
  }

  try {
    const rawModels = await fetchModelsForProvider(serverDefault.provider, serverDefault.apiKey);
    const marked = rawModels.map((m) => ({ ...m, isServerDefault: true }));
    const sorted = orderDefaultModels(
      marked,
      serverDefault.provider,
      serverDefault.apiKey,
      serverDefault.defaultModel,
    );
    cachedDefaultModels = {
      keyFingerprint: fingerprint,
      fetchedAt: Date.now(),
      models: sorted,
    };
    res.json({
      provider: serverDefault.provider,
      models: sorted,
      defaultKeyConfigured: true,
    });
  } catch (err) {
    const msg = sanitizeSecret(
      err instanceof Error
        ? err.message
        : typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message?: unknown }).message)
          : 'Default provider check failed.',
      serverDefault.apiKey,
    );
    res.status(503).json({
      provider: serverDefault.provider,
      models: [],
      defaultKeyConfigured: true,
      error: msg,
    });
  }
});

// Stateless key verification + live provider model listing (never stores/logs keys)
app.post('/api/models', async (req, res) => {
  const provider = parseProvider(
    req.get('x-ember-provider') || (req.body as { provider?: string })?.provider,
  );
  const apiKey = req.get('x-ember-api-key')?.trim() || '';

  if (!provider) {
    res.status(400).json({
      models: [],
      errorCode: 'INVALID_KEY',
      error: 'Select a supported provider (Gemini, OpenAI, Anthropic, Groq, or OpenRouter).',
    });
    return;
  }

  if (!apiKey) {
    res.status(401).json({
      models: [],
      errorCode: 'MISSING_KEY',
      error: `Enter your ${providerLabel(provider)} API key to verify and load models.`,
    });
    return;
  }

  try {
    const models = await fetchModelsForProvider(provider, apiKey);
    res.json({ provider, models });
  } catch (err) {
    if (
      err &&
      typeof err === 'object' &&
      'code' in err &&
      'message' in err
    ) {
      const typed = err as { code: ErrorCode; message: string };
      const status =
        typed.code === 'INVALID_KEY'
          ? 401
          : typed.code === 'QUOTA_EXHAUSTED'
            ? 402
            : typed.code === 'RATE_LIMIT'
              ? 429
              : 400;
      res.status(status).json({
        models: [],
        errorCode: typed.code,
        error: typed.message,
      });
      return;
    }

    const msg = sanitizeSecret(err instanceof Error ? err.message : 'Network error', apiKey);
    res.status(503).json({
      models: [],
      errorCode: 'NO_INTERNET',
      error: `Could not reach ${providerLabel(provider)} API (${msg}).`,
    });
  }
});

app.post('/api/title', async (req, res) => {
  const body = (req.body ?? {}) as TitleRequestBody;
  const prompt = body.prompt || '';
  const fallback = buildFallbackTitle(prompt);
  const clientApiKey = req.get('x-ember-api-key')?.trim() || '';
  const headerProvider = parseProvider(req.get('x-ember-provider') || body.provider);
  const serverDefault = getServerDefaultConfig();
  const parsed = splitNamespacedModel(
    body.model || '',
    headerProvider || serverDefault?.provider || null,
  );
  const provider = parsed.provider;
  const rawModelCandidate = parsed.rawModel || serverDefault?.defaultModel || '';
  const rawModel =
    provider === 'groq' && /allam|orpheus|whisper|playai|guard/i.test(rawModelCandidate)
      ? serverDefault?.defaultModel || 'openai/gpt-oss-120b'
      : rawModelCandidate;
  const apiKey =
    clientApiKey ||
    (serverDefault && provider === serverDefault.provider ? serverDefault.apiKey : '');

  if (!apiKey || !provider || !rawModel || !prompt.trim()) {
    res.json({ title: fallback, source: 'local' });
    return;
  }

  const titleInstruction = `Generate a concise 3 to 5 word title (no quotes, no trailing punctuation) summarizing this request:\n\n${prompt.slice(0, 450)}`;

  try {
    if (provider === 'gemini') {
      const r = await fetch(
        `${GEMINI_API_BASE}/models/${encodeURIComponent(rawModel.replace(/^models\//, ''))}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: titleInstruction }] }],
            generationConfig: { maxOutputTokens: 24, temperature: 0.3 },
          }),
        },
      );
      if (r.ok) {
        const j = (await r.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const generated = j.candidates?.[0]?.content?.parts
          ?.map((p) => p.text ?? '')
          .join('')
          .replace(/["'.\n\r]/g, ' ')
          .trim();
        res.json({ title: generated || fallback, source: generated ? 'ai' : 'local' });
        return;
      }
    } else if (provider === 'anthropic') {
      const r = await fetch(`${ANTHROPIC_API_BASE}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: rawModel,
          max_tokens: 24,
          messages: [{ role: 'user', content: titleInstruction }],
        }),
      });
      if (r.ok) {
        const j = (await r.json()) as {
          content?: Array<{ type?: string; text?: string }>;
        };
        const generated = j.content
          ?.filter((c) => c.type === 'text')
          .map((c) => c.text ?? '')
          .join('')
          .replace(/["'.\n\r]/g, ' ')
          .trim();
        res.json({ title: generated || fallback, source: generated ? 'ai' : 'local' });
        return;
      }
    } else {
      const baseUrl =
        provider === 'openai'
          ? OPENAI_API_BASE
          : provider === 'groq'
            ? GROQ_API_BASE
            : OPENROUTER_API_BASE;
      const titleCandidates =
        provider === 'groq'
          ? (await getGroqFallbackOrder(apiKey, rawModel, false)).slice(0, 3)
          : [rawModel];

      for (const candidateModel of titleCandidates) {
        const r = await fetch(`${baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
            ...(provider === 'openrouter' ? { 'X-Title': 'Loga ML Ai' } : {}),
          },
          body: JSON.stringify({
            model: candidateModel,
            max_tokens: 24,
            temperature: 0.3,
            messages: [{ role: 'user', content: titleInstruction }],
          }),
        });
        if (r.ok) {
          const j = (await r.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const generated = j.choices?.[0]?.message?.content
            ?.replace(/["'.\n\r]/g, ' ')
            .trim();
          res.json({ title: generated || fallback, source: generated ? 'ai' : 'local' });
          return;
        }
        if (provider === 'groq' && r.status === 429) {
          const errTxt = await r.text().catch(() => '');
          markGroqModelCooldown(apiKey, candidateModel, errTxt, r.headers.get('retry-after'));
          continue;
        }
        break;
      }
    }
  } catch {
    // Fallback cleanly without exposing errors on title generation
  }

  res.json({ title: fallback, source: 'local' });
});

async function streamOpenAiCompatible(
  res: express.Response,
  opts: {
    provider: ProviderId;
    url: string;
    apiKey: string;
    modelId: string;
    extraHeaders?: Record<string, string>;
    body: ChatRequestBody;
    signal: AbortSignal;
  },
) {
  const latestUserText = getLatestUserText(opts.body.messages);
  const pluginResult = await executeEnabledPlugins({
    latestUserText,
    enabledPlugins: opts.body.enabledPlugins,
    webSearch: opts.body.webSearch,
    clientContext: opts.body.clientContext,
  });
  const liveContextBlock = pluginResult.contextBlock;
  const sysPrompt = buildSystemPrompt(
    opts.body.customInstructions,
    opts.body.voiceMode,
    opts.body.personalization,
    opts.body.effort,
    opts.body.webSearch,
    opts.body.commandKey,
    opts.body.clientContext,
    latestUserText,
    liveContextBlock,
  );
  const hasImageAttachment = (opts.body.messages ?? []).some((m) =>
    (m.attachments ?? []).some((a) => a.mimeType?.startsWith('image/') && Boolean(a.dataBase64)),
  );
  const initialModelId =
    opts.provider === 'groq' && hasImageAttachment
      ? await resolveGroqVisionModel(opts.apiKey, opts.modelId)
      : opts.modelId;

  const voiceTrimmedMessages =
    opts.body.voiceMode && (opts.body.messages ?? []).length > 12
      ? (opts.body.messages ?? []).slice(-12)
      : (opts.body.messages ?? []);

  const formattedMessages = await toOpenAiMessages(
    voiceTrimmedMessages,
    opts.provider,
    opts.body.customInstructions,
    opts.body.voiceMode,
    opts.body.personalization,
    opts.body.effort,
    opts.body.webSearch,
    opts.body.commandKey,
    opts.body.clientContext,
    liveContextBlock,
  );

  const candidateModels =
    opts.provider === 'groq'
      ? await getGroqFallbackOrder(opts.apiKey, initialModelId, hasImageAttachment)
      : [initialModelId];

  let chosenModelId = candidateModels[0] || initialModelId;
  let upstream: Response | null = null;
  let lastStatus = 500;
  let lastRawErr = '';
  let lastRetryAfter: string | null = null;

  for (let i = 0; i < candidateModels.length; i++) {
    if (opts.signal.aborted) break;
    const candidate = candidateModels[i];
    // On HTTP 413 retry, trim earlier turns/text to stay under strict Free-Tier TPM limits
    const payloadMessages =
      lastStatus === 413 && formattedMessages.length > 2
        ? [formattedMessages[0], formattedMessages[formattedMessages.length - 1]]
        : formattedMessages;

    const attempt = await fetch(opts.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${opts.apiKey}`,
        ...(opts.extraHeaders ?? {}),
      },
      body: JSON.stringify({
        model: candidate,
        stream: true,
        stream_options: { include_usage: true },
        ...(opts.provider === 'groq'
          ? {
            max_completion_tokens: opts.body.voiceMode
              ? 512
              : /allam/i.test(candidate)
                ? 4096
                : Math.min(16384, Math.max(1024, Number(adminStore.siteConfig.maxOutputTokens) || 8192)),
          }
          : {}),
        messages: payloadMessages,
      }),
      signal: opts.signal,
    });

    if (attempt.ok) {
      upstream = attempt;
      chosenModelId = candidate;
      break;
    }

    lastStatus = attempt.status;
    lastRawErr = await attempt.text().catch(() => '');
    lastRetryAfter = attempt.headers.get('retry-after');

    if (opts.provider === 'groq' && attempt.status === 429) {
      markGroqModelCooldown(opts.apiKey, candidate, lastRawErr, lastRetryAfter);
    }

    const canRetryGroq =
      opts.provider === 'groq' &&
      i < candidateModels.length - 1 &&
      (attempt.status === 429 ||
        attempt.status === 404 ||
        attempt.status === 413 ||
        (attempt.status === 400 && /decommissioned|not found|does not support/i.test(lastRawErr)));

    if (!canRetryGroq) {
      break;
    }
  }

  if (!upstream || !upstream.ok) {
    const classified = classifyHttpError(
      lastStatus,
      lastRawErr,
      opts.provider,
      opts.apiKey,
      lastRetryAfter,
    );
    writeSse(res, { errorCode: classified.code, error: classified.message });
    res.end();
    return;
  }

  const reader = upstream.body?.getReader();
  if (!reader) {
    writeSse(res, { errorCode: 'UPSTREAM_ERROR', error: 'Streaming body unavailable.' });
    res.end();
    return;
  }

  const decoder = new TextDecoder();
  let buffer = '';
  let emitted = false;
  let outputChars = 0;
  let realInputTokens: number | null = null;
  let realOutputTokens: number | null = null;

  while (!opts.signal.aborted) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const raw = line.slice(5).trim();
      if (!raw || raw === '[DONE]') continue;
      try {
        const parsed = JSON.parse(raw) as {
          choices?: Array<{ delta?: { content?: string } }>;
          usage?: { prompt_tokens?: number; completion_tokens?: number };
          x_groq?: { usage?: { prompt_tokens?: number; completion_tokens?: number } };
          error?: { message?: string; code?: string };
        };
        if (parsed.error?.message) {
          const c = classifyHttpError(500, JSON.stringify(parsed), opts.provider, opts.apiKey);
          writeSse(res, { errorCode: c.code, error: c.message });
          continue;
        }
        const usageObj = parsed.usage || parsed.x_groq?.usage;
        if (usageObj) {
          if (typeof usageObj.prompt_tokens === 'number') realInputTokens = usageObj.prompt_tokens;
          if (typeof usageObj.completion_tokens === 'number') realOutputTokens = usageObj.completion_tokens;
        }
        const delta = parsed.choices?.[0]?.delta?.content;
        if (typeof delta === 'string' && delta.length > 0) {
          emitted = true;
          outputChars += delta.length;
          writeSse(res, { delta });
        }
      } catch {
        // Ignore partial SSE JSON chunk
      }
    }
  }

  if (!emitted && !opts.signal.aborted) {
    writeSse(res, { errorCode: 'UPSTREAM_ERROR', error: 'No response text returned.' });
  } else if (!opts.signal.aborted) {
    const hasReal = realInputTokens !== null || realOutputTokens !== null;
    const estIn = Math.max(1, Math.ceil(estimateInputChars(opts.body.messages ?? [], sysPrompt) / 4));
    const estOut = Math.max(1, Math.ceil(outputChars / 4));
    writeSse(res, {
      done: true,
      model: chosenModelId,
      usage: {
        inputTokens: realInputTokens ?? estIn,
        outputTokens: realOutputTokens ?? estOut,
        estimated: !hasReal,
      },
    });
  }
  res.end();
}

async function streamAnthropic(
  res: express.Response,
  opts: {
    apiKey: string;
    modelId: string;
    body: ChatRequestBody;
    signal: AbortSignal;
  },
) {
  const latestUserText = getLatestUserText(opts.body.messages);
  const pluginResult = await executeEnabledPlugins({
    latestUserText,
    enabledPlugins: opts.body.enabledPlugins,
    webSearch: opts.body.webSearch,
    clientContext: opts.body.clientContext,
  });
  const liveContextBlock = pluginResult.contextBlock;
  const sysPrompt = buildSystemPrompt(
    opts.body.customInstructions,
    opts.body.voiceMode,
    opts.body.personalization,
    opts.body.effort,
    opts.body.webSearch,
    opts.body.commandKey,
    opts.body.clientContext,
    latestUserText,
    liveContextBlock,
  );
  const upstream = await fetch(`${ANTHROPIC_API_BASE}/messages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': opts.apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: opts.modelId,
      max_tokens: 4096,
      stream: true,
      system: sysPrompt,
      messages: toAnthropicMessages(opts.body.messages ?? []),
    }),
    signal: opts.signal,
  });

  if (!upstream.ok) {
    const rawErr = await upstream.text().catch(() => '');
    const classified = classifyHttpError(
      upstream.status,
      rawErr,
      'anthropic',
      opts.apiKey,
      upstream.headers.get('retry-after'),
    );
    writeSse(res, { errorCode: classified.code, error: classified.message });
    res.end();
    return;
  }

  const reader = upstream.body?.getReader();
  if (!reader) {
    writeSse(res, { errorCode: 'UPSTREAM_ERROR', error: 'Streaming body unavailable.' });
    res.end();
    return;
  }

  const decoder = new TextDecoder();
  let buffer = '';
  let emitted = false;
  let outputChars = 0;
  let realInputTokens: number | null = null;
  let realOutputTokens: number | null = null;

  while (!opts.signal.aborted) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const raw = line.slice(5).trim();
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw) as {
          type?: string;
          message?: { usage?: { input_tokens?: number } };
          usage?: { output_tokens?: number };
          delta?: { type?: string; text?: string };
          error?: { type?: string; message?: string };
        };
        if (parsed.type === 'error' || parsed.error) {
          const c = classifyHttpError(400, JSON.stringify(parsed), 'anthropic', opts.apiKey);
          writeSse(res, { errorCode: c.code, error: c.message });
          continue;
        }
        if (parsed.type === 'message_start' && typeof parsed.message?.usage?.input_tokens === 'number') {
          realInputTokens = parsed.message.usage.input_tokens;
        }
        if (parsed.type === 'message_delta' && typeof parsed.usage?.output_tokens === 'number') {
          realOutputTokens = parsed.usage.output_tokens;
        }
        if (
          parsed.type === 'content_block_delta' &&
          parsed.delta?.type === 'text_delta' &&
          typeof parsed.delta.text === 'string' &&
          parsed.delta.text.length > 0
        ) {
          emitted = true;
          outputChars += parsed.delta.text.length;
          writeSse(res, { delta: parsed.delta.text });
        }
      } catch {
        // Ignore partial chunk
      }
    }
  }

  if (!emitted && !opts.signal.aborted) {
    writeSse(res, { errorCode: 'UPSTREAM_ERROR', error: 'No response text returned.' });
  } else if (!opts.signal.aborted) {
    const hasReal = realInputTokens !== null || realOutputTokens !== null;
    const estIn = Math.max(1, Math.ceil(estimateInputChars(opts.body.messages ?? [], sysPrompt) / 4));
    const estOut = Math.max(1, Math.ceil(outputChars / 4));
    writeSse(res, {
      done: true,
      model: chosenModelId,
      usage: {
        inputTokens: realInputTokens ?? estIn,
        outputTokens: realOutputTokens ?? estOut,
        estimated: !hasReal,
      },
    });
  }
  res.end();
}

app.post('/api/chat', async (req, res) => {
  const body = (req.body ?? {}) as ChatRequestBody;
  const messages = Array.isArray(body.messages) ? body.messages : [];

  if (messages.length === 0) {
    res
      .status(400)
      .json({ errorCode: 'UPSTREAM_ERROR', error: 'At least one message is required.' });
    return;
  }

  const clientApiKey = req.get('x-ember-api-key')?.trim() || '';
  const headerProvider = parseProvider(req.get('x-ember-provider') || body.provider);
  const serverDefault = getServerDefaultConfig();
  const parsed = splitNamespacedModel(
    body.model?.trim() || '',
    headerProvider || serverDefault?.provider || null,
  );
  const provider = parsed.provider;
  const rawModelCandidate = parsed.rawModel || serverDefault?.defaultModel || '';
  const rawModel =
    provider === 'groq' && /allam|orpheus|whisper|playai|guard/i.test(rawModelCandidate)
      ? serverDefault?.defaultModel || 'openai/gpt-oss-120b'
      : rawModelCandidate;
  const apiKey =
    clientApiKey ||
    (serverDefault && provider === serverDefault.provider ? serverDefault.apiKey : '');

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const directClockReply = tryDirectClockAnswer(getLatestUserText(messages), body.clientContext);
  if (directClockReply) {
    writeSse(res, { delta: directClockReply });
    writeSse(res, {
      done: true,
      usage: { inputTokens: 0, outputTokens: estimateTokens(directClockReply) },
    });
    res.end();
    return;
  }

  if (!apiKey || !provider || !rawModel) {
    writeSse(res, {
      errorCode: 'MISSING_KEY',
      error:
        'No verified API key selected. Open Settings → API Keys, choose a provider, paste your key, and tap Verify.',
    });
    res.end();
    return;
  }

  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  });

  try {
    if (provider === 'openai') {
      await streamOpenAiCompatible(res, {
        provider: 'openai',
        url: `${OPENAI_API_BASE}/chat/completions`,
        apiKey,
        modelId: rawModel,
        body,
        signal: controller.signal,
      });
      return;
    }

    if (provider === 'groq') {
      await streamOpenAiCompatible(res, {
        provider: 'groq',
        url: `${GROQ_API_BASE}/chat/completions`,
        apiKey,
        modelId: rawModel,
        body,
        signal: controller.signal,
      });
      return;
    }

    if (provider === 'openrouter') {
      await streamOpenAiCompatible(res, {
        provider: 'openrouter',
        url: `${OPENROUTER_API_BASE}/chat/completions`,
        apiKey,
        modelId: rawModel,
        extraHeaders: {
          'HTTP-Referer': 'http://localhost:5173',
          'X-Title': 'Loga ML Ai',
        },
        body,
        signal: controller.signal,
      });
      return;
    }

    if (provider === 'anthropic') {
      await streamAnthropic(res, {
        apiKey,
        modelId: rawModel,
        body,
        signal: controller.signal,
      });
      return;
    }

    // Gemini streaming (with Gemma support & automatic free-tier fallback models on quota/404)
    const primaryModel = rawModel.replace(/^models\//, '');
    const latestUserText = getLatestUserText(messages);
    const pluginResult = await executeEnabledPlugins({
      latestUserText,
      enabledPlugins: body.enabledPlugins,
      webSearch: body.webSearch,
      clientContext: body.clientContext,
    });
    const liveContextBlock = pluginResult.contextBlock;
    const sysPrompt = buildSystemPrompt(
      body.customInstructions,
      body.voiceMode,
      body.personalization,
      body.effort,
      body.webSearch,
      body.commandKey,
      body.clientContext,
      latestUserText,
      liveContextBlock,
    );

    const buildGeminiPayload = (modelId: string, enableSearchTool: boolean) => {
      const isGemma = /^gemma/i.test(modelId);
      const baseContents = toGeminiContents(messages);

      if (isGemma && baseContents.length > 0 && sysPrompt.trim()) {
        const cloned = baseContents.map((c, idx) =>
          idx === 0
            ? {
              ...c,
              parts: [{ text: `${sysPrompt}\n\n---\n\n` }, ...c.parts],
            }
            : c,
        );
        return { contents: cloned };
      }

      return {
        systemInstruction: {
          parts: [{ text: sysPrompt }],
        },
        contents: baseContents,
        ...(enableSearchTool ? { tools: [{ google_search: {} }] } : {}),
      };
    };

    const callGeminiStream = (modelId: string, enableSearchTool: boolean) =>
      fetch(
        `${GEMINI_API_BASE}/models/${encodeURIComponent(modelId)}:streamGenerateContent?alt=sse`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify(buildGeminiPayload(modelId, enableSearchTool)),
          signal: controller.signal,
        },
      );

    let chosenModel = primaryModel;
    let geminiRes = await callGeminiStream(chosenModel, Boolean(body.webSearch));
    if (body.webSearch && !geminiRes.ok && geminiRes.status === 400) {
      geminiRes = await callGeminiStream(chosenModel, false);
    }

    let lastRawErr = !geminiRes.ok ? await geminiRes.text().catch(() => '') : '';
    let lastStatus = geminiRes.status;
    let lastRetryAfter = geminiRes.headers.get('retry-after');

    // If selected Gemini model hits quota/limit:0/404, try free-tier fallback models on the same key
    if (!geminiRes.ok && (geminiRes.status === 429 || geminiRes.status === 404)) {
      const fallbackCandidates = [
        'gemini-2.5-flash-lite',
        'gemini-2.0-flash',
        'gemini-2.0-flash-lite',
        'gemma-3-27b-it',
        'gemma-3-12b-it',
      ].filter((candidate) => candidate !== primaryModel);

      for (const candidate of fallbackCandidates) {
        if (controller.signal.aborted) break;
        const probeRes = await callGeminiStream(candidate, false);
        if (probeRes.ok) {
          geminiRes = probeRes;
          chosenModel = candidate;
          break;
        }
        // Keep primary error detail unless a candidate hit a non-404 error
        if (probeRes.status !== 404) {
          await probeRes.text().catch(() => '');
        }
      }
    }

    if (!geminiRes.ok) {
      const classified = classifyHttpError(
        lastStatus,
        lastRawErr,
        'gemini',
        apiKey,
        lastRetryAfter,
      );
      writeSse(res, { errorCode: classified.code, error: classified.message });
      res.end();
      return;
    }

    const reader = geminiRes.body?.getReader();
    if (!reader) {
      writeSse(res, { errorCode: 'UPSTREAM_ERROR', error: 'Streaming body unavailable.' });
      res.end();
      return;
    }

    const decoder = new TextDecoder();
    let buffer = '';
    let emitted = false;
    let outputChars = 0;
    let realInputTokens: number | null = null;
    let realOutputTokens: number | null = null;

    while (!controller.signal.aborted) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const raw = line.slice(5).trim();
        if (!raw || raw === '[DONE]') continue;
        try {
          const parsed = JSON.parse(raw) as {
            candidates?: Array<{
              content?: { parts?: Array<{ text?: string; thought?: boolean }> };
            }>;
            usageMetadata?: {
              promptTokenCount?: number;
              candidatesTokenCount?: number;
            };
            error?: { code?: number; message?: string };
          };
          if (parsed.error?.message) {
            const c = classifyHttpError(
              parsed.error.code || 500,
              JSON.stringify(parsed),
              'gemini',
              apiKey,
            );
            writeSse(res, { errorCode: c.code, error: c.message });
            continue;
          }
          if (parsed.usageMetadata) {
            if (typeof parsed.usageMetadata.promptTokenCount === 'number') {
              realInputTokens = parsed.usageMetadata.promptTokenCount;
            }
            if (typeof parsed.usageMetadata.candidatesTokenCount === 'number') {
              realOutputTokens = parsed.usageMetadata.candidatesTokenCount;
            }
          }
          const parts = parsed.candidates?.[0]?.content?.parts ?? [];
          for (const part of parts) {
            if (part.thought) continue;
            if (typeof part.text === 'string' && part.text.length > 0) {
              emitted = true;
              outputChars += part.text.length;
              writeSse(res, { delta: part.text });
            }
          }
        } catch {
          // Ignore malformed chunk
        }
      }
    }

    if (!emitted && !controller.signal.aborted) {
      writeSse(res, {
        errorCode: 'UPSTREAM_ERROR',
        error: 'No response text was returned by the model.',
      });
    } else if (!controller.signal.aborted) {
      const hasReal = realInputTokens !== null || realOutputTokens !== null;
      const estIn = estimateTokens(
        `${sysPrompt} ${messages.map((m) => m.content).join(' ')}`,
      );
      const estOut = Math.max(1, Math.ceil(outputChars / 4));
      writeSse(res, {
        done: true,
        model: chosenModel,
        usage: {
          inputTokens: realInputTokens ?? estIn,
          outputTokens: realOutputTokens ?? estOut,
          estimated: !hasReal,
        },
      });
    }
    res.end();
  } catch (err) {
    if (!controller.signal.aborted) {
      const msg = sanitizeSecret(err instanceof Error ? err.message : 'Network error', apiKey);
      console.error(`Stream exception (${provider}):`, msg);
      writeSse(res, {
        errorCode: 'NO_INTERNET',
        error: `Unable to reach ${providerLabel(provider)}. Check your internet connection and try again.`,
      });
      res.end();
    }
  }
});

app.post('/api/transcribe', async (req, res) => {
  const body = (req.body ?? {}) as {
    audioBase64?: string;
    mimeType?: string;
    language?: string;
  };
  const audioBase64 = (body.audioBase64 || '').trim();
  if (!audioBase64) {
    res.status(400).json({ errorCode: 'UPSTREAM_ERROR', error: 'No audio data received.' });
    return;
  }

  const clientApiKey = req.get('x-ember-api-key')?.trim() || '';
  const headerProvider = parseProvider(req.get('x-ember-provider'));
  const serverDefault = getServerDefaultConfig();

  let sttProvider: 'groq' | 'openai' | null = null;
  let sttApiKey = '';

  if (clientApiKey && (headerProvider === 'groq' || headerProvider === 'openai')) {
    sttProvider = headerProvider;
    sttApiKey = clientApiKey;
  } else if (serverDefault?.provider === 'groq' && serverDefault.apiKey) {
    sttProvider = 'groq';
    sttApiKey = serverDefault.apiKey;
  }

  if (!sttProvider || !sttApiKey) {
    res.status(401).json({
      errorCode: 'MISSING_KEY',
      error: 'Voice transcription requires an active Groq or OpenAI key.',
    });
    return;
  }

  const cleanMime = (body.mimeType || 'audio/webm').split(';')[0].trim() || 'audio/webm';
  const ext = cleanMime.includes('mp4') || cleanMime.includes('m4a')
    ? 'm4a'
    : cleanMime.includes('ogg')
      ? 'ogg'
      : cleanMime.includes('wav')
        ? 'wav'
        : 'webm';

  try {
    const audioBuf = Buffer.from(audioBase64, 'base64');
    if (audioBuf.byteLength < 400) {
      res.json({ text: '' });
      return;
    }

    const form = new FormData();
    form.append('file', new Blob([audioBuf], { type: cleanMime }), `speech.${ext}`);
    form.append(
      'model',
      sttProvider === 'groq' ? 'whisper-large-v3-turbo' : 'whisper-1',
    );
    const rawLang = (body.language || '').trim().toLowerCase();
    const isAutoDetect = !rawLang || rawLang === 'auto';
    const shortLang = rawLang.split('-')[0].trim();
    if (!isAutoDetect && shortLang && /^[a-z]{2}$/i.test(shortLang)) {
      form.append('language', shortLang.toLowerCase());
    }
    form.append('temperature', '0');
    form.append(
      'prompt',
      shortLang === 'ta'
        ? 'Natural conversation in Tamil (தமிழ்) and English. Accurate spelling and punctuation.'
        : isAutoDetect
          ? 'Clear conversation in English, Tamil (தமிழ்), Tanglish, or Hindi. Transcribe the exact spoken words accurately.'
          : 'Clear accurate spoken transcription with proper punctuation.',
    );
    form.append('response_format', 'verbose_json');

    const url =
      sttProvider === 'groq'
        ? `${GROQ_API_BASE}/audio/transcriptions`
        : `${OPENAI_API_BASE}/audio/transcriptions`;

    const upstream = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${sttApiKey}` },
      body: form,
      signal: AbortSignal.timeout(10_000),
    });

    if (!upstream.ok) {
      const rawErr = await upstream.text().catch(() => '');
      const classified = classifyHttpError(
        upstream.status,
        rawErr,
        sttProvider,
        sttApiKey,
        upstream.headers.get('retry-after'),
      );
      res.status(upstream.status).json({
        errorCode: classified.code,
        error: classified.message,
      });
      return;
    }

    const data = (await upstream.json()) as { text?: string; language?: string };
    const rawTranscript = (data.text || '').trim();
    const letterCount = (rawTranscript.match(/[\p{L}\p{N}]/gu) ?? []).length;
    const bareTranscript = rawTranscript.replace(/^[\s.,!?'"…—-]+|[\s.,!?'"…—-]+$/g, '').trim();
    const isNoiseHallucination =
      letterCount < 2 ||
      /^(?:thank you(?: for watching| very much)?|thanks(?: for watching)?|please subscribe|subscribe|like and subscribe|subtitles by.*|amara\.org.*|bye(?:-bye)?|goodbye|you|okay|\[.*\]|\(.*\))$/i.test(
        bareTranscript,
      );
    res.json({
      text: isNoiseHallucination ? '' : rawTranscript,
      detectedLanguage: isNoiseHallucination
        ? undefined
        : (data.language || '').trim().toLowerCase() || undefined,
    });
  } catch (err) {
    const msg = sanitizeSecret(err instanceof Error ? err.message : 'Network error', sttApiKey);
    res.status(503).json({
      errorCode: 'NO_INTERNET',
      error: `Voice transcription failed (${msg}).`,
    });
  }
});

const dataDir = process.env.EMBER_DATA_DIR
  ? path.resolve(process.env.EMBER_DATA_DIR)
  : process.env.VERCEL
    ? path.join('/tmp', 'loga-ml-ai-data')
    : path.join(rootDir, '.data');
const sharesDir = path.join(dataDir, 'shares');
const adminConfigPath = path.join(dataDir, 'admin-config.json');
const adminLockoutPath = path.join(dataDir, 'admin-lockout.json');
const usersRegistryPath = path.join(dataDir, 'users-registry.json');
const userSyncDir = path.join(dataDir, 'user-sync');
try {
  fs.mkdirSync(sharesDir, { recursive: true });
  fs.mkdirSync(userSyncDir, { recursive: true });
} catch {
  // Read-only filesystem fallback handled safely in handlers
}

interface ServerPromptTemplate {
  id: string;
  title: string;
  desc: string;
  prompt: string;
}

interface ServerSiteConfig {
  appName: string;
  logoUrl: string;
  creatorName: string;
  homeGreeting: string;
  homeHeadline: string;
  homePlaceholder: string;
  chatPlaceholder: string;
  workingLabel: string;
  announcementEnabled: boolean;
  announcementText: string;
  accentColor: string;
  accentSecondary: string;
  glowColor: string;
  defaultTheme: 'ember' | 'dark' | 'light';
  defaultFontSize: 'small' | 'medium' | 'large';
  userBubbleStyle: 'gradient' | 'glass' | 'solid';
  globalSystemPrompt: string;
  defaultResponseStyle: 'balanced' | 'concise' | 'detailed' | 'technical' | 'creative';
  defaultEffort: PromptEffort;
  defaultLanguage: 'en' | 'ta' | 'es' | 'fr' | 'hi' | 'ja';
  maxPdfChars: number;
  maxOutputTokens: number;
  allowGuestLogin: boolean;
  allowBiometricLogin: boolean;
  allowVoiceMode: boolean;
  allowFileUploads: boolean;
  allowChatSharing: boolean;
  allowByok: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  promptLibrary: ServerPromptTemplate[];
}

interface ServerAppUpdateConfig {
  enabled: boolean;
  versionName: string;
  versionCode: number;
  title: string;
  notes: string;
  highlights: string[];
  apkUrl: string;
  mandatory: boolean;
  publishedAt: number;
}

const DEFAULT_APP_UPDATE_CONFIG: ServerAppUpdateConfig = {
  enabled: Boolean(process.env.APP_LATEST_APK_URL && process.env.APP_LATEST_VERSION),
  versionName: (process.env.APP_LATEST_VERSION || '1.0.4').trim(),
  versionCode: Number(process.env.APP_LATEST_VERSION_CODE || 5) || 5,
  title: (process.env.APP_UPDATE_TITLE || 'New Update').trim(),
  notes: (
    process.env.APP_UPDATE_NOTES ||
    'Cloud chat sync across web & app, direct share link opening in app, notification chat routing, and smoother performance.'
  ).trim(),
  highlights: [
    'Same chat history across website and Android app',
    'Shared links open directly inside Loga ML Ai',
    'Tapping a notification jumps straight to that chat',
    'In-app Software Update downloader & installer',
  ],
  apkUrl: (process.env.APP_LATEST_APK_URL || '').trim(),
  mandatory: process.env.APP_UPDATE_MANDATORY === 'true',
  publishedAt: Date.now(),
};

function normalizeAppUpdateConfig(raw: Partial<ServerAppUpdateConfig> | undefined): ServerAppUpdateConfig {
  const src = raw ?? {};
  const d = DEFAULT_APP_UPDATE_CONFIG;
  const apkUrlRaw = typeof src.apkUrl === 'string' ? src.apkUrl.trim() : '';
  const safeApkUrl = /^https:\/\//i.test(apkUrlRaw) || /^http:\/\//i.test(apkUrlRaw) ? apkUrlRaw : '';
  const highlights = Array.isArray(src.highlights)
    ? src.highlights
        .map((h) => (typeof h === 'string' ? h.trim().slice(0, 120) : ''))
        .filter(Boolean)
        .slice(0, 6)
    : d.highlights;
  return {
    enabled: Boolean(src.enabled),
    versionName:
      (typeof src.versionName === 'string' ? src.versionName.trim() : '').slice(0, 24) ||
      d.versionName,
    versionCode: Math.max(1, Math.min(999999, Number(src.versionCode) || d.versionCode)),
    title: (typeof src.title === 'string' ? src.title.trim() : '').slice(0, 80) || d.title,
    notes: (typeof src.notes === 'string' ? src.notes.trim() : '').slice(0, 1200) || d.notes,
    highlights,
    apkUrl: safeApkUrl,
    mandatory: Boolean(src.mandatory),
    publishedAt: Number(src.publishedAt) || Date.now(),
  };
}

interface AdminStoreFile {
  siteConfig: ServerSiteConfig;
  appUpdate?: ServerAppUpdateConfig;
  defaultKeyOverride: {
    enabled: boolean;
    provider: ProviderId;
    apiKey: string;
    defaultModel: string;
    updatedAt: number;
  } | null;
  adminAuth: {
    salt: string;
    hash: string;
    updatedAt: number;
  } | null;
  adminBiometrics?: Array<{
    credentialIdB64Url: string;
    publicKeySpkiB64?: string;
    deviceLabel?: string;
    addedAt: number;
  }>;
}

const DEFAULT_SERVER_SITE_CONFIG: ServerSiteConfig = {
  appName: 'Loga ML Ai',
  logoUrl: '/loga-ml-mark.png',
  creatorName: 'Loganathan M',
  homeGreeting: 'Good to see you',
  homeHeadline: 'What shall we create today?',
  homePlaceholder: 'Ask anything or describe your idea',
  chatPlaceholder: 'Message Loga ML Ai…',
  workingLabel: 'Loga ML Ai is working…',
  announcementEnabled: false,
  announcementText: '',
  accentColor: '#2563EB',
  accentSecondary: '#0EA5E9',
  glowColor: '#1D4ED8',
  defaultTheme: 'light',
  defaultFontSize: 'medium',
  userBubbleStyle: 'gradient',
  globalSystemPrompt: '',
  defaultResponseStyle: 'balanced',
  defaultEffort: 'Medium',
  defaultLanguage: 'en',
  maxPdfChars: 90000,
  maxOutputTokens: 8192,
  allowGuestLogin: true,
  allowBiometricLogin: true,
  allowVoiceMode: true,
  allowFileUploads: true,
  allowChatSharing: true,
  allowByok: true,
  maintenanceMode: false,
  maintenanceMessage: 'Loga ML Ai is undergoing scheduled maintenance. Please check back shortly.',
  promptLibrary: [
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
  ],
};

function sanitizeHexColor(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed : fallback;
}

function normalizeSiteConfig(raw?: Partial<ServerSiteConfig>): ServerSiteConfig {
  const src = raw ?? {};
  const d = DEFAULT_SERVER_SITE_CONFIG;
  const cleanTemplates = Array.isArray(src.promptLibrary)
    ? src.promptLibrary
      .slice(0, 12)
      .filter((item) => item && typeof item.title === 'string' && item.title.trim())
      .map((item, idx) => ({
        id: typeof item.id === 'string' && item.id.trim() ? item.id.slice(0, 60) : `tpl-${idx + 1}`,
        title: item.title.trim().slice(0, 60),
        desc: typeof item.desc === 'string' ? item.desc.trim().slice(0, 120) : '',
        prompt: typeof item.prompt === 'string' ? item.prompt.slice(0, 2000) : '',
      }))
    : d.promptLibrary;

  return {
    appName: (typeof src.appName === 'string' ? src.appName.trim() : '').slice(0, 48) || d.appName,
    logoUrl:
      typeof src.logoUrl === 'string' &&
        (src.logoUrl.startsWith('/') || src.logoUrl.startsWith('data:image/') || src.logoUrl.startsWith('https://')) &&
        src.logoUrl.length <= 400_000
        ? src.logoUrl
        : d.logoUrl,
    creatorName:
      (typeof src.creatorName === 'string' ? src.creatorName.trim() : '').slice(0, 64) ||
      d.creatorName,
    homeGreeting:
      (typeof src.homeGreeting === 'string' ? src.homeGreeting.trim() : '').slice(0, 60) ||
      d.homeGreeting,
    homeHeadline:
      (typeof src.homeHeadline === 'string' ? src.homeHeadline.trim() : '').slice(0, 90) ||
      d.homeHeadline,
    homePlaceholder:
      (typeof src.homePlaceholder === 'string' ? src.homePlaceholder.trim() : '').slice(0, 90) ||
      d.homePlaceholder,
    chatPlaceholder:
      (typeof src.chatPlaceholder === 'string' ? src.chatPlaceholder.trim() : '').slice(0, 90) ||
      d.chatPlaceholder,
    workingLabel:
      (typeof src.workingLabel === 'string' ? src.workingLabel.trim() : '').slice(0, 70) ||
      d.workingLabel,
    announcementEnabled: Boolean(src.announcementEnabled),
    announcementText:
      typeof src.announcementText === 'string' ? src.announcementText.trim().slice(0, 220) : '',
    accentColor: sanitizeHexColor(src.accentColor, d.accentColor),
    accentSecondary: sanitizeHexColor(src.accentSecondary, d.accentSecondary),
    glowColor: sanitizeHexColor(src.glowColor, d.glowColor),
    defaultTheme:
      src.defaultTheme === 'ember' || src.defaultTheme === 'dark' || src.defaultTheme === 'light'
        ? src.defaultTheme
        : d.defaultTheme,
    defaultFontSize:
      src.defaultFontSize === 'small' || src.defaultFontSize === 'large'
        ? src.defaultFontSize
        : 'medium',
    userBubbleStyle:
      src.userBubbleStyle === 'glass' || src.userBubbleStyle === 'solid'
        ? src.userBubbleStyle
        : 'gradient',
    globalSystemPrompt:
      typeof src.globalSystemPrompt === 'string' ? src.globalSystemPrompt.slice(0, 4000) : '',
    defaultResponseStyle:
      src.defaultResponseStyle === 'concise' ||
        src.defaultResponseStyle === 'detailed' ||
        src.defaultResponseStyle === 'technical' ||
        src.defaultResponseStyle === 'creative'
        ? src.defaultResponseStyle
        : 'balanced',
    defaultEffort:
      src.defaultEffort === 'Low' ||
        src.defaultEffort === 'High' ||
        src.defaultEffort === 'Extra' ||
        src.defaultEffort === 'Max'
        ? src.defaultEffort
        : 'Medium',
    defaultLanguage:
      src.defaultLanguage === 'ta' ||
        src.defaultLanguage === 'hi' ||
        src.defaultLanguage === 'es' ||
        src.defaultLanguage === 'fr' ||
        src.defaultLanguage === 'ja'
        ? src.defaultLanguage
        : 'en',
    maxPdfChars: Math.min(120000, Math.max(20000, Number(src.maxPdfChars) || d.maxPdfChars)),
    maxOutputTokens: Math.min(
      16384,
      Math.max(1024, Number(src.maxOutputTokens) || d.maxOutputTokens),
    ),
    allowGuestLogin: src.allowGuestLogin !== false,
    allowBiometricLogin: src.allowBiometricLogin !== false,
    allowVoiceMode: src.allowVoiceMode !== false,
    allowFileUploads: src.allowFileUploads !== false,
    allowChatSharing: src.allowChatSharing !== false,
    allowByok: src.allowByok !== false,
    maintenanceMode: Boolean(src.maintenanceMode),
    maintenanceMessage:
      (typeof src.maintenanceMessage === 'string' ? src.maintenanceMessage.trim() : '').slice(
        0,
        240,
      ) || d.maintenanceMessage,
    promptLibrary: cleanTemplates,
  };
}

function loadAdminStore(): AdminStoreFile {
  try {
    if (fs.existsSync(adminConfigPath)) {
      const parsed = JSON.parse(fs.readFileSync(adminConfigPath, 'utf8')) as Partial<AdminStoreFile>;
      return {
        siteConfig: normalizeSiteConfig(parsed.siteConfig),
        appUpdate: normalizeAppUpdateConfig(parsed.appUpdate),
        defaultKeyOverride: parsed.defaultKeyOverride ?? null,
        adminAuth: parsed.adminAuth ?? null,
        adminBiometrics: Array.isArray(parsed.adminBiometrics) ? parsed.adminBiometrics : [],
      };
    }
  } catch {
    // Fallback cleanly to defaults
  }
  return {
    siteConfig: { ...DEFAULT_SERVER_SITE_CONFIG },
    appUpdate: { ...DEFAULT_APP_UPDATE_CONFIG },
    defaultKeyOverride: null,
    adminAuth: null,
    adminBiometrics: [],
  };
}

let adminStore: AdminStoreFile = loadAdminStore();

function saveAdminStore(next: AdminStoreFile): void {
  adminStore = next;
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(adminConfigPath, JSON.stringify(next, null, 2), 'utf8');
}

const ADMIN_MAX_FAILED_ATTEMPTS = 5;
const ADMIN_LOCKOUT_MS = 5 * 60 * 1000;

interface AdminLockoutEntry {
  failedAttempts: number;
  lockedUntil: number;
  updatedAt: number;
}

function loadAdminLockouts(): Record<string, AdminLockoutEntry> {
  try {
    if (fs.existsSync(adminLockoutPath)) {
      const parsed = JSON.parse(fs.readFileSync(adminLockoutPath, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        return parsed as Record<string, AdminLockoutEntry>;
      }
    }
  } catch {
    // Fallback cleanly
  }
  return {};
}

let adminLockouts: Record<string, AdminLockoutEntry> = loadAdminLockouts();

function saveAdminLockouts(): void {
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(adminLockoutPath, JSON.stringify(adminLockouts), 'utf8');
  } catch {
    // Ignore persistence failure
  }
}

type UserAuthProvider = 'google.com' | 'password' | 'anonymous' | 'biometric' | 'unknown';

interface ServerUserRecord {
  uid: string;
  fullName: string;
  callMe?: string;
  email: string;
  age?: number;
  workType?: string;
  providerId: UserAuthProvider;
  chatCount: number;
  messageCount: number;
  createdAt: number;
  lastLoginAt: number;
  lastActiveAt: number;
}

function loadUsersRegistry(): Record<string, ServerUserRecord> {
  try {
    if (fs.existsSync(usersRegistryPath)) {
      const parsed = JSON.parse(fs.readFileSync(usersRegistryPath, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        return parsed as Record<string, ServerUserRecord>;
      }
    }
  } catch {
    // Fallback cleanly
  }
  return {};
}

let usersRegistry: Record<string, ServerUserRecord> = loadUsersRegistry();

function saveUsersRegistry(): void {
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(usersRegistryPath, JSON.stringify(usersRegistry, null, 2), 'utf8');
  } catch {
    // Ignore persistence failure
  }
}

function listUsersForAdmin(): ServerUserRecord[] {
  return Object.values(usersRegistry).sort(
    (a, b) => (b.lastActiveAt || b.lastLoginAt || 0) - (a.lastActiveAt || a.lastLoginAt || 0),
  );
}

app.post('/api/users/sync', (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const rawUid = typeof body.uid === 'string' ? body.uid.trim().replace(/[^a-zA-Z0-9_.:@-]/g, '') : '';
  if (!rawUid || rawUid.length > 128 || rawUid === 'anon') {
    res.status(400).json({ error: 'Valid user uid is required.' });
    return;
  }

  const now = Date.now();
  const prev = usersRegistry[rawUid];
  const rawProvider = typeof body.providerId === 'string' ? body.providerId.trim() : '';
  const providerId: UserAuthProvider =
    rawProvider === 'google.com' ||
      rawProvider === 'password' ||
      rawProvider === 'anonymous' ||
      rawProvider === 'biometric'
      ? rawProvider
      : prev?.providerId ?? 'unknown';

  const fullName =
    typeof body.fullName === 'string' && body.fullName.trim()
      ? body.fullName.trim().slice(0, 80)
      : prev?.fullName || (providerId === 'anonymous' ? 'Guest User' : 'User');

  const callMe =
    typeof body.callMe === 'string' && body.callMe.trim()
      ? body.callMe.trim().slice(0, 60)
      : prev?.callMe;

  const email =
    typeof body.email === 'string' && body.email.trim()
      ? body.email.trim().slice(0, 120)
      : prev?.email || (providerId === 'anonymous' ? 'guest@local' : '');

  const parsedAge = Number(body.age);
  const age =
    Number.isFinite(parsedAge) && parsedAge >= 13 && parsedAge <= 120
      ? Math.round(parsedAge)
      : prev?.age;

  const workType =
    typeof body.workType === 'string' && body.workType.trim()
      ? body.workType.trim().slice(0, 80)
      : prev?.workType;

  const rawChats = Number(body.chatCount);
  const chatCount =
    Number.isFinite(rawChats) && rawChats >= 0 ? Math.round(rawChats) : prev?.chatCount ?? 0;

  const rawMessages = Number(body.messageCount);
  const messageCount =
    Number.isFinite(rawMessages) && rawMessages >= 0 ? Math.round(rawMessages) : prev?.messageCount ?? 0;

  const isLogin = Boolean(body.isLoginEvent);

  const next: ServerUserRecord = {
    uid: rawUid,
    fullName,
    ...(callMe ? { callMe } : {}),
    email,
    ...(age !== undefined ? { age } : {}),
    ...(workType ? { workType } : {}),
    providerId,
    chatCount,
    messageCount,
    createdAt: prev?.createdAt ?? now,
    lastLoginAt: isLogin ? now : prev?.lastLoginAt ?? now,
    lastActiveAt: now,
  };

  usersRegistry[rawUid] = next;
  saveUsersRegistry();
  res.json({ ok: true });
});

function getAdminClientKey(req: express.Request): string {
  const raw = (req.ip || req.socket.remoteAddress || 'local').replace(/^::ffff:/, '');
  return raw === '::1' ? '127.0.0.1' : raw;
}

function getAdminLockoutState(clientKey: string): {
  locked: boolean;
  lockoutUntil: number;
  remainingSeconds: number;
  failedAttempts: number;
} {
  const entry = adminLockouts[clientKey];
  if (!entry) {
    return { locked: false, lockoutUntil: 0, remainingSeconds: 0, failedAttempts: 0 };
  }
  const now = Date.now();
  if (entry.lockedUntil > now) {
    return {
      locked: true,
      lockoutUntil: entry.lockedUntil,
      remainingSeconds: Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000)),
      failedAttempts: entry.failedAttempts,
    };
  }
  if (entry.lockedUntil > 0 && entry.lockedUntil <= now) {
    delete adminLockouts[clientKey];
    saveAdminLockouts();
    return { locked: false, lockoutUntil: 0, remainingSeconds: 0, failedAttempts: 0 };
  }
  if (now - entry.updatedAt > 15 * 60 * 1000) {
    delete adminLockouts[clientKey];
    saveAdminLockouts();
    return { locked: false, lockoutUntil: 0, remainingSeconds: 0, failedAttempts: 0 };
  }
  return {
    locked: false,
    lockoutUntil: 0,
    remainingSeconds: 0,
    failedAttempts: entry.failedAttempts,
  };
}

function recordAdminAuthFailure(clientKey: string): {
  locked: boolean;
  lockoutUntil: number;
  remainingSeconds: number;
  failedAttempts: number;
  attemptsRemaining: number;
} {
  const now = Date.now();
  const prev = getAdminLockoutState(clientKey);
  if (prev.locked) {
    return { ...prev, attemptsRemaining: 0 };
  }
  const nextCount = prev.failedAttempts + 1;
  if (nextCount >= ADMIN_MAX_FAILED_ATTEMPTS) {
    const lockedUntil = now + ADMIN_LOCKOUT_MS;
    adminLockouts[clientKey] = {
      failedAttempts: nextCount,
      lockedUntil,
      updatedAt: now,
    };
    saveAdminLockouts();
    return {
      locked: true,
      lockoutUntil: lockedUntil,
      remainingSeconds: Math.ceil(ADMIN_LOCKOUT_MS / 1000),
      failedAttempts: nextCount,
      attemptsRemaining: 0,
    };
  }
  adminLockouts[clientKey] = {
    failedAttempts: nextCount,
    lockedUntil: 0,
    updatedAt: now,
  };
  saveAdminLockouts();
  return {
    locked: false,
    lockoutUntil: 0,
    remainingSeconds: 0,
    failedAttempts: nextCount,
    attemptsRemaining: ADMIN_MAX_FAILED_ATTEMPTS - nextCount,
  };
}

function clearAdminAuthFailures(clientKey: string): void {
  if (adminLockouts[clientKey]) {
    delete adminLockouts[clientKey];
    saveAdminLockouts();
  }
}

function formatLockWarningMessage(remainingSeconds: number): string {
  const mins = Math.floor(remainingSeconds / 60);
  const secs = remainingSeconds % 60;
  return `Security Warning: Too many incorrect attempts. Locked for ${mins}:${secs
    .toString()
    .padStart(2, '0')} (5 minutes).`;
}

function cleanEnvVal(raw: string | undefined, fallback: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return fallback;
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim() || fallback;
  }
  return trimmed;
}

const ADMIN_ALLOWED_EMAIL = cleanEnvVal(process.env.ADMIN_EMAIL, 'support.loga@gmail.com')
  .toLowerCase();
const ADMIN_ALLOWED_PASSWORD = cleanEnvVal(process.env.ADMIN_PASSWORD, 'Loga@2008');
const ADMIN_DEFAULT_SECURE_PIN = cleanEnvVal(
  process.env.ADMIN_SECURE_PIN || process.env.ADMIN_PASSCODE,
  '1453',
);
const FIREBASE_PROJECT_ID = cleanEnvVal(process.env.VITE_FIREBASE_PROJECT_ID, 'loga-ml-ai');
const ADMIN_TOKEN_SECRET = crypto
  .createHash('sha256')
  .update(
    `${process.env.ADMIN_TOKEN_SECRET || ''}:${ADMIN_ALLOWED_EMAIL}:${ADMIN_ALLOWED_PASSWORD}:${ADMIN_DEFAULT_SECURE_PIN}`,
  )
  .digest();

function hashPasscode(passcode: string, salt: string): string {
  return crypto.scryptSync(passcode, salt, 32).toString('hex');
}

function verifyAdminPasscode(passcode: string): boolean {
  const candidate = passcode.trim();
  if (!candidate) return false;
  if (adminStore.adminAuth?.salt && adminStore.adminAuth?.hash) {
    const computed = hashPasscode(candidate, adminStore.adminAuth.salt);
    return crypto.timingSafeEqual(
      Buffer.from(computed, 'hex'),
      Buffer.from(adminStore.adminAuth.hash, 'hex'),
    );
  }
  return candidate === ADMIN_DEFAULT_SECURE_PIN;
}

let googleCertCache: { certs: Record<string, string>; expiresAt: number } | null = null;

async function fetchGoogleSecureTokenCerts(): Promise<Record<string, string>> {
  if (googleCertCache && Date.now() < googleCertCache.expiresAt) {
    return googleCertCache.certs;
  }
  const r = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
  );
  if (!r.ok) throw new Error('Unable to fetch Google token certificates.');
  const certs = (await r.json()) as Record<string, string>;
  googleCertCache = { certs, expiresAt: Date.now() + 30 * 60 * 1000 };
  return certs;
}

async function verifyFirebaseIdToken(idToken: string): Promise<{
  uid: string;
  email: string;
  emailVerified: boolean;
}> {
  const parts = idToken.split('.');
  if (parts.length !== 3) throw new Error('Invalid Google ID token format.');
  const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
    aud?: string;
    iss?: string;
    exp?: number;
    sub?: string;
    user_id?: string;
    email?: string;
    email_verified?: boolean;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported Google token algorithm.');
  }
  const certs = await fetchGoogleSecureTokenCerts();
  const certPem = certs[header.kid];
  if (!certPem) throw new Error('Google signing certificate not found.');

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${parts[0]}.${parts[1]}`);
  const sigValid = verifier.verify(certPem, parts[2], 'base64url');
  if (!sigValid) throw new Error('Invalid Google token signature.');

  if (!payload.exp || payload.exp * 1000 <= Date.now()) {
    throw new Error('Google sign-in token expired. Please sign in again.');
  }
  if (
    payload.aud !== FIREBASE_PROJECT_ID ||
    payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`
  ) {
    throw new Error('Google token project mismatch.');
  }
  return {
    uid: String(payload.sub || payload.user_id || '').trim(),
    email: String(payload.email || '').trim().toLowerCase(),
    emailVerified: Boolean(payload.email_verified),
  };
}

interface AdminAuthStage {
  email: string;
  method: 'email' | 'google' | 'biometric';
  biometricVerified: boolean;
  expiresAt: number;
}
const adminAuthStages = new Map<string, AdminAuthStage>();

function signAdminTokenPayload(payload: object): string {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', ADMIN_TOKEN_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyAdminTokenPayload<T>(token?: string | null): T | null {
  const t = (token || '').trim();
  const parts = t.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = crypto.createHmac('sha256', ADMIN_TOKEN_SECRET).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    return JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

function issueAdminStageToken(
  email: string,
  method: AdminAuthStage['method'],
  biometricVerified = false,
): string {
  const payload: AdminAuthStage & { k: 'stage' } = {
    k: 'stage',
    email,
    method,
    biometricVerified,
    expiresAt: Date.now() + 10 * 60 * 1000,
  };
  const stageToken = signAdminTokenPayload(payload);
  adminAuthStages.set(stageToken, payload);
  return stageToken;
}

function getValidStage(stageToken?: string | null): AdminAuthStage | null {
  const t = (stageToken || '').trim();
  if (!t) return null;
  const cached = adminAuthStages.get(t);
  if (cached) {
    if (Date.now() > cached.expiresAt) {
      adminAuthStages.delete(t);
      return null;
    }
    return cached;
  }
  const verified = verifyAdminTokenPayload<AdminAuthStage & { k?: string }>(t);
  if (!verified || verified.k !== 'stage' || !verified.expiresAt || Date.now() > verified.expiresAt) {
    return null;
  }
  return verified;
}

const adminSessions = new Map<string, number>();

function issueAdminToken(): string {
  const exp = Date.now() + 24 * 60 * 60 * 1000;
  const token = signAdminTokenPayload({ k: 'session', exp });
  adminSessions.set(token, exp);
  return token;
}

function isAdminTokenValid(token?: string | null): boolean {
  const t = (token || '').trim();
  if (!t) return false;
  const cachedExp = adminSessions.get(t);
  if (cachedExp) {
    if (Date.now() > cachedExp) {
      adminSessions.delete(t);
      return false;
    }
    return true;
  }
  const verified = verifyAdminTokenPayload<{ k?: string; exp?: number }>(t);
  return Boolean(verified && verified.k === 'session' && verified.exp && Date.now() <= verified.exp);
}

function maskKeyForAdmin(key?: string): string {
  const clean = (key || '').trim();
  if (!clean) return '';
  if (clean.length <= 10) return '••••••••';
  return `${clean.slice(0, 6)}••••${clean.slice(-4)}`;
}

function listAllSharesForAdmin() {
  if (!fs.existsSync(sharesDir)) return [];
  const files = fs.readdirSync(sharesDir).filter((f) => f.endsWith('.json'));
  const items: Array<{
    shareId: string;
    title: string;
    modelLabel: string;
    authorName?: string;
    messageCount: number;
    updatedAt: number;
  }> = [];
  for (const file of files) {
    try {
      const rec = JSON.parse(
        fs.readFileSync(path.join(sharesDir, file), 'utf8'),
      ) as StoredShareRecord;
      if (rec?.snapshot?.shareId) {
        items.push({
          shareId: rec.snapshot.shareId,
          title: rec.snapshot.title,
          modelLabel: rec.snapshot.modelLabel,
          ...(rec.snapshot.authorName ? { authorName: rec.snapshot.authorName } : {}),
          messageCount: rec.snapshot.messages.length,
          updatedAt: rec.snapshot.updatedAt,
        });
      }
    } catch {
      // Ignore corrupt share file
    }
  }
  return items.sort((a, b) => b.updatedAt - a.updatedAt);
}

function isValidShareId(shareId: string): boolean {
  return /^[a-zA-Z0-9_-]{8,64}$/.test(shareId);
}

function getShareFilePath(shareId: string): string | null {
  if (!isValidShareId(shareId)) return null;
  const target = path.resolve(sharesDir, `${shareId}.json`);
  if (!target.startsWith(sharesDir + path.sep)) return null;
  return target;
}

interface StoredShareRecord {
  ownerToken: string;
  snapshot: {
    shareId: string;
    title: string;
    modelId: string;
    modelLabel: string;
    authorName?: string;
    createdAt: number;
    updatedAt: number;
    messages: Array<{
      id: string;
      role: 'user' | 'assistant';
      content: string;
      createdAt: number;
      attachments?: Array<{
        id: string;
        name: string;
        mimeType: string;
        sizeBytes: number;
        sizeLabel: string;
        kind: 'image' | 'pdf' | 'text';
        dataUrl?: string;
        previewText?: string;
      }>;
    }>;
  };
}

function sanitizeMessagesForShare(
  rawMessages: unknown[],
): StoredShareRecord['snapshot']['messages'] {
  const out: StoredShareRecord['snapshot']['messages'] = [];
  for (let i = 0; i < rawMessages.length && out.length < 300; i++) {
    const item = rawMessages[i] as Record<string, unknown> | null;
    if (!item || typeof item !== 'object') continue;
    const role = item.role === 'assistant' ? 'assistant' : item.role === 'user' ? 'user' : null;
    if (!role) continue;
    const content = typeof item.content === 'string' ? item.content.slice(0, 100000) : '';
    const hasErrorOnly = Boolean(item.error) && !content.trim();
    if (hasErrorOnly) continue;

    const rawAtts = Array.isArray(item.attachments) ? item.attachments : [];
    const safeAtts = rawAtts
      .slice(0, 6)
      .map((a) => {
        const att = a as Record<string, unknown>;
        const kind: 'image' | 'pdf' | 'text' =
          att.kind === 'image' || att.kind === 'pdf' ? att.kind : 'text';
        const safeDataUrl =
          kind === 'image' &&
            typeof att.dataUrl === 'string' &&
            att.dataUrl.startsWith('data:image/') &&
            att.dataUrl.length <= 1_500_000
            ? att.dataUrl
            : undefined;
        const safePreviewText =
          kind === 'text' && typeof att.previewText === 'string'
            ? att.previewText.slice(0, 8000)
            : undefined;
        return {
          id: typeof att.id === 'string' ? att.id.slice(0, 80) : `att-${i}`,
          name: typeof att.name === 'string' ? att.name.slice(0, 180) : 'attachment',
          mimeType: typeof att.mimeType === 'string' ? att.mimeType.slice(0, 100) : 'application/octet-stream',
          sizeBytes: typeof att.sizeBytes === 'number' ? att.sizeBytes : 0,
          sizeLabel: typeof att.sizeLabel === 'string' ? att.sizeLabel.slice(0, 40) : '',
          kind,
          ...(safeDataUrl ? { dataUrl: safeDataUrl } : {}),
          ...(safePreviewText ? { previewText: safePreviewText } : {}),
        };
      });

    if (!content.trim() && safeAtts.length === 0) continue;

    out.push({
      id: typeof item.id === 'string' ? item.id.slice(0, 80) : `msg-${i + 1}`,
      role,
      content,
      createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
      ...(safeAtts.length > 0 ? { attachments: safeAtts } : {}),
    });
  }
  return out;
}

app.post('/api/shares', (req, res) => {
  const body = (req.body ?? {}) as {
    title?: string;
    modelId?: string;
    modelLabel?: string;
    authorName?: string;
    messages?: unknown[];
    existingShareId?: string;
    ownerToken?: string;
  };

  const sanitizedMessages = sanitizeMessagesForShare(
    Array.isArray(body.messages) ? body.messages : [],
  );
  if (sanitizedMessages.length === 0) {
    res.status(400).json({ error: 'Cannot share an empty conversation.' });
    return;
  }

  const now = Date.now();
  const title =
    (typeof body.title === 'string' ? body.title.trim() : '').slice(0, 140) ||
    'Shared conversation';
  const modelId = (typeof body.modelId === 'string' ? body.modelId.trim() : '').slice(0, 120);
  const modelLabel =
    (typeof body.modelLabel === 'string' ? body.modelLabel.trim() : '').slice(0, 100) ||
    modelId ||
    'Loga ML Ai';
  const authorName =
    typeof body.authorName === 'string' && body.authorName.trim()
      ? body.authorName.trim().slice(0, 60)
      : undefined;

  // Update in place when valid existingShareId + ownerToken match
  if (
    typeof body.existingShareId === 'string' &&
    typeof body.ownerToken === 'string' &&
    body.ownerToken.trim()
  ) {
    const existingPath = getShareFilePath(body.existingShareId.trim());
    if (existingPath && fs.existsSync(existingPath)) {
      try {
        const existing = JSON.parse(fs.readFileSync(existingPath, 'utf8')) as StoredShareRecord;
        if (existing.ownerToken === body.ownerToken.trim()) {
          const updated: StoredShareRecord = {
            ownerToken: existing.ownerToken,
            snapshot: {
              shareId: existing.snapshot.shareId,
              title,
              modelId,
              modelLabel,
              ...(authorName ? { authorName } : {}),
              createdAt: existing.snapshot.createdAt,
              updatedAt: now,
              messages: sanitizedMessages,
            },
          };
          fs.writeFileSync(existingPath, JSON.stringify(updated), 'utf8');
          res.json({
            shareId: updated.snapshot.shareId,
            ownerToken: updated.ownerToken,
            urlPath: `/share/${updated.snapshot.shareId}`,
            snapshot: updated.snapshot,
          });
          return;
        }
      } catch {
        // Fall through to creating a fresh link if stored file was invalid
      }
    }
  }

  const shareId = crypto.randomBytes(9).toString('base64url');
  const ownerToken = crypto.randomBytes(24).toString('hex');
  const filePath = getShareFilePath(shareId);
  if (!filePath) {
    res.status(500).json({ error: 'Unable to allocate share link.' });
    return;
  }

  const record: StoredShareRecord = {
    ownerToken,
    snapshot: {
      shareId,
      title,
      modelId,
      modelLabel,
      ...(authorName ? { authorName } : {}),
      createdAt: now,
      updatedAt: now,
      messages: sanitizedMessages,
    },
  };
  fs.writeFileSync(filePath, JSON.stringify(record), 'utf8');
  res.status(201).json({
    shareId,
    ownerToken,
    urlPath: `/share/${shareId}`,
    snapshot: record.snapshot,
  });
});

app.get('/api/shares/:shareId', (req, res) => {
  const filePath = getShareFilePath(req.params.shareId);
  if (!filePath || !fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Shared chat not found or link was removed.' });
    return;
  }
  try {
    const record = JSON.parse(fs.readFileSync(filePath, 'utf8')) as StoredShareRecord;
    res.json({ snapshot: record.snapshot });
  } catch {
    res.status(500).json({ error: 'Could not load shared conversation.' });
  }
});

app.delete('/api/shares/:shareId', (req, res) => {
  const filePath = getShareFilePath(req.params.shareId);
  if (!filePath || !fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Shared chat not found.' });
    return;
  }
  const token =
    req.get('x-share-owner-token')?.trim() ||
    (typeof (req.body as { ownerToken?: string } | undefined)?.ownerToken === 'string'
      ? (req.body as { ownerToken: string }).ownerToken.trim()
      : '');
  if (!token) {
    res.status(403).json({ error: 'Owner token required to remove a shared link.' });
    return;
  }
  try {
    const record = JSON.parse(fs.readFileSync(filePath, 'utf8')) as StoredShareRecord;
    if (record.ownerToken !== token) {
      res.status(403).json({ error: 'Invalid owner token for this share link.' });
      return;
    }
    fs.unlinkSync(filePath);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Failed to delete shared chat.' });
  }
});

// Public live site customization (safe subset — never includes API keys or admin secrets)
app.get('/api/site-config', (_req, res) => {
  res.json({ siteConfig: adminStore.siteConfig });
});

// Public app update metadata for Android in-app "Software Update" popup
app.get('/api/app-update', (_req, res) => {
  res.json({ update: normalizeAppUpdateConfig(adminStore.appUpdate) });
});

// Cross-device account sync API (authenticated via verified Firebase ID token)
interface StoredSyncSnapshot {
  key: string;
  updatedAt: number;
  threads: Array<Record<string, unknown>>;
  deletedThreadIds: string[];
  memories: Array<Record<string, unknown>>;
  profile: Record<string, unknown> | null;
}

function getSyncFilePath(accountKey: string): string {
  const hash = crypto.createHash('sha256').update(accountKey).digest('hex').slice(0, 32);
  return path.join(userSyncDir, `${hash}.json`);
}

function readSyncSnapshot(accountKey: string): StoredSyncSnapshot {
  const filePath = getSyncFilePath(accountKey);
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<StoredSyncSnapshot>;
      return {
        key: accountKey,
        updatedAt: Number(parsed.updatedAt || 0),
        threads: Array.isArray(parsed.threads) ? parsed.threads : [],
        deletedThreadIds: Array.isArray(parsed.deletedThreadIds) ? parsed.deletedThreadIds : [],
        memories: Array.isArray(parsed.memories) ? parsed.memories : [],
        profile: parsed.profile && typeof parsed.profile === 'object' ? parsed.profile : null,
      };
    }
  } catch {
    // Return empty snapshot on read error
  }
  return {
    key: accountKey,
    updatedAt: 0,
    threads: [],
    deletedThreadIds: [],
    memories: [],
    profile: null,
  };
}

function writeSyncSnapshot(snapshot: StoredSyncSnapshot): void {
  fs.mkdirSync(userSyncDir, { recursive: true });
  fs.writeFileSync(getSyncFilePath(snapshot.key), JSON.stringify(snapshot), 'utf8');
}

async function resolveSyncAccountKey(req: express.Request): Promise<{ key: string } | null> {
  const authHeader = req.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;
  try {
    const verified = await verifyFirebaseIdToken(token);
    if (verified.email && verified.emailVerified) {
      return { key: `email:${verified.email}` };
    }
    if (verified.uid) {
      return { key: `uid:${verified.uid}` };
    }
    return null;
  } catch {
    return null;
  }
}

app.get('/api/sync/pull', async (req, res) => {
  const acct = await resolveSyncAccountKey(req);
  if (!acct) {
    res.status(401).json({ error: 'Valid Firebase session token required for cloud sync.' });
    return;
  }
  const snap = readSyncSnapshot(acct.key);
  res.json({
    ok: true,
    updatedAt: snap.updatedAt,
    threads: snap.threads,
    deletedThreadIds: snap.deletedThreadIds,
    memories: snap.memories,
    profile: snap.profile,
    storage: process.env.VERCEL ? 'ephemeral' : 'persistent',
  });
});

app.post('/api/sync/push', async (req, res) => {
  const acct = await resolveSyncAccountKey(req);
  if (!acct) {
    res.status(401).json({ error: 'Valid Firebase session token required for cloud sync.' });
    return;
  }
  const body = (req.body ?? {}) as {
    threads?: Array<Record<string, unknown>>;
    deletedThreadIds?: string[];
    memories?: Array<Record<string, unknown>>;
    profile?: Record<string, unknown> | null;
  };
  const current = readSyncSnapshot(acct.key);
  const deletedSet = new Set<string>([
    ...current.deletedThreadIds,
    ...(Array.isArray(body.deletedThreadIds)
      ? body.deletedThreadIds.filter((id): id is string => typeof id === 'string' && id.length <= 100)
      : []),
  ]);

  const threadMap = new Map<string, Record<string, unknown>>();
  for (const t of current.threads) {
    const id = String(t?.id || '');
    if (id && !deletedSet.has(id)) threadMap.set(id, t);
  }
  if (Array.isArray(body.threads)) {
    for (const t of body.threads.slice(0, 120)) {
      const id = String(t?.id || '');
      if (!id || deletedSet.has(id)) continue;
      const existing = threadMap.get(id);
      const nextTs = Number(t?.updatedAt || 0);
      const prevTs = Number(existing?.updatedAt || 0);
      if (!existing || nextTs >= prevTs) {
        threadMap.set(id, t);
      }
    }
  }
  const mergedThreads = Array.from(threadMap.values())
    .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
    .slice(0, 150);

  const memoryMap = new Map<string, Record<string, unknown>>();
  for (const m of current.memories) {
    const id = String(m?.id || '');
    if (id) memoryMap.set(id, m);
  }
  if (Array.isArray(body.memories)) {
    for (const m of body.memories.slice(0, 100)) {
      const id = String(m?.id || '');
      if (id) memoryMap.set(id, m);
    }
  }

  let mergedProfile = current.profile;
  if (body.profile && typeof body.profile === 'object') {
    const nextProfTs = Number(body.profile.updatedAt || 0);
    const prevProfTs = Number(current.profile?.updatedAt || 0);
    if (!current.profile || nextProfTs >= prevProfTs) {
      mergedProfile = body.profile;
    }
  }

  const nextSnap: StoredSyncSnapshot = {
    key: acct.key,
    updatedAt: Date.now(),
    threads: mergedThreads,
    deletedThreadIds: Array.from(deletedSet).slice(-300),
    memories: Array.from(memoryMap.values()).slice(0, 120),
    profile: mergedProfile,
  };
  try {
    writeSyncSnapshot(nextSnap);
  } catch {
    // Non-fatal on read-only hosts
  }
  res.json({
    ok: true,
    updatedAt: nextSnap.updatedAt,
    threads: nextSnap.threads,
    deletedThreadIds: nextSnap.deletedThreadIds,
    memories: nextSnap.memories,
    profile: nextSnap.profile,
  });
});

app.get('/api/admin/status', (req, res) => {
  const token = req.get('x-admin-token');
  const biometrics = adminStore.adminBiometrics ?? [];
  const lock = getAdminLockoutState(getAdminClientKey(req));
  res.json({
    authenticated: isAdminTokenValid(token),
    hasCustomPasscode: Boolean(adminStore.adminAuth?.hash),
    hasBiometricRegistered: biometrics.length > 0,
    registeredCredentialIds: biometrics.map((b) => b.credentialIdB64Url),
    locked: lock.locked,
    lockoutUntil: lock.lockoutUntil,
    remainingSeconds: lock.remainingSeconds,
  });
});

app.post('/api/admin/auth/email', (req, res) => {
  const clientKey = getAdminClientKey(req);
  const lockState = getAdminLockoutState(clientKey);
  if (lockState.locked) {
    res.status(429).json({
      locked: true,
      lockoutUntil: lockState.lockoutUntil,
      remainingSeconds: lockState.remainingSeconds,
      attemptsRemaining: 0,
      error: formatLockWarningMessage(lockState.remainingSeconds),
    });
    return;
  }

  const body = (req.body ?? {}) as { email?: string; password?: string };
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '').trim();
  if (email !== ADMIN_ALLOWED_EMAIL || password !== ADMIN_ALLOWED_PASSWORD) {
    const fail = recordAdminAuthFailure(clientKey);
    if (fail.locked) {
      res.status(429).json({
        locked: true,
        lockoutUntil: fail.lockoutUntil,
        remainingSeconds: fail.remainingSeconds,
        attemptsRemaining: 0,
        error:
          'Security Warning: 5 incorrect password attempts detected. Access locked for 5 minutes.',
      });
      return;
    }
    res.status(401).json({
      attemptsRemaining: fail.attemptsRemaining,
      error: `Invalid email or password. ${fail.attemptsRemaining} attempt${fail.attemptsRemaining === 1 ? '' : 's'
        } left before 5-minute security lock.`,
    });
    return;
  }
  clearAdminAuthFailures(clientKey);
  const stageToken = issueAdminStageToken(ADMIN_ALLOWED_EMAIL, 'email', false);
  res.json({
    ok: true,
    stageToken,
    email: ADMIN_ALLOWED_EMAIL,
    hasBiometricRegistered: (adminStore.adminBiometrics ?? []).length > 0,
  });
});

app.post('/api/admin/auth/google', async (req, res) => {
  const clientKey = getAdminClientKey(req);
  const lockState = getAdminLockoutState(clientKey);
  if (lockState.locked) {
    res.status(429).json({
      locked: true,
      lockoutUntil: lockState.lockoutUntil,
      remainingSeconds: lockState.remainingSeconds,
      attemptsRemaining: 0,
      error: formatLockWarningMessage(lockState.remainingSeconds),
    });
    return;
  }

  const idToken = String((req.body as { idToken?: string } | undefined)?.idToken || '').trim();
  if (!idToken) {
    res.status(400).json({ error: 'Google ID token is required.' });
    return;
  }
  try {
    const verified = await verifyFirebaseIdToken(idToken);
    if (!verified.emailVerified || verified.email !== ADMIN_ALLOWED_EMAIL) {
      const fail = recordAdminAuthFailure(clientKey);
      if (fail.locked) {
        res.status(429).json({
          locked: true,
          lockoutUntil: fail.lockoutUntil,
          remainingSeconds: fail.remainingSeconds,
          attemptsRemaining: 0,
          error:
            'Security Warning: 5 unauthorized attempts detected. Access locked for 5 minutes.',
        });
        return;
      }
      res.status(403).json({
        attemptsRemaining: fail.attemptsRemaining,
        error: `Access denied. This Google account is not authorized. ${fail.attemptsRemaining} attempt${fail.attemptsRemaining === 1 ? '' : 's'
          } left before 5-minute lock.`,
      });
      return;
    }
    clearAdminAuthFailures(clientKey);
    const stageToken = issueAdminStageToken(ADMIN_ALLOWED_EMAIL, 'google', false);
    res.json({
      ok: true,
      stageToken,
      email: ADMIN_ALLOWED_EMAIL,
      hasBiometricRegistered: (adminStore.adminBiometrics ?? []).length > 0,
    });
  } catch (err) {
    res.status(401).json({
      error: err instanceof Error ? err.message : 'Google verification failed.',
    });
  }
});

app.post('/api/admin/auth/biometric-enroll', (req, res) => {
  const body = (req.body ?? {}) as {
    stageToken?: string;
    credentialIdB64Url?: string;
    publicKeySpkiB64?: string;
    deviceLabel?: string;
  };
  const stage = getValidStage(body.stageToken);
  if (!stage) {
    res.status(401).json({ error: 'Admin sign-in session expired. Please sign in again.' });
    return;
  }
  const credId = String(body.credentialIdB64Url || '').trim();
  if (!credId) {
    res.status(400).json({ error: 'Valid biometric credential ID required.' });
    return;
  }
  const existing = adminStore.adminBiometrics ?? [];
  const nextList = [
    {
      credentialIdB64Url: credId,
      ...(typeof body.publicKeySpkiB64 === 'string' && body.publicKeySpkiB64
        ? { publicKeySpkiB64: body.publicKeySpkiB64 }
        : {}),
      ...(typeof body.deviceLabel === 'string' ? { deviceLabel: body.deviceLabel.slice(0, 80) } : {}),
      addedAt: Date.now(),
    },
    ...existing.filter((item) => item.credentialIdB64Url !== credId),
  ].slice(0, 8);

  saveAdminStore({
    ...adminStore,
    adminBiometrics: nextList,
  });
  stage.biometricVerified = true;
  res.json({ ok: true, stageToken: body.stageToken, hasBiometricRegistered: true });
});

app.post('/api/admin/auth/biometric-verify', (req, res) => {
  const clientKey = getAdminClientKey(req);
  const lockState = getAdminLockoutState(clientKey);
  if (lockState.locked) {
    res.status(429).json({
      locked: true,
      lockoutUntil: lockState.lockoutUntil,
      remainingSeconds: lockState.remainingSeconds,
      attemptsRemaining: 0,
      error: formatLockWarningMessage(lockState.remainingSeconds),
    });
    return;
  }
  const body = (req.body ?? {}) as { stageToken?: string; credentialIdB64Url?: string };
  const credId = String(body.credentialIdB64Url || '').trim();
  const registered = adminStore.adminBiometrics ?? [];
  const isKnown = Boolean(credId && registered.some((b) => b.credentialIdB64Url === credId));
  if (!isKnown) {
    const fail = recordAdminAuthFailure(clientKey);
    res.status(fail.locked ? 429 : 401).json({
      ...(fail.locked
        ? {
          locked: true,
          lockoutUntil: fail.lockoutUntil,
          remainingSeconds: fail.remainingSeconds,
        }
        : {}),
      attemptsRemaining: fail.attemptsRemaining,
      error: fail.locked
        ? formatLockWarningMessage(fail.remainingSeconds)
        : 'Unrecognized biometric credential. Sign in with your authorized Admin account first.',
    });
    return;
  }
  clearAdminAuthFailures(clientKey);
  if (body.stageToken) {
    const stage = getValidStage(body.stageToken);
    if (!stage) {
      res.status(401).json({ error: 'Admin sign-in session expired.' });
      return;
    }
    stage.biometricVerified = true;
    res.json({ ok: true, stageToken: body.stageToken, email: ADMIN_ALLOWED_EMAIL });
    return;
  }
  const newStageToken = issueAdminStageToken(ADMIN_ALLOWED_EMAIL, 'biometric', true);
  res.json({ ok: true, stageToken: newStageToken, email: ADMIN_ALLOWED_EMAIL });
});

app.post('/api/admin/auth/verify-pin', (req, res) => {
  const clientKey = getAdminClientKey(req);
  const lockState = getAdminLockoutState(clientKey);
  if (lockState.locked) {
    res.status(429).json({
      locked: true,
      lockoutUntil: lockState.lockoutUntil,
      remainingSeconds: lockState.remainingSeconds,
      attemptsRemaining: 0,
      error: formatLockWarningMessage(lockState.remainingSeconds),
    });
    return;
  }

  const body = (req.body ?? {}) as { stageToken?: string; securePassword?: string };
  const stageToken = String(body.stageToken || '').trim();
  const stage = getValidStage(stageToken);
  if (!stage) {
    res.status(401).json({ error: 'Admin sign-in session expired. Sign in again.' });
    return;
  }
  if (!verifyAdminPasscode(String(body.securePassword || ''))) {
    const fail = recordAdminAuthFailure(clientKey);
    if (fail.locked) {
      adminAuthStages.delete(stageToken);
      res.status(429).json({
        locked: true,
        lockoutUntil: fail.lockoutUntil,
        remainingSeconds: fail.remainingSeconds,
        attemptsRemaining: 0,
        error:
          'Security Warning: 5 incorrect password attempts detected. Access locked for 5 minutes.',
      });
      return;
    }
    res.status(401).json({
      attemptsRemaining: fail.attemptsRemaining,
      error: `Incorrect Secure Password. ${fail.attemptsRemaining} attempt${fail.attemptsRemaining === 1 ? '' : 's'
        } left before 5-minute security lock.`,
    });
    return;
  }
  clearAdminAuthFailures(clientKey);
  adminAuthStages.delete(stageToken);
  const token = issueAdminToken();
  res.json({
    ok: true,
    token,
    email: stage.email,
    hasCustomPasscode: Boolean(adminStore.adminAuth?.hash),
  });
});

app.post('/api/admin/login', (req, res) => {
  const clientKey = getAdminClientKey(req);
  const lockState = getAdminLockoutState(clientKey);
  if (lockState.locked) {
    res.status(429).json({
      locked: true,
      lockoutUntil: lockState.lockoutUntil,
      remainingSeconds: lockState.remainingSeconds,
      attemptsRemaining: 0,
      error: formatLockWarningMessage(lockState.remainingSeconds),
    });
    return;
  }
  const passcode = String((req.body as { passcode?: string } | undefined)?.passcode ?? '');
  if (!verifyAdminPasscode(passcode)) {
    const fail = recordAdminAuthFailure(clientKey);
    res.status(fail.locked ? 429 : 401).json({
      ...(fail.locked
        ? {
          locked: true,
          lockoutUntil: fail.lockoutUntil,
          remainingSeconds: fail.remainingSeconds,
        }
        : {}),
      attemptsRemaining: fail.attemptsRemaining,
      error: fail.locked
        ? 'Security Warning: 5 incorrect attempts detected. Access locked for 5 minutes.'
        : `Incorrect admin passcode. ${fail.attemptsRemaining} attempt${fail.attemptsRemaining === 1 ? '' : 's'
        } left before 5-minute lock.`,
    });
    return;
  }
  clearAdminAuthFailures(clientKey);
  const token = issueAdminToken();
  res.json({
    ok: true,
    token,
    hasCustomPasscode: Boolean(adminStore.adminAuth?.hash),
  });
});

app.post('/api/admin/logout', (req, res) => {
  const token = req.get('x-admin-token')?.trim();
  if (token) adminSessions.delete(token);
  res.json({ ok: true });
});

function buildAdminOverviewPayload() {
  const activeCfg = getServerDefaultConfig();
  const envCfg = getEnvDefaultConfig();
  const ov = adminStore.defaultKeyOverride;

  let source: 'admin' | 'env' | 'disabled' = 'disabled';
  if (ov && !ov.enabled) {
    source = 'disabled';
  } else if (activeCfg?.source === 'admin') {
    source = 'admin';
  } else if (activeCfg?.source === 'env') {
    source = 'env';
  }

  return {
    siteConfig: adminStore.siteConfig,
    defaultKeyStatus: {
      source,
      enabled: Boolean(activeCfg),
      provider: activeCfg?.provider ?? (ov?.provider ?? envCfg?.provider ?? null),
      maskedKey: activeCfg?.apiKey ? maskKeyForAdmin(activeCfg.apiKey) : '',
      defaultModel: activeCfg?.defaultModel ?? (ov?.defaultModel ?? envCfg?.defaultModel ?? ''),
      envAvailable: Boolean(envCfg),
      envProvider: envCfg?.provider ?? null,
    },
    shares: listAllSharesForAdmin(),
    users: listUsersForAdmin(),
    appUpdate: normalizeAppUpdateConfig(adminStore.appUpdate),
    hasCustomPasscode: Boolean(adminStore.adminAuth?.hash),
    serverUptimeSec: Math.round(process.uptime()),
  };
}

app.get('/api/admin/overview', (req, res) => {
  if (!isAdminTokenValid(req.get('x-admin-token'))) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  res.json(buildAdminOverviewPayload());
});

app.put('/api/admin/config', (req, res) => {
  if (!isAdminTokenValid(req.get('x-admin-token'))) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  const incoming = ((req.body as { siteConfig?: Partial<ServerSiteConfig> } | undefined)?.siteConfig ??
    req.body) as Partial<ServerSiteConfig>;
  const nextSiteConfig = normalizeSiteConfig({
    ...adminStore.siteConfig,
    ...incoming,
  });
  saveAdminStore({
    ...adminStore,
    siteConfig: nextSiteConfig,
  });
  res.json({ ok: true, siteConfig: nextSiteConfig });
});

app.put('/api/admin/app-update', (req, res) => {
  if (!isAdminTokenValid(req.get('x-admin-token'))) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  const incoming = ((req.body as { appUpdate?: Partial<ServerAppUpdateConfig> } | undefined)?.appUpdate ??
    req.body) as Partial<ServerAppUpdateConfig>;
  const nextUpdate = normalizeAppUpdateConfig({
    ...normalizeAppUpdateConfig(adminStore.appUpdate),
    ...incoming,
    publishedAt: Date.now(),
  });
  saveAdminStore({
    ...adminStore,
    appUpdate: nextUpdate,
  });
  res.json({ ok: true, appUpdate: nextUpdate });
});

app.post('/api/admin/reset-config', (req, res) => {
  if (!isAdminTokenValid(req.get('x-admin-token'))) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  const resetCfg = { ...DEFAULT_SERVER_SITE_CONFIG };
  saveAdminStore({
    ...adminStore,
    siteConfig: resetCfg,
  });
  res.json({ ok: true, siteConfig: resetCfg });
});

app.post('/api/admin/password', (req, res) => {
  if (!isAdminTokenValid(req.get('x-admin-token'))) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  const body = (req.body ?? {}) as { currentPasscode?: string; newPasscode?: string };
  if (!verifyAdminPasscode(String(body.currentPasscode ?? ''))) {
    res.status(403).json({ error: 'Current admin passcode is incorrect.' });
    return;
  }
  const nextPass = String(body.newPasscode ?? '').trim();
  if (nextPass.length < 4) {
    res.status(400).json({ error: 'New passcode must be at least 4 characters.' });
    return;
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPasscode(nextPass, salt);
  saveAdminStore({
    ...adminStore,
    adminAuth: { salt, hash, updatedAt: Date.now() },
  });
  res.json({ ok: true, hasCustomPasscode: true });
});

app.post('/api/admin/default-key', async (req, res) => {
  if (!isAdminTokenValid(req.get('x-admin-token'))) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  const body = (req.body ?? {}) as {
    action?: 'verify-save' | 'update-model' | 'disable' | 'reset-env';
    provider?: ProviderId;
    apiKey?: string;
    defaultModel?: string;
  };
  const action = body.action || 'verify-save';

  if (action === 'disable') {
    saveAdminStore({
      ...adminStore,
      defaultKeyOverride: {
        enabled: false,
        provider: adminStore.defaultKeyOverride?.provider ?? 'groq',
        apiKey: '',
        defaultModel: '',
        updatedAt: Date.now(),
      },
    });
    cachedDefaultModels = null;
    res.json({ ok: true, overview: buildAdminOverviewPayload(), models: [] });
    return;
  }

  if (action === 'reset-env') {
    saveAdminStore({
      ...adminStore,
      defaultKeyOverride: null,
    });
    cachedDefaultModels = null;
    res.json({ ok: true, overview: buildAdminOverviewPayload() });
    return;
  }

  if (action === 'update-model') {
    const active = getServerDefaultConfig();
    if (!active) {
      res.status(400).json({ error: 'No active default key to assign a model to.' });
      return;
    }
    const nextModel = String(body.defaultModel || '').trim().replace(/^[a-z]+:/, '');
    if (!nextModel) {
      res.status(400).json({ error: 'Select a valid model ID.' });
      return;
    }
    saveAdminStore({
      ...adminStore,
      defaultKeyOverride: {
        enabled: true,
        provider: active.provider,
        apiKey: active.apiKey,
        defaultModel: nextModel,
        updatedAt: Date.now(),
      },
    });
    cachedDefaultModels = null;
    res.json({ ok: true, overview: buildAdminOverviewPayload() });
    return;
  }

  const provider = parseProvider(body.provider);
  const cleanKey = String(body.apiKey || '').trim();
  if (!provider) {
    res.status(400).json({ error: 'Select a supported provider.' });
    return;
  }
  if (!cleanKey) {
    res.status(400).json({ error: `Paste a ${providerLabel(provider)} API key.` });
    return;
  }

  try {
    const liveModels = await fetchModelsForProvider(provider, cleanKey);
    if (liveModels.length === 0) {
      res.status(400).json({ error: 'No models returned for this API key.' });
      return;
    }
    const requestedModel = String(body.defaultModel || '').trim().replace(/^[a-z]+:/, '');
    const picked =
      liveModels.find((m) => m.rawId === requestedModel)?.rawId ||
      liveModels[0].rawId;

    saveAdminStore({
      ...adminStore,
      defaultKeyOverride: {
        enabled: true,
        provider,
        apiKey: cleanKey,
        defaultModel: picked,
        updatedAt: Date.now(),
      },
    });
    cachedDefaultModels = null;
    res.json({
      ok: true,
      models: liveModels,
      overview: buildAdminOverviewPayload(),
    });
  } catch (err) {
    const msg =
      err && typeof err === 'object' && 'message' in err
        ? String((err as { message?: unknown }).message)
        : 'Key verification failed.';
    res.status(400).json({ error: sanitizeSecret(msg, cleanKey) });
  }
});

app.delete('/api/admin/shares/:shareId', (req, res) => {
  if (!isAdminTokenValid(req.get('x-admin-token'))) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  const filePath = getShareFilePath(req.params.shareId);
  if (!filePath || !fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Shared chat not found.' });
    return;
  }
  fs.unlinkSync(filePath);
  res.json({ ok: true });
});

app.delete('/api/admin/users/:uid', (req, res) => {
  if (!isAdminTokenValid(req.get('x-admin-token'))) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  const uid = (req.params.uid || '').trim();
  if (!uid || !usersRegistry[uid]) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  delete usersRegistry[uid];
  saveUsersRegistry();
  res.json({ ok: true });
});

registerCodeWorkspaceRoutes(app, {
  dataDir,
  appRootDir: rootDir,
  bridge: {
    getProviderAuth(req, bodyProvider, bodyModel) {
      const clientApiKey = req.get('x-ember-api-key')?.trim() || '';
      const headerProvider = parseProvider(req.get('x-ember-provider') || bodyProvider);
      const serverDefault = getServerDefaultConfig();
      const parsed = splitNamespacedModel(
        (bodyModel || '').trim(),
        headerProvider || serverDefault?.provider || null,
      );
      const provider = parsed.provider;
      const rawModelCandidate = parsed.rawModel || serverDefault?.defaultModel || '';
      const rawModel =
        provider === 'groq' && /allam|orpheus|whisper|playai|guard/i.test(rawModelCandidate)
          ? serverDefault?.defaultModel || 'openai/gpt-oss-120b'
          : rawModelCandidate;
      const apiKey =
        clientApiKey ||
        (serverDefault && provider === serverDefault.provider ? serverDefault.apiKey : '');
      return { provider, rawModel, apiKey };
    },
    getGroqFallbackOrder,
    markGroqCooldown: markGroqModelCooldown,
    classifyHttpError,
    sanitizeSecret,
  },
});

if (process.env.NODE_ENV === 'production' && fs.existsSync(path.join(distDir, 'index.html'))) {
  app.use(express.static(distDir, { index: false }));
  app.get('/{*path}', (_req, res) => {
    const nonce = crypto.randomBytes(16).toString('base64');
    res.setHeader('Content-Security-Policy', buildStrictCsp(nonce));
    const html = fs
      .readFileSync(path.join(distDir, 'index.html'), 'utf8')
      .replace(/__EMBER_CSP_NONCE__/g, nonce);
    res.type('html').send(html);
  });
}

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`Loga ML Ai stateless BYOK proxy running at http://localhost:${PORT}`);
  });
}

export default app;
