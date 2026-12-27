export type ScreenView = 'home' | 'voice' | 'chat' | 'code';

export type FeedbackRating = 'like' | 'dislike' | null;

export type ProviderId = 'gemini' | 'openai' | 'anthropic' | 'groq' | 'openrouter';

export type ThemeMode = 'ember' | 'dark' | 'light';
export type FontSizeOption = 'small' | 'medium' | 'large';
export type ResponseStyle = 'balanced' | 'concise' | 'detailed' | 'technical' | 'creative';
export type PreferredLanguage = 'en' | 'ta' | 'es' | 'fr' | 'hi' | 'ja';
export type VoiceInputLanguage =
  | 'auto'
  | 'en-US'
  | 'ta-IN'
  | 'en-GB'
  | 'es-ES'
  | 'fr-FR'
  | 'hi-IN'
  | 'ja-JP'
  | 'te-IN'
  | 'ml-IN'
  | 'kn-IN'
  | 'ar-SA';

export type VoiceGender = 'all' | 'female' | 'male';
export type VoiceEmotionMode = 'auto' | 'neutral' | 'happy' | 'sad' | 'excited' | 'calm';

export interface VoicePersona {
  id: string;
  name: string;
  gender: 'female' | 'male';
  accent: string;
  tone: string;
  pitchOffset: number;
  rateOffset: number;
  preferredLangs: string[];
  voiceHints: string[];
  sampleEn: string;
  sampleTa: string;
}

export const VOICE_PERSONAS: VoicePersona[] = [
  // Female human-like voices (6)
  {
    id: 'aria-warm',
    name: 'Aria',
    gender: 'female',
    accent: 'US Natural',
    tone: 'Warm & Friendly',
    pitchOffset: 1.06,
    rateOffset: 0.98,
    preferredLangs: ['en-US', 'en'],
    voiceHints: ['aria', 'jenny', 'samantha', 'ava', 'zira', 'google us english'],
    sampleEn: 'Hey there! I am Aria, here to chat naturally like a real friend.',
    sampleTa: 'வணக்கம்! நான் ஆரியா. உங்களுடன் இயல்பாகப் பேசத் தயாராக இருக்கிறேன்.',
  },
  {
    id: 'kavya-tamil',
    name: 'Kavya',
    gender: 'female',
    accent: 'Tamil & Indian English',
    tone: 'Sweet & Expressive',
    pitchOffset: 1.08,
    rateOffset: 0.95,
    preferredLangs: ['ta-IN', 'ta', 'en-IN', 'en'],
    voiceHints: ['pallavi', 'valluvar', 'kavya', 'neerja', 'heera', 'veena', 'lekha', 'tamil'],
    sampleEn: 'Hi! I am Kavya. Speak in Tamil or English, and I will reply in your exact language!',
    sampleTa: 'வணக்கம்! நான் காவ்யா. நீங்கள் தமிழில் பேசினால், நானும் தமிழிலேயே இயல்பாகப் பேசுவேன்!',
  },
  {
    id: 'maya-cheerful',
    name: 'Maya',
    gender: 'female',
    accent: 'Global English',
    tone: 'Bright & Laughing',
    pitchOffset: 1.14,
    rateOffset: 1.06,
    preferredLangs: ['en-US', 'en-GB', 'en'],
    voiceHints: ['ava', 'emma', 'sonia', 'sara', 'maya', 'google uk english female'],
    sampleEn: 'Haha! Oh, I am so excited to talk with you today! Let us have fun!',
    sampleTa: 'ஹாஹா! இன்று உங்களுடன் பேசுவது எனக்கு மிகவும் சந்தோஷமாக இருக்கிறது!',
  },
  {
    id: 'clara-calm',
    name: 'Clara',
    gender: 'female',
    accent: 'British Soft',
    tone: 'Calm & Soothing',
    pitchOffset: 0.98,
    rateOffset: 0.9,
    preferredLangs: ['en-GB', 'en'],
    voiceHints: ['libby', 'sonia', 'serena', 'martha', 'hazel', 'susan', 'uk english female'],
    sampleEn: 'Take a deep breath. I am Clara, and I am right here with you.',
    sampleTa: 'நிதானமாக இருங்கள். நான் கிளாரா, எப்போதும் உங்களுக்கு உதவ இருக்கிறேன்.',
  },
  {
    id: 'priya-indian',
    name: 'Priya',
    gender: 'female',
    accent: 'Indian English',
    tone: 'Gentle & Caring',
    pitchOffset: 1.05,
    rateOffset: 0.96,
    preferredLangs: ['en-IN', 'hi-IN', 'ta-IN', 'en'],
    voiceHints: ['neerja', 'swara', 'aditi', 'raveena', 'priya', 'heera', 'india'],
    sampleEn: 'Hello my friend, I am Priya. Tell me how your day is going!',
    sampleTa: 'வணக்கம் நண்பரே! நான் பிரியா. உங்கள் நாள் எப்படிச் செல்கிறது என்று சொல்லுங்கள்!',
  },
  {
    id: 'elena-story',
    name: 'Elena',
    gender: 'female',
    accent: 'Studio Clear',
    tone: 'Storyteller',
    pitchOffset: 1.02,
    rateOffset: 0.93,
    preferredLangs: ['en-US', 'es-ES', 'fr-FR', 'en'],
    voiceHints: ['cora', 'michelle', 'ana', 'karen', 'tessa', 'moira', 'elena'],
    sampleEn: 'Let me walk you through this story gently, with warmth and clarity.',
    sampleTa: 'இந்த விஷயத்தை மிகத் தெளிவாகவும் அழகாகவும் உங்களுக்குச் சொல்கிறேன்.',
  },
  // Male human-like voices (6)
  {
    id: 'marcus-warm',
    name: 'Marcus',
    gender: 'male',
    accent: 'US Natural',
    tone: 'Deep & Warm',
    pitchOffset: 0.88,
    rateOffset: 0.97,
    preferredLangs: ['en-US', 'en'],
    voiceHints: ['guy', 'andrew', 'davis', 'mark', 'christopher', 'david', 'alex', 'daniel'],
    sampleEn: 'Hey, I am Marcus. Ready to think through ideas with you naturally.',
    sampleTa: 'வணக்கம்! நான் மார்க்கஸ். உங்களுடன் இயல்பாக உரையாடத் தயாராக இருக்கிறேன்.',
  },
  {
    id: 'arjun-tamil',
    name: 'Arjun',
    gender: 'male',
    accent: 'Tamil & Indian English',
    tone: 'Friendly & Confident',
    pitchOffset: 0.9,
    rateOffset: 0.96,
    preferredLangs: ['ta-IN', 'ta', 'en-IN', 'en'],
    voiceHints: ['valluvar', 'prabhat', 'ravi', 'arjun', 'madhur', 'tamil', 'india'],
    sampleEn: 'Hey! I am Arjun. Speak in Tamil or English, and I will match your language!',
    sampleTa: 'வணக்கம்! நான் அர்ஜுன். நீங்கள் எந்த மொழியில் பேசினாலும் நானும் அதே மொழியில் பேசுவேன்!',
  },
  {
    id: 'leo-playful',
    name: 'Leo',
    gender: 'male',
    accent: 'Global Energetic',
    tone: 'Upbeat & Laughing',
    pitchOffset: 0.96,
    rateOffset: 1.07,
    preferredLangs: ['en-US', 'en-GB', 'en'],
    voiceHints: ['brandon', 'tony', 'eric', 'jacob', 'ryan', 'leo', 'google uk english male'],
    sampleEn: 'Haha, awesome! I am Leo, and that sounds like a brilliant idea!',
    sampleTa: 'ஹாஹா! சூப்பர் ஐடியா! நான் லியோ, உங்களுடன் பேசுவதில் செம சந்தோஷம்!',
  },
  {
    id: 'oliver-calm',
    name: 'Oliver',
    gender: 'male',
    accent: 'British Refined',
    tone: 'Gentle & Empathetic',
    pitchOffset: 0.85,
    rateOffset: 0.91,
    preferredLangs: ['en-GB', 'en'],
    voiceHints: ['ryan', 'thomas', 'oliver', 'george', 'arthur', 'daniel', 'uk english male'],
    sampleEn: 'I hear you. Take your time, and we will figure this out together.',
    sampleTa: 'கவலைப்படாதீர்கள். நான் ஆலிவர், நாம் இதைச் சேர்ந்து தீர்க்கலாம்.',
  },
  {
    id: 'vikram-pro',
    name: 'Vikram',
    gender: 'male',
    accent: 'Indian English',
    tone: 'Clear & Studio',
    pitchOffset: 0.89,
    rateOffset: 0.99,
    preferredLangs: ['en-IN', 'hi-IN', 'ta-IN', 'en'],
    voiceHints: ['prabhat', 'ravi', 'vikram', 'madhur', 'hemant', 'india'],
    sampleEn: 'Welcome back! I am Vikram, crisp and clear for coding and daily work.',
    sampleTa: 'வருக! நான் விக்ரம். உங்கள் அனைத்து கேள்விகளுக்கும் தெளிவாகப் பதிலளிப்பேன்.',
  },
  {
    id: 'noah-narrator',
    name: 'Noah',
    gender: 'male',
    accent: 'Studio Bass',
    tone: 'Calm Narrator',
    pitchOffset: 0.8,
    rateOffset: 0.92,
    preferredLangs: ['en-US', 'en'],
    voiceHints: ['christopher', 'roger', 'steffan', 'brian', 'noah', 'aaron', 'fred'],
    sampleEn: 'Good to see you. I am Noah, speaking with a steady, natural cadence.',
    sampleTa: 'சந்தித்ததில் மகிழ்ச்சி. நான் நோவா, அமைதியாகவும் தெளிவாகவும் பேசுவேன்.',
  },
];

export const VOICE_EMOTION_OPTIONS: Array<{
  id: VoiceEmotionMode;
  label: string;
  emoji: string;
  hint: string;
}> = [
  { id: 'auto', label: 'Auto-Detect', emoji: '✨', hint: 'Matches reply mood automatically' },
  { id: 'happy', label: 'Happy / Laugh', emoji: '😄', hint: 'Warm chuckle & cheerful tone' },
  { id: 'sad', label: 'Sad / Gentle', emoji: '🥺', hint: 'Softer, slower empathetic voice' },
  { id: 'excited', label: 'Excited', emoji: '🤩', hint: 'Energetic & bright cadence' },
  { id: 'calm', label: 'Calm', emoji: '😌', hint: 'Relaxed, soothing human pace' },
  { id: 'neutral', label: 'Natural', emoji: '🎙️', hint: 'Balanced conversational tone' },
];

export type PluginId =
  | 'weather'
  | 'web-search'
  | 'web-reader'
  | 'currency'
  | 'calculator'
  | 'wikipedia'
  | 'units'
  | 'dictionary'
  | 'world-time'
  | 'crypto'
  | 'translator'
  | 'news';

export type PluginCategory = 'popular' | 'new';

export interface PluginMeta {
  id: PluginId;
  name: string;
  description: string;
  example: string;
  badge: string;
  category: PluginCategory;
  iconBg: string;
  iconColor: string;
}

export interface ConnectorPreviewMeta {
  id: string;
  name: string;
  description: string;
  iconBg: string;
  iconColor: string;
  shortGlyph: string;
  category: PluginCategory;
}

export const AVAILABLE_PLUGINS: PluginMeta[] = [
  {
    id: 'weather',
    name: 'Live Weather',
    description: 'Auto-detects your city (GPS / IP) and reports live temperature & forecast',
    example: "What's today weather?",
    badge: 'Real-Time',
    category: 'popular',
    iconBg: 'linear-gradient(135deg, #0EA5E9, #2563EB)',
    iconColor: '#FFFFFF',
  },
  {
    id: 'web-reader',
    name: 'Web Reader',
    description: 'Reads any public webpage link and summarizes it cleanly',
    example: 'https://example.com summarize this',
    badge: 'Live Web',
    category: 'popular',
    iconBg: 'linear-gradient(135deg, #10B981, #047857)',
    iconColor: '#FFFFFF',
  },
  {
    id: 'currency',
    name: 'Currency Converter',
    description: 'Live USD, INR, EUR, GBP, AED, SGD, JPY exchange rates',
    example: '100 USD to INR',
    badge: 'Live Rates',
    category: 'popular',
    iconBg: 'linear-gradient(135deg, #F59E0B, #D97706)',
    iconColor: '#FFFFFF',
  },
  {
    id: 'calculator',
    name: 'Exact Calculator',
    description: 'Computes exact arithmetic & percentages with zero guesswork',
    example: '15% of 4500',
    badge: 'Verified',
    category: 'popular',
    iconBg: 'linear-gradient(135deg, #6366F1, #4338CA)',
    iconColor: '#FFFFFF',
  },
  {
    id: 'wikipedia',
    name: 'Wikipedia',
    description: 'Grounded summaries for factual people, science & history queries',
    example: 'Who is Albert Einstein?',
    badge: 'Grounded',
    category: 'popular',
    iconBg: 'linear-gradient(135deg, #334155, #0F172A)',
    iconColor: '#FFFFFF',
  },
  {
    id: 'web-search',
    name: 'Web Search',
    description: 'Instant web lookup for current events and live facts',
    example: 'Latest tech news today',
    badge: 'Search',
    category: 'popular',
    iconBg: 'linear-gradient(135deg, #3B82F6, #1D4ED8)',
    iconColor: '#FFFFFF',
  },
  {
    id: 'units',
    name: 'Unit Converter',
    description: 'Converts km/miles, kg/lbs, °C/°F, cm/inches, GB/MB instantly',
    example: '10 km to miles',
    badge: 'Exact',
    category: 'new',
    iconBg: 'linear-gradient(135deg, #14B8A6, #0F766E)',
    iconColor: '#FFFFFF',
  },
  {
    id: 'dictionary',
    name: 'Dictionary',
    description: 'Definitions, phonetics, and example usage for English words',
    example: 'Define serendipity',
    badge: 'Live API',
    category: 'new',
    iconBg: 'linear-gradient(135deg, #EC4899, #BE185D)',
    iconColor: '#FFFFFF',
  },
  {
    id: 'world-time',
    name: 'World Clock',
    description: 'Exact real-time clock, date, and day across global cities',
    example: 'Time in Tokyo',
    badge: 'Instant',
    category: 'new',
    iconBg: 'linear-gradient(135deg, #8B5CF6, #6D28D9)',
    iconColor: '#FFFFFF',
  },
  {
    id: 'crypto',
    name: 'Crypto Prices',
    description: 'Live Bitcoin, Ethereum, Solana prices in USD & INR',
    example: 'Bitcoin price in INR',
    badge: 'Live',
    category: 'new',
    iconBg: 'linear-gradient(135deg, #F97316, #C2410C)',
    iconColor: '#FFFFFF',
  },
  {
    id: 'translator',
    name: 'Tamil & Multilingual',
    description: 'Natural Tamil ↔ English translation and Tanglish polishing',
    example: 'Translate good morning to Tamil',
    badge: 'Smart',
    category: 'new',
    iconBg: 'linear-gradient(135deg, #06B6D4, #0E7490)',
    iconColor: '#FFFFFF',
  },
  {
    id: 'news',
    name: 'Top Tech News',
    description: 'Live top trending tech stories from Hacker News',
    example: 'Top tech news',
    badge: 'Live Feed',
    category: 'new',
    iconBg: 'linear-gradient(135deg, #EF4444, #B91C1C)',
    iconColor: '#FFFFFF',
  },
];

export const UPCOMING_CONNECTORS: ConnectorPreviewMeta[] = [
  {
    id: 'google-drive',
    name: 'Google Drive',
    description: 'Drive, Docs, Sheets or Slides',
    iconBg: 'linear-gradient(135deg, #34A853 0%, #4285F4 55%, #FBBC05 100%)',
    iconColor: '#FFFFFF',
    shortGlyph: 'GD',
    category: 'popular',
  },
  {
    id: 'google-calendar',
    name: 'Google Calendar',
    description: 'Manage Google Calendar events',
    iconBg: 'linear-gradient(135deg, #4285F4, #1D4ED8)',
    iconColor: '#FFFFFF',
    shortGlyph: '31',
    category: 'popular',
  },
  {
    id: 'gmail',
    name: 'Gmail',
    description: 'Read and manage Gmail',
    iconBg: 'linear-gradient(135deg, #EA4335, #C5221F)',
    iconColor: '#FFFFFF',
    shortGlyph: 'M',
    category: 'popular',
  },
  {
    id: 'outlook',
    name: 'Outlook Email',
    description: 'Triage Outlook inboxes',
    iconBg: 'linear-gradient(135deg, #0078D4, #004E8C)',
    iconColor: '#FFFFFF',
    shortGlyph: 'O',
    category: 'popular',
  },
];

export const DEFAULT_ENABLED_PLUGINS: Record<PluginId, boolean> = {
  weather: true,
  'web-search': true,
  'web-reader': true,
  currency: true,
  calculator: true,
  wikipedia: true,
  units: true,
  dictionary: true,
  'world-time': true,
  crypto: true,
  translator: true,
  news: true,
};

export type SettingsSectionId =
  | 'account'
  | 'appearance'
  | 'personalization'
  | 'api-keys'
  | 'plugins'
  | 'voice'
  | 'notifications'
  | 'privacy'
  | 'security'
  | 'usage'
  | 'about'
  | 'help';

export const LANGUAGE_OPTIONS: Array<{ id: PreferredLanguage; label: string; nativeLabel: string }> = [
  { id: 'en', label: 'English', nativeLabel: 'English' },
  { id: 'ta', label: 'Tamil', nativeLabel: 'தமிழ் (Tamil)' },
  { id: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी (Hindi)' },
  { id: 'es', label: 'Spanish', nativeLabel: 'Español' },
  { id: 'fr', label: 'French', nativeLabel: 'Français' },
  { id: 'ja', label: 'Japanese', nativeLabel: '日本語' },
];

export const VOICE_INPUT_LANGUAGES: Array<{ id: VoiceInputLanguage; label: string }> = [
  { id: 'auto', label: 'Auto-Detect (Voice Detector — Tamil, English & All)' },
  { id: 'ta-IN', label: 'Tamil (India) — தமிழ்' },
  { id: 'en-US', label: 'English (US)' },
  { id: 'en-GB', label: 'English (UK)' },
  { id: 'hi-IN', label: 'Hindi (India) — हिन्दी' },
  { id: 'te-IN', label: 'Telugu — తెలుగు' },
  { id: 'ml-IN', label: 'Malayalam — മലയാളം' },
  { id: 'kn-IN', label: 'Kannada — ಕನ್ನಡ' },
  { id: 'es-ES', label: 'Spanish (Spain)' },
  { id: 'fr-FR', label: 'French (France)' },
  { id: 'ja-JP', label: 'Japanese (Japan)' },
  { id: 'ar-SA', label: 'Arabic — العربية' },
];

export const RESPONSE_STYLES: Array<{ id: ResponseStyle; label: string; hint: string }> = [
  { id: 'balanced', label: 'Balanced', hint: 'Clear structure and warm reasoning' },
  { id: 'concise', label: 'Concise', hint: 'Short, high-signal replies first' },
  { id: 'detailed', label: 'Detailed', hint: 'Thorough walkthroughs and examples' },
  { id: 'technical', label: 'Technical', hint: 'Code-first, tradeoffs & edge cases' },
  { id: 'creative', label: 'Creative', hint: 'Expressive framing and fresh ideas' },
];

export interface ProviderMeta {
  id: ProviderId;
  name: string;
  placeholder: string;
  keyUrl: string;
  setupStep: string;
  tierNote: string;
}

export const PROVIDERS: ProviderMeta[] = [
  {
    id: 'gemini',
    name: 'Gemini',
    placeholder: 'AIza...',
    keyUrl: 'https://aistudio.google.com/apikey',
    setupStep:
      'Open Google AI Studio and click "Create API key in new project" (avoid existing Firebase projects, which often disable free tier).',
    tierNote: 'Multimodal (Text, Images, PDFs, Voice)',
  },
  {
    id: 'groq',
    name: 'Groq (Free)',
    placeholder: 'gsk_...',
    keyUrl: 'https://console.groq.com/keys',
    setupStep:
      '100% Free & ultra-fast (no credit card needed): sign in at GroqCloud → API Keys → Create API Key.',
    tierNote: 'Free Tier · Llama 3.3 / Qwen / Llama 4 Vision',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    placeholder: 'sk-or-v1-...',
    keyUrl: 'https://openrouter.ai/keys',
    setupStep: 'Open OpenRouter → Keys → Create Key for free (:free) and paid multi-provider models.',
    tierNote: 'Multi-provider gateway (includes :free models)',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    placeholder: 'sk-...',
    keyUrl: 'https://platform.openai.com/api-keys',
    setupStep: 'Sign in to OpenAI Platform, go to API keys, and generate a new secret key.',
    tierNote: 'GPT & reasoning models (Images, PDFs, Audio models)',
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    placeholder: 'sk-ant-...',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    setupStep: 'Open Anthropic Console → Settings → API Keys → Create Key.',
    tierNote: 'Claude models (Images & PDFs; no native voice)',
  },
];

export const PROVIDER_MAP: Record<ProviderId, ProviderMeta> = PROVIDERS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<ProviderId, ProviderMeta>,
);

export type ChatErrorCode =
  | 'MISSING_KEY'
  | 'INVALID_KEY'
  | 'QUOTA_EXHAUSTED'
  | 'BILLING_REQUIRED'
  | 'RATE_LIMIT'
  | 'MODEL_NOT_FOUND'
  | 'UNSUPPORTED_FEATURE'
  | 'NO_INTERNET'
  | 'UPSTREAM_ERROR';

export interface ChatErrorInfo {
  code: ChatErrorCode;
  message: string;
}

export interface AttachmentItem {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  sizeLabel: string;
  kind: 'image' | 'pdf' | 'text';
  dataBase64?: string;
  dataUrl?: string;
  previewText?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  attachments?: AttachmentItem[];
  feedback?: FeedbackRating;
  error?: ChatErrorInfo;
  createdAt: number;
}

export interface ConversationThread {
  id: string;
  title: string;
  modelId: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
  shareId?: string;
  shareOwnerToken?: string;
  sharedAt?: number;
  sharedMessageCount?: number;
}

export interface SharedChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  attachments?: AttachmentItem[];
}

export interface SharedChatSnapshot {
  shareId: string;
  title: string;
  modelId: string;
  modelLabel: string;
  authorName?: string;
  createdAt: number;
  updatedAt: number;
  messages: SharedChatMessage[];
}

export interface ModelCapabilities {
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

export interface GeminiModelInfo {
  id: string;
  rawId?: string;
  provider: ProviderId;
  displayName: string;
  description: string;
  inputTokenLimit: number;
  outputTokenLimit: number;
  thinking: boolean;
  isServerDefault?: boolean;
  capabilities: ModelCapabilities;
}

export interface StoredProviderKey {
  provider: ProviderId;
  apiKey: string;
  maskedKey: string;
  verifiedAt: number;
  models: GeminiModelInfo[];
}

export interface TokenUsageStats {
  inputTokens: number;
  outputTokens: number;
  estimated?: boolean;
}

export interface ModelUsageEntry {
  modelId: string;
  displayName: string;
  provider: ProviderId;
  messages: number;
  inputTokens: number;
  outputTokens: number;
  lastUsedAt: number;
}

export interface AuthUserSummary {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  providerId: string;
  isNewUser?: boolean;
}

export interface AccountProfile {
  avatarDataUrl: string;
  fullName: string;
  callMe: string;
  workType: string;
  email: string;
  age?: number;
  firebaseUid?: string;
  passwordSalt: string;
  passwordHash: string;
  updatedAt: number;
}

export const DEFAULT_ACCOUNT_PROFILE: AccountProfile = {
  avatarDataUrl: '',
  fullName: '',
  callMe: '',
  workType: '',
  email: '',
  age: undefined,
  firebaseUid: '',
  passwordSalt: '',
  passwordHash: '',
  updatedAt: 0,
};

export interface MemoryItem {
  id: string;
  text: string;
  source: 'auto' | 'manual';
  createdAt: number;
}

export interface ActiveSession {
  id: string;
  deviceLabel: string;
  browserLabel: string;
  createdAt: number;
  lastActiveAt: number;
  isCurrent?: boolean;
}

export interface TwoFactorConfig {
  enabled: boolean;
  secretBase32: string;
  verifiedAt?: number;
}

export type NotificationCategory = 'response' | 'code' | 'system' | 'alert';
export type ResponseNotifyMode = 'off' | 'smart' | 'always';

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  category: NotificationCategory;
  threadId?: string;
  actionView?: ScreenView;
  createdAt: number;
  read: boolean;
}

export interface AppSettings {
  theme: ThemeMode;
  fontSize: FontSizeOption;
  reduceMotion: boolean;
  winterSnow?: boolean;
  customInstructions: string;
  responseStyle: ResponseStyle;
  language: PreferredLanguage;
  memoryEnabled: boolean;
  defaultModelId: string;
  voiceName: string;
  voiceRate: number;
  voiceGender?: VoiceGender;
  voicePersonaId?: string;
  voiceEmotion?: VoiceEmotionMode;
  voiceAutoDetectLanguage?: boolean;
  voiceExpressiveMode?: boolean;
  /** Hands-free "Hey Loga" wake word detection (like Gemini's "Hey Google") */
  wakeWordEnabled?: boolean;
  /** Toggleable ChatGPT-style built-in plugins */
  enabledPlugins?: Partial<Record<PluginId, boolean>>;
  inputLanguage: VoiceInputLanguage;
  autoListenLoop: boolean;
  notifyLongReply: boolean;
  notifyResponses?: ResponseNotifyMode;
  notifyCodeTasks?: boolean;
  notifySound?: boolean;
  notifyBrowserPush?: boolean;
  themeDefaultBlueV1?: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  fontSize: 'medium',
  reduceMotion: false,
  winterSnow: true,
  customInstructions: '',
  responseStyle: 'balanced',
  language: 'en',
  memoryEnabled: true,
  defaultModelId: '',
  voiceName: '',
  voiceRate: 1.0,
  voiceGender: 'all',
  voicePersonaId: 'aria-warm',
  voiceEmotion: 'auto',
  voiceAutoDetectLanguage: true,
  voiceExpressiveMode: true,
  wakeWordEnabled: false,
  enabledPlugins: { ...DEFAULT_ENABLED_PLUGINS },
  inputLanguage: 'auto',
  autoListenLoop: true,
  notifyLongReply: true,
  notifyResponses: 'smart',
  notifyCodeTasks: true,
  notifySound: false,
  notifyBrowserPush: false,
  themeDefaultBlueV1: true,
};

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB per file
export const MAX_ATTACHMENTS_PER_MESSAGE = 4;

export type PromptEffort = 'Low' | 'Medium' | 'High' | 'Extra' | 'Max';

export const PROMPT_EFFORTS: PromptEffort[] = ['Low', 'Medium', 'High', 'Extra', 'Max'];

export interface PromptBarSource {
  key: string;
  name: string;
  description: string;
  attach?: boolean;
}

export interface PromptBarCommand {
  key: string;
  name: string;
  description: string;
  expandPrompt?: string;
}

export interface PromptBarSendMeta {
  attachments?: AttachmentItem[];
  effort: PromptEffort;
  activeSources: string[];
  commandKey?: string;
}

export interface PromptTemplateItem {
  id: string;
  title: string;
  desc: string;
  prompt: string;
}

export interface SiteConfig {
  // Branding & Copy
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

  // Visuals & Theme
  accentColor: string;
  accentSecondary: string;
  glowColor: string;
  defaultTheme: ThemeMode;
  defaultFontSize: FontSizeOption;
  userBubbleStyle: 'gradient' | 'glass' | 'solid';

  // AI Behavior & Limits
  globalSystemPrompt: string;
  defaultResponseStyle: ResponseStyle;
  defaultEffort: PromptEffort;
  defaultLanguage: PreferredLanguage;
  maxPdfChars: number;
  maxOutputTokens: number;

  // Feature Controls & Maintenance
  allowGuestLogin: boolean;
  allowBiometricLogin: boolean;
  allowVoiceMode: boolean;
  allowFileUploads: boolean;
  allowChatSharing: boolean;
  allowByok: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;

  // Home Prompt Templates
  promptLibrary: PromptTemplateItem[];
}

export const DEFAULT_SITE_CONFIG: SiteConfig = {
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

export interface AdminDefaultKeyStatus {
  source: 'admin' | 'env' | 'disabled';
  enabled: boolean;
  provider: ProviderId | null;
  maskedKey: string;
  defaultModel: string;
  envAvailable: boolean;
  envProvider: ProviderId | null;
}

export interface AdminShareItem {
  shareId: string;
  title: string;
  modelLabel: string;
  authorName?: string;
  messageCount: number;
  updatedAt: number;
}

export interface AdminUserRecord {
  uid: string;
  fullName: string;
  callMe?: string;
  email: string;
  age?: number;
  workType?: string;
  providerId: 'google.com' | 'password' | 'anonymous' | 'biometric' | 'unknown';
  chatCount: number;
  messageCount: number;
  createdAt: number;
  lastLoginAt: number;
  lastActiveAt: number;
}

export interface AppUpdateConfig {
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

export interface AdminOverviewData {
  siteConfig: SiteConfig;
  defaultKeyStatus: AdminDefaultKeyStatus;
  shares: AdminShareItem[];
  users?: AdminUserRecord[];
  appUpdate?: AppUpdateConfig;
  hasCustomPasscode: boolean;
  serverUptimeSec: number;
}

export const SUGGESTION_CARDS = [
  {
    id: 'plan-week',
    title: 'Plan my week',
    prompt: 'Plan my week around deep creative work, workouts, and clear daily priorities.',
  },
  {
    id: 'explain-code',
    title: 'Explain my code',
    prompt: 'Help me review a piece of code—spot subtle bugs, explain the flow, and suggest a clean refactor.',
  },
  {
    id: 'draft-pitch',
    title: 'Draft a pitch',
    prompt: 'Draft a crisp 60-second product pitch with a memorable hook, problem-solution arc, and clear ask.',
  },
] as const;
