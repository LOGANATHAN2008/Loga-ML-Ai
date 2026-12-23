import { VOICE_PERSONAS, VoiceEmotionMode, VoicePersona } from '../types/ember';

export type ResolvedEmotion = Exclude<VoiceEmotionMode, 'auto'>;

let activePlaybackToken = 0;

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function getAvailableVoices(): SpeechSynthesisVoice[] {
  if (!isSpeechSynthesisSupported()) return [];
  return window.speechSynthesis.getVoices();
}

export function classifySystemVoiceGender(
  voice: SpeechSynthesisVoice,
): 'female' | 'male' | 'unknown' {
  const n = `${voice.name} ${voice.voiceURI}`.toLowerCase();
  if (
    /female|zira|aria|jenny|ava|emma|sonia|samantha|victoria|karen|moira|tessa|hazel|libby|pallavi|neerja|heera|swara|aditi|raveena|veena|lekha|serena|martha|sara|cora|michelle|ana|sabina|hedda|katja|hortense|denise|elsa|isabella|lucia|paloma|kyoko|haruka|ayumi|sunhi|xiaoxiao|yaoyao|susan|alice|fiona|kate|nora|amelie/.test(
      n,
    )
  ) {
    return 'female';
  }
  if (
    /\bmale\b|mark|david|guy|andrew|davis|christopher|brandon|tony|eric|jacob|ryan|thomas|george|arthur|daniel|alex|fred|aaron|roger|steffan|brian|valluvar|prabhat|ravi|madhur|hemant|oliver|liam|noah|marcus|arjun|vikram|leo|richard|james|sean|conrad|stefan|henri|diego|jorge|pablo|ichiro|keita|injoon|yunxi|kangkang|paul|adam|eric/.test(
      n,
    )
  ) {
    return 'male';
  }
  return 'unknown';
}

export function normalizeWhisperLangToBcp47(lang?: string): string | undefined {
  if (!lang) return undefined;
  const l = lang.trim().toLowerCase();
  const map: Record<string, string> = {
    tamil: 'ta-IN',
    ta: 'ta-IN',
    english: 'en-US',
    en: 'en-US',
    hindi: 'hi-IN',
    hi: 'hi-IN',
    telugu: 'te-IN',
    te: 'te-IN',
    malayalam: 'ml-IN',
    ml: 'ml-IN',
    kannada: 'kn-IN',
    kn: 'kn-IN',
    spanish: 'es-ES',
    es: 'es-ES',
    french: 'fr-FR',
    fr: 'fr-FR',
    japanese: 'ja-JP',
    ja: 'ja-JP',
    arabic: 'ar-SA',
    ar: 'ar-SA',
  };
  return map[l] || (l.includes('-') ? lang : undefined);
}

export function detectLanguageFromText(text: string): string | undefined {
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta-IN';
  if (/[\u0900-\u097F]/.test(text)) return 'hi-IN';
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te-IN';
  if (/[\u0D00-\u0D7F]/.test(text)) return 'ml-IN';
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kn-IN';
  if (/[\u0600-\u06FF]/.test(text)) return 'ar-SA';
  if (/[\u3040-\u30FF\u4E00-\u9FFF]/.test(text)) return 'ja-JP';
  return undefined;
}

export function detectEmotionFromText(text: string): ResolvedEmotion {
  const raw = (text || '').trim();
  const lower = raw.toLowerCase();

  // Happy / Laughing cues (English + Tamil + Emojis)
  if (
    /[😂🤣😄😁😆😊🥰😍]/.test(raw) ||
    /\b(haha+|hehe+|hoho+|lol|lmao|happy|joy|laugh|funny|hilarious|glad|congrats|congratulations|wonderful|love it|yay|hurray|cheer|smile|great news|good job)\b/.test(
      lower,
    ) ||
    /(ஹாஹா|சந்தோஷம்|மகிழ்ச்சி|சிரிப்பு|சூப்பர்|அருமை|வாழ்த்து)/.test(raw)
  ) {
    return 'happy';
  }

  // Sad / Empathetic cues (English + Tamil + Emojis)
  if (
    /[😢😭😔😞☹️🙁💔🥺😓]/.test(raw) ||
    /\b(sorry|sad|unfortunately|regret|apologize|heartbroken|miss you|lonely|hurt|crying|cry|upset|depressed|grief|loss|bad news|failed|worried|tired|pain)\b/.test(
      lower,
    ) ||
    /(வருத்தம்|கவலை|சோகம்|மன்னிக்க|அழுகை|வேதனை|கஷ்டம்|தனிமை)/.test(raw)
  ) {
    return 'sad';
  }

  // Excited cues
  if (
    /[🤩🔥🎉🥳🚀✨⚡]/.test(raw) ||
    /\b(wow|amazing|awesome|incredible|unbelievable|brilliant|fantastic|epic|lets go|let's go|omg|whoa)\b/.test(
      lower,
    ) ||
    (raw.match(/!/g)?.length ?? 0) >= 2
  ) {
    return 'excited';
  }

  // Calm / Soothing cues
  if (
    /[😌🧘🌿✨]/.test(raw) ||
    /\b(breathe|calm|relax|peace|gentle|slowly|rest|quiet|meditat|comfort|everything will be okay|it's okay|no worries)\b/.test(
      lower,
    ) ||
    /(அமைதி|நிதானம்|பரவாயில்லை|கவலைப்படாதீங்க)/.test(raw)
  ) {
    return 'calm';
  }

  return 'neutral';
}

export function stripMarkdownForSpeech(markdown: string): string {
  return markdown
    .replace(/```options[\s\S]*?```/gi, '')
    .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~>|]/g, '')
    .replace(/\n{2,}/g, '. ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stopSpeaking(): void {
  activePlaybackToken++;
  if (!isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore cancel errors
  }
}

export function unlockSpeechSynthesis(): void {
  if (!isSpeechSynthesisSupported()) return;
  try {
    const silent = new SpeechSynthesisUtterance(' ');
    silent.volume = 0;
    silent.rate = 2;
    window.speechSynthesis.speak(silent);
  } catch {
    // Ignore restricted autoplay contexts
  }
}

function getPersona(personaId?: string): VoicePersona | undefined {
  if (!personaId) return undefined;
  return VOICE_PERSONAS.find((p) => p.id === personaId);
}

function pickBestSystemVoice(
  voices: SpeechSynthesisVoice[],
  opts: {
    voiceName?: string;
    detectedLang?: string;
    persona?: VoicePersona;
  },
): SpeechSynthesisVoice | undefined {
  if (voices.length === 0) return undefined;

  const langPrefix = opts.detectedLang?.split('-')[0].toLowerCase();

  // 1. If a specific language was detected (e.g. Tamil), prioritize matching voices of that language
  if (opts.detectedLang && langPrefix) {
    const sameLang = voices.filter(
      (v) =>
        v.lang.toLowerCase() === opts.detectedLang!.toLowerCase() ||
        v.lang.toLowerCase().startsWith(langPrefix),
    );
    if (sameLang.length > 0) {
      if (opts.persona) {
        const hintHit = sameLang.find((v) =>
          opts.persona!.voiceHints.some((h) => v.name.toLowerCase().includes(h)),
        );
        if (hintHit) return hintHit;
        const genderHit = sameLang.find(
          (v) => classifySystemVoiceGender(v) === opts.persona!.gender,
        );
        if (genderHit) return genderHit;
      }
      if (opts.voiceName) {
        const explicitInLang = sameLang.find((v) => v.name === opts.voiceName);
        if (explicitInLang) return explicitInLang;
      }
      return sameLang[0];
    }
  }

  // 2. If user explicitly picked a system voice, honor it when no different script overrides it
  if (opts.voiceName) {
    const exact = voices.find((v) => v.name === opts.voiceName);
    if (exact) return exact;
  }

  // 3. Match persona hints & gender cleanly across available system voices
  if (opts.persona) {
    const hintMatch = voices.find((v) =>
      opts.persona!.voiceHints.some((h) => v.name.toLowerCase().includes(h)),
    );
    if (hintMatch) return hintMatch;

    const genderMatches = voices.filter(
      (v) => classifySystemVoiceGender(v) === opts.persona!.gender,
    );
    if (genderMatches.length > 0) {
      const englishMatch = genderMatches.find((v) =>
        v.lang.toLowerCase().startsWith('en'),
      );
      return englishMatch || genderMatches[0];
    }
  }

  return voices.find((v) => v.default) || voices[0];
}

function getEmotionProsody(emotion: ResolvedEmotion): {
  pitchMul: number;
  rateMul: number;
  volume: number;
  pauseMs: number;
} {
  switch (emotion) {
    case 'happy':
      return { pitchMul: 1.13, rateMul: 1.07, volume: 1.0, pauseMs: 110 };
    case 'sad':
      return { pitchMul: 0.84, rateMul: 0.82, volume: 0.82, pauseMs: 360 };
    case 'excited':
      return { pitchMul: 1.18, rateMul: 1.14, volume: 1.0, pauseMs: 90 };
    case 'calm':
      return { pitchMul: 0.94, rateMul: 0.88, volume: 0.9, pauseMs: 260 };
    default:
      return { pitchMul: 1.0, rateMul: 1.0, volume: 0.96, pauseMs: 150 };
  }
}

function applyExpressiveLead(
  text: string,
  emotion: ResolvedEmotion,
  lang?: string,
): string {
  const isTamil = lang?.startsWith('ta') || /[\u0B80-\u0BFF]/.test(text);
  const cleaned = text.replace(/[😂🤣😄😁😆😊🥰😍😢😭😔😞💔🥺🤩🔥🎉🥳🚀✨⚡😌]/g, '').trim();

  if (emotion === 'happy') {
    if (isTamil) {
      if (!/^(ஹா|ஹே|சூப்பர்|வாவ்)/.test(cleaned)) return `ஹாஹா! ${cleaned}`;
    } else if (!/^(ha\s*ha|haha|he\s*he|hehe|yay|oh\b|aw\b)/i.test(cleaned)) {
      return `Ha ha! ${cleaned}`;
    }
  } else if (emotion === 'sad') {
    if (isTamil) {
      if (!/^(ஓ|அச்சச்சோ|வருத்தமாக)/.test(cleaned)) return `ஓ... ${cleaned}`;
    } else if (!/^(oh\b|aww\b|sigh|i'm sorry|i am sorry)/i.test(cleaned)) {
      return `Oh... ${cleaned}`;
    }
  }
  return cleaned;
}

function splitIntoExpressiveSegments(text: string): string[] {
  const rawParts = text
    .split(/(?<=[.!?।])\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (rawParts.length <= 1) return [text];
  // Group short segments so speech flows naturally without jarring cuts
  const grouped: string[] = [];
  let buf = '';
  for (const part of rawParts) {
    if (!buf) {
      buf = part;
    } else if (buf.length < 70 && part.length < 70) {
      buf = `${buf} ${part}`;
    } else {
      grouped.push(buf);
      buf = part;
    }
  }
  if (buf) grouped.push(buf);
  return grouped;
}

export interface SpeakOptions {
  voiceName?: string;
  voicePersonaId?: string;
  emotionMode?: VoiceEmotionMode;
  expressive?: boolean;
  rate?: number;
  lang?: string;
  onEmotion?: (emotion: ResolvedEmotion) => void;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

export function speakText(text: string, options: SpeakOptions = {}): void {
  if (!isSpeechSynthesisSupported()) {
    options.onError?.();
    return;
  }

  const baseSpoken = stripMarkdownForSpeech(text);
  if (!baseSpoken) {
    options.onEnd?.();
    return;
  }

  stopSpeaking();
  const myToken = activePlaybackToken;

  const detectedLang =
    detectLanguageFromText(baseSpoken) ||
    (options.lang && options.lang !== 'auto' ? normalizeWhisperLangToBcp47(options.lang) : undefined);

  const expressive = options.expressive !== false;
  const resolvedEmotion: ResolvedEmotion =
    options.emotionMode && options.emotionMode !== 'auto'
      ? options.emotionMode
      : expressive
        ? detectEmotionFromText(text)
        : 'neutral';

  options.onEmotion?.(resolvedEmotion);

  const finalSpoken = expressive
    ? applyExpressiveLead(baseSpoken, resolvedEmotion, detectedLang)
    : baseSpoken;

  const persona = getPersona(options.voicePersonaId);
  const prosody = getEmotionProsody(resolvedEmotion);
  const voices = window.speechSynthesis.getVoices();
  const selectedVoice = pickBestSystemVoice(voices, {
    voiceName: options.voiceName,
    detectedLang,
    persona,
  });

  const baseRate = (options.rate ?? 1.0) * (persona?.rateOffset ?? 1.0) * prosody.rateMul;
  const basePitch = (persona?.pitchOffset ?? 1.0) * prosody.pitchMul;

  const segments = expressive ? splitIntoExpressiveSegments(finalSpoken) : [finalSpoken];

  let startedAny = false;
  let finished = false;
  let keepAliveTimer: number | null = null;
  let startGuardTimer: number | null = null;
  let pauseTimer: number | null = null;

  const cleanupTimers = () => {
    if (keepAliveTimer !== null) {
      window.clearInterval(keepAliveTimer);
      keepAliveTimer = null;
    }
    if (startGuardTimer !== null) {
      window.clearTimeout(startGuardTimer);
      startGuardTimer = null;
    }
    if (pauseTimer !== null) {
      window.clearTimeout(pauseTimer);
      pauseTimer = null;
    }
  };

  const finish = (cb?: () => void) => {
    if (finished) return;
    finished = true;
    cleanupTimers();
    if (myToken === activePlaybackToken) cb?.();
  };

  // Keep Chromium SpeechSynthesis awake past ~15s
  keepAliveTimer = window.setInterval(() => {
    try {
      if (window.speechSynthesis.speaking && window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
    } catch {
      // Ignore keepalive errors
    }
  }, 3000);

  startGuardTimer = window.setTimeout(() => {
    if (myToken === activePlaybackToken && !startedAny && !window.speechSynthesis.speaking) {
      stopSpeaking();
      finish(options.onEnd);
    }
  }, 2600);

  const speakSegmentAt = (idx: number) => {
    if (myToken !== activePlaybackToken || finished) return;
    if (idx >= segments.length) {
      finish(options.onEnd);
      return;
    }

    const seg = segments[idx];
    const utterance = new SpeechSynthesisUtterance(seg);
    if (detectedLang) utterance.lang = detectedLang;
    if (selectedVoice) utterance.voice = selectedVoice;

    // Subtle human-like pitch variation between sentences
    const inflection =
      resolvedEmotion === 'happy' || resolvedEmotion === 'excited'
        ? seg.includes('!') ? 1.06 : idx % 2 === 1 ? 0.98 : 1.02
        : resolvedEmotion === 'sad'
          ? 0.96
          : seg.endsWith('?') ? 1.05 : 1.0;

    utterance.rate = Math.max(0.65, Math.min(1.65, baseRate));
    utterance.pitch = Math.max(0.65, Math.min(1.45, basePitch * inflection));
    utterance.volume = prosody.volume;

    utterance.onstart = () => {
      if (myToken !== activePlaybackToken) return;
      if (!startedAny) {
        startedAny = true;
        if (startGuardTimer !== null) {
          window.clearTimeout(startGuardTimer);
          startGuardTimer = null;
        }
        options.onStart?.();
      }
    };

    utterance.onend = () => {
      if (myToken !== activePlaybackToken || finished) return;
      if (idx + 1 >= segments.length) {
        finish(options.onEnd);
      } else {
        pauseTimer = window.setTimeout(() => speakSegmentAt(idx + 1), prosody.pauseMs);
      }
    };

    utterance.onerror = () => {
      if (myToken !== activePlaybackToken) return;
      finish(options.onError ?? options.onEnd);
    };

    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      finish(options.onError ?? options.onEnd);
    }
  };

  speakSegmentAt(0);
}
