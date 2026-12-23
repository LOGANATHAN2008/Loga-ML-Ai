import React, { useEffect, useMemo, useState } from 'react';
import { Globe, Mic, Sparkles, Volume2, Play } from 'lucide-react';
import {
  AppSettings,
  VOICE_EMOTION_OPTIONS,
  VOICE_INPUT_LANGUAGES,
  VOICE_PERSONAS,
  VoiceEmotionMode,
  VoiceGender,
  VoiceInputLanguage,
  VoicePersona,
} from '../../types/ember';
import {
  classifySystemVoiceGender,
  getAvailableVoices,
  isSpeechSynthesisSupported,
  speakText,
} from '../../lib/speech';
import { SwitchToggle } from '../SwitchToggle';

interface VoiceSectionProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>, toast?: string) => void;
}

const SPEED_OPTIONS = [0.75, 0.9, 1.0, 1.15, 1.3, 1.5];

export const VoiceSection: React.FC<VoiceSectionProps> = ({
  settings,
  onUpdateSettings,
}) => {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [previewingId, setPreviewingId] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () => setVoices(getAvailableVoices());
    refresh();
    if (isSpeechSynthesisSupported()) {
      window.speechSynthesis.addEventListener('voiceschanged', refresh);
      return () => {
        window.speechSynthesis.removeEventListener('voiceschanged', refresh);
      };
    }
  }, []);

  const genderFilter: VoiceGender = settings.voiceGender ?? 'all';
  const activePersonaId = settings.voicePersonaId || 'aria-warm';
  const activeEmotion: VoiceEmotionMode = settings.voiceEmotion ?? 'auto';
  const expressiveMode = settings.voiceExpressiveMode !== false;
  const autoDetectLang = settings.voiceAutoDetectLanguage !== false || settings.inputLanguage === 'auto';

  const visiblePersonas = useMemo(() => {
    if (genderFilter === 'all') return VOICE_PERSONAS;
    return VOICE_PERSONAS.filter((p) => p.gender === genderFilter);
  }, [genderFilter]);

  const activePersona = useMemo(
    () => VOICE_PERSONAS.find((p) => p.id === activePersonaId) ?? VOICE_PERSONAS[0],
    [activePersonaId],
  );

  const groupedSystemVoices = useMemo(() => {
    const female: SpeechSynthesisVoice[] = [];
    const male: SpeechSynthesisVoice[] = [];
    const other: SpeechSynthesisVoice[] = [];
    for (const v of voices) {
      const g = classifySystemVoiceGender(v);
      if (g === 'female') female.push(v);
      else if (g === 'male') male.push(v);
      else other.push(v);
    }
    return { female, male, other };
  }, [voices]);

  const speakPreview = (
    persona: VoicePersona,
    emotionOverride?: VoiceEmotionMode,
    customText?: string,
  ) => {
    const isTamilSample =
      settings.inputLanguage === 'ta-IN' || settings.language === 'ta';
    const mood = emotionOverride ?? activeEmotion;
    let sample = customText;
    if (!sample) {
      if (mood === 'happy') {
        sample = isTamilSample
          ? 'ஹாஹா! இது மிகவும் சந்தோஷமான செய்தி! உங்களுடன் பேசுவது செம மகிழ்ச்சியாக இருக்கிறது!'
          : 'Ha ha! Oh, that is such awesome news! I am genuinely smiling right now!';
      } else if (mood === 'sad') {
        sample = isTamilSample
          ? 'ஓ... எனக்கு மிகவும் வருத்தமாக இருக்கிறது. கவலைப்படாதீர்கள், நான் எப்போதும் உங்களுடன் இருக்கிறேன்.'
          : 'Oh... I am really sorry to hear that. Take your time, I am right here with you.';
      } else if (mood === 'excited') {
        sample = isTamilSample
          ? 'வாவ்! இது உண்மையிலேயே அற்புதமான விஷயம்! ஆரம்பிக்கலாம்!'
          : 'Whoa! That is amazing! I cannot wait to dive right into this with you!';
      } else {
        sample = isTamilSample ? persona.sampleTa : persona.sampleEn;
      }
    }

    setPreviewingId(emotionOverride ? `mood-${mood}` : persona.id);
    speakText(sample, {
      voiceName: settings.voiceName,
      voicePersonaId: persona.id,
      emotionMode: mood,
      expressive: expressiveMode,
      rate: settings.voiceRate,
      lang: isTamilSample ? 'ta-IN' : 'en-US',
      onEnd: () => setPreviewingId(null),
      onError: () => setPreviewingId(null),
    });
  };

  return (
    <div className="space-y-5">
      {/* Human-like Male & Female Voice Personas */}
      <div className="rounded-[20px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[13.5px] font-semibold text-[var(--ember-text)]">
              Human Voice Choice
            </p>
            <p className="mt-0.5 text-[11.5px] text-[var(--ember-text-muted)]">
              12 expressive Male &amp; Female voices tuned for natural human warmth.
            </p>
          </div>
          <button
            type="button"
            onClick={() => speakPreview(activePersona)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--ember-orange)_14%,transparent)] px-3.5 text-[12px] font-semibold text-[var(--ember-orange)] ring-1 ring-[var(--ember-orange)]/35 hover:brightness-95"
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span>Preview voice</span>
          </button>
        </div>

        {/* Gender Filter Pills */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: `All (${VOICE_PERSONAS.length})` },
              { id: 'female', label: `Female (${VOICE_PERSONAS.filter((p) => p.gender === 'female').length})` },
              { id: 'male', label: `Male (${VOICE_PERSONAS.filter((p) => p.gender === 'male').length})` },
            ] as const
          ).map((tab) => {
            const active = genderFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => onUpdateSettings({ voiceGender: tab.id })}
                className={`min-h-[34px] rounded-full px-3.5 text-[12px] font-semibold transition-all ${
                  active
                    ? 'ember-on-accent bg-[var(--ember-orange)] text-white shadow-sm'
                    : 'bg-[var(--ember-pill-bg)] text-[var(--ember-text)] hover:brightness-95'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Voice Persona Cards Grid */}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {visiblePersonas.map((p) => {
            const selected = p.id === activePersonaId;
            const isPlaying = previewingId === p.id;
            return (
              <div
                key={p.id}
                onClick={() => {
                  onUpdateSettings({ voicePersonaId: p.id, voiceName: '' }, `Voice: ${p.name}`);
                  speakPreview(p);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onUpdateSettings({ voicePersonaId: p.id, voiceName: '' }, `Voice: ${p.name}`);
                    speakPreview(p);
                  }
                }}
                className={`group relative flex cursor-pointer flex-col justify-between rounded-[16px] border p-3 text-left transition-all ${
                  selected
                    ? 'border-[var(--ember-orange)] bg-[color-mix(in_srgb,var(--ember-orange)_10%,transparent)] ring-1 ring-[var(--ember-orange)]/40'
                    : 'border-[var(--ember-glass-border)] bg-[var(--ember-canvas-bg)] hover:border-[var(--ember-orange)]/45'
                }`}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <div className="min-w-0">
                    <span className="block truncate text-[13.5px] font-semibold text-[var(--ember-text)]">
                      {p.name}
                    </span>
                    <span
                      className={`mt-0.5 inline-block rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.04em] ${
                        p.gender === 'female'
                          ? 'bg-pink-500/15 text-pink-600'
                          : 'bg-sky-500/15 text-sky-600'
                      }`}
                    >
                      {p.gender}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Preview ${p.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      speakPreview(p);
                    }}
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors ${
                      isPlaying
                        ? 'ember-on-accent bg-[var(--ember-orange)] text-white'
                        : 'bg-[var(--ember-pill-bg)] text-[var(--ember-orange)] hover:brightness-95'
                    }`}
                  >
                    <Play className="h-3 w-3 translate-x-[0.5px]" />
                  </button>
                </div>
                <p className="mt-2 truncate text-[11px] font-medium text-[var(--ember-text)]">
                  {p.tone}
                </p>
                <p className="truncate text-[10.5px] text-[var(--ember-text-muted)]">
                  {p.accent}
                </p>
              </div>
            );
          })}
        </div>

        {/* Optional System / Device Voice Override */}
        <div className="mt-4">
          <label
            htmlFor="ember-voice-choice"
            className="block text-[12px] font-medium text-[var(--ember-text-muted)]"
          >
            Device system voice (optional override)
          </label>
          <select
            id="ember-voice-choice"
            value={settings.voiceName}
            onChange={(e) => onUpdateSettings({ voiceName: e.target.value })}
            className="mt-1.5 min-h-[42px] w-full rounded-[14px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] px-3 text-[13px] text-[var(--ember-text)] focus:border-[var(--ember-orange)] focus:outline-none"
          >
            <option value="">Auto-match selected persona ({activePersona.name})</option>
            {groupedSystemVoices.female.length > 0 && (
              <optgroup label={`Female voices (${groupedSystemVoices.female.length})`}>
                {groupedSystemVoices.female.map((v) => (
                  <option key={`${v.name}-${v.lang}`} value={v.name}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </optgroup>
            )}
            {groupedSystemVoices.male.length > 0 && (
              <optgroup label={`Male voices (${groupedSystemVoices.male.length})`}>
                {groupedSystemVoices.male.map((v) => (
                  <option key={`${v.name}-${v.lang}`} value={v.name}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </optgroup>
            )}
            {groupedSystemVoices.other.length > 0 && (
              <optgroup label={`Other system voices (${groupedSystemVoices.other.length})`}>
                {groupedSystemVoices.other.map((v) => (
                  <option key={`${v.name}-${v.lang}`} value={v.name}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </div>

        {/* Speed */}
        <div className="mt-4">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-[var(--ember-text)]">Speech speed</span>
            <span className="text-[12px] font-semibold text-[var(--ember-orange)] tabular-nums">
              {settings.voiceRate}×
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {SPEED_OPTIONS.map((rate) => {
              const active = settings.voiceRate === rate;
              return (
                <button
                  key={rate}
                  type="button"
                  onClick={() => onUpdateSettings({ voiceRate: rate })}
                  className={`min-h-[34px] rounded-full px-3 py-1 text-[12px] font-medium transition-colors tabular-nums ${
                    active
                      ? 'ember-on-accent bg-[var(--ember-orange)] text-white shadow-sm'
                      : 'bg-[var(--ember-pill-bg)] text-[var(--ember-text)] hover:brightness-95'
                  }`}
                >
                  {rate}×
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Human Emotion & Expression */}
      <div className="rounded-[20px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ember-orange)]" />
            <div>
              <p className="text-[13.5px] font-semibold text-[var(--ember-text)]">
                Human emotion &amp; laughing / sad tone
              </p>
              <p className="mt-0.5 text-[12px] text-[var(--ember-text-muted)]">
                Speaks cheerfully with laughter when happy, and gently slower when sad.
              </p>
            </div>
          </div>
          <SwitchToggle
            checked={expressiveMode}
            ariaLabel="Toggle human emotion expression"
            onChange={(checked) =>
              onUpdateSettings(
                { voiceExpressiveMode: checked },
                checked ? 'Expressive human tone on' : 'Neutral tone on',
              )
            }
          />
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {VOICE_EMOTION_OPTIONS.map((opt) => {
            const active = activeEmotion === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  onUpdateSettings({ voiceEmotion: opt.id }, `Mood: ${opt.label}`);
                  if (opt.id !== 'auto') {
                    speakPreview(activePersona, opt.id);
                  }
                }}
                className={`flex flex-col items-start rounded-[14px] border p-2.5 text-left transition-all ${
                  active
                    ? 'border-[var(--ember-orange)] bg-[color-mix(in_srgb,var(--ember-orange)_12%,transparent)] ring-1 ring-[var(--ember-orange)]/35'
                    : 'border-[var(--ember-glass-border)] bg-[var(--ember-canvas-bg)] hover:border-[var(--ember-orange)]/40'
                }`}
              >
                <span className="text-[12.5px] font-semibold text-[var(--ember-text)]">
                  {opt.emoji} {opt.label}
                </span>
                <span className="mt-0.5 text-[10.5px] leading-snug text-[var(--ember-text-muted)]">
                  {opt.hint}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => speakPreview(activePersona, 'happy')}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-amber-500/15 px-3 text-[11.5px] font-semibold text-amber-700 hover:bg-amber-500/25"
          >
            <span>😄 Test Happy / Laugh</span>
          </button>
          <button
            type="button"
            onClick={() => speakPreview(activePersona, 'sad')}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-sky-500/15 px-3 text-[11.5px] font-semibold text-sky-700 hover:bg-sky-500/25"
          >
            <span>🥺 Test Sad / Gentle</span>
          </button>
        </div>
      </div>

      {/* Voice Detector (Auto-Detect Language) + Input Language */}
      <div className="rounded-[20px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Globe className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ember-orange)]" />
            <div>
              <p className="text-[13.5px] font-semibold text-[var(--ember-text)]">
                Voice Detector (Auto-Language)
              </p>
              <p className="mt-0.5 text-[12px] text-[var(--ember-text-muted)]">
                Speak Tamil → replies in Tamil. Speak English → replies in English. Auto-detects any language you speak.
              </p>
            </div>
          </div>
          <SwitchToggle
            checked={autoDetectLang}
            ariaLabel="Voice Detector Auto-Language"
            onChange={(checked) =>
              onUpdateSettings(
                {
                  voiceAutoDetectLanguage: checked,
                  inputLanguage: checked ? 'auto' : 'en-US',
                },
                checked ? 'Voice Detector enabled (All languages)' : 'Fixed language mode',
              )
            }
          />
        </div>

        <div>
          <label
            htmlFor="ember-voice-input-lang"
            className="block text-[12.5px] font-medium text-[var(--ember-text)]"
          >
            Voice input language
          </label>
          <select
            id="ember-voice-input-lang"
            value={settings.inputLanguage}
            onChange={(e) => {
              const next = e.target.value as VoiceInputLanguage;
              onUpdateSettings({
                inputLanguage: next,
                voiceAutoDetectLanguage: next === 'auto',
              });
            }}
            className="mt-1.5 min-h-[44px] w-full rounded-[14px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] px-3 text-[13.5px] text-[var(--ember-text)] focus:border-[var(--ember-orange)] focus:outline-none"
          >
            {VOICE_INPUT_LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Hands-free "Hey Loga" Wake Word (like Gemini's "Hey Google") */}
      <div className="rounded-[20px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] p-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <Mic className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ember-orange)]" />
            <div>
              <p className="text-[13.5px] font-semibold text-[var(--ember-text)]">
                &ldquo;Hey Loga&rdquo; Wake Word
              </p>
              <p className="mt-0.5 text-[12px] text-[var(--ember-text-muted)]">
                Say <strong>&ldquo;Hey Loga&rdquo;</strong> anywhere in the app to open Voice Mode hands-free — or say <strong>&ldquo;Hey Loga, what time is it?&rdquo;</strong> for an instant answer.
              </p>
            </div>
          </div>
          <SwitchToggle
            checked={Boolean(settings.wakeWordEnabled)}
            ariaLabel="Hey Loga wake word"
            onChange={(checked) =>
              onUpdateSettings(
                { wakeWordEnabled: checked },
                checked ? '"Hey Loga" wake word enabled' : '"Hey Loga" wake word turned off',
              )
            }
          />
        </div>
      </div>

      {/* Auto-listen */}
      <div className="flex items-center justify-between gap-4 rounded-[20px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] p-4">
        <div>
          <p className="text-[13.5px] font-semibold text-[var(--ember-text)]">
            Auto-listen hands-free
          </p>
          <p className="mt-0.5 text-[12px] text-[var(--ember-text-muted)]">
            Speak Loga ML Ai&apos;s reply aloud, then automatically resume listening.
          </p>
        </div>
        <SwitchToggle
          checked={settings.autoListenLoop}
          ariaLabel="Auto-listen"
          onChange={(checked) => onUpdateSettings({ autoListenLoop: checked })}
        />
      </div>
    </div>
  );
};
