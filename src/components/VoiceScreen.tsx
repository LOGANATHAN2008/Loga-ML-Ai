import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useIsPresent, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowUp,
  Keyboard,
  MessageSquare,
  Mic,
  Pause,
  Play,
  RefreshCw,
  VolumeX,
  X,
} from 'lucide-react';
import { EmberOrb } from './EmberOrb';
import { MicPermissionState, VoiceEngineMode } from '../hooks/useVoiceEngine';
import { extractFollowUpOptions } from './FollowUpSelectorCard';
import { stripMarkdownForSpeech, unlockSpeechSynthesis } from '../lib/speech';
import { ChatErrorInfo, ThemeMode } from '../types/ember';

export type VoicePhase = 'listening' | 'thinking' | 'speaking' | 'error';

interface VoiceScreenProps {
  theme?: ThemeMode;
  phase: VoicePhase;
  micState: MicPermissionState;
  engineMode: VoiceEngineMode;
  hasCapturedSpeech: boolean;
  audioLevel: number;
  confirmedText: string;
  pendingText: string;
  fallbackText: string;
  assistantReplyText: string;
  lastUserPrompt?: string;
  voiceError: ChatErrorInfo | null;
  autoListenLoop: boolean;
  hasConversationMessages: boolean;
  detectedLanguage?: string;
  onFallbackChange: (value: string) => void;
  onTogglePause: () => void;
  onRetryMic: () => void;
  onFlushRecording: () => Promise<void>;
  onCancelThinking: () => void;
  onSkipSpeaking: () => void;
  onRetryTurn: () => void;
  onOpenApiKeys: () => void;
  onClose: () => void;
  onSwitchToChat: () => void;
  onSend: (transcript: string) => void;
}

const EASE_EMBER: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const VoiceScreen: React.FC<VoiceScreenProps> = ({
  theme = 'light',
  phase,
  micState,
  engineMode,
  hasCapturedSpeech,
  audioLevel,
  confirmedText,
  pendingText,
  fallbackText,
  assistantReplyText,
  lastUserPrompt,
  voiceError,
  autoListenLoop,
  hasConversationMessages,
  detectedLanguage,
  onFallbackChange,
  onTogglePause,
  onRetryMic,
  onFlushRecording,
  onCancelThinking,
  onSkipSpeaking,
  onRetryTurn,
  onOpenApiKeys,
  onClose,
  onSwitchToChat,
  onSend,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const isPresent = useIsPresent();
  const [manualTypingOpen, setManualTypingOpen] = useState(false);
  const [speakPulse, setSpeakPulse] = useState(0);
  const transcriptBoxRef = useRef<HTMLDivElement | null>(null);

  const isDenied = micState === 'denied';
  const isUnsupported = micState === 'unsupported';
  const isPaused = micState === 'paused';
  const isListening = phase === 'listening' && micState === 'listening';
  const showTypingFallback = isDenied || isUnsupported || manualTypingOpen;

  useEffect(() => {
    if (phase !== 'speaking' || prefersReducedMotion) {
      setSpeakPulse(0);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = (now - t0) / 1000;
      const amp = 0.24 + 0.18 * Math.sin(t * 5.2) + 0.12 * Math.sin(t * 9.8);
      setSpeakPulse(Math.max(0, Math.min(1, amp)));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase, prefersReducedMotion]);

  const onSendRef = useRef(onSend);
  onSendRef.current = onSend;

  useEffect(() => {
    if (
      phase !== 'listening' ||
      !autoListenLoop ||
      isPaused ||
      isDenied ||
      isUnsupported ||
      manualTypingOpen
    ) {
      return;
    }
    const cleanConfirmed = confirmedText.trim();
    if (!cleanConfirmed || pendingText.trim().length > 0) return;

    const timer = window.setTimeout(() => {
      onSendRef.current(cleanConfirmed);
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [
    phase,
    autoListenLoop,
    isPaused,
    isDenied,
    isUnsupported,
    manualTypingOpen,
    confirmedText,
    pendingText,
  ]);

  const combinedText = useMemo(() => {
    if (showTypingFallback && fallbackText.trim()) {
      return fallbackText.trim();
    }
    return `${confirmedText} ${pendingText}`.trim();
  }, [confirmedText, pendingText, fallbackText, showTypingFallback]);

  const confirmedWords = useMemo(() => {
    const src =
      showTypingFallback && fallbackText.trim()
        ? fallbackText.trim()
        : confirmedText.trim();
    return src ? src.split(/\s+/) : [];
  }, [confirmedText, fallbackText, showTypingFallback]);

  const pendingWords = useMemo(() => {
    if (showTypingFallback && fallbackText.trim()) return [];
    return pendingText.trim() ? pendingText.trim().split(/\s+/) : [];
  }, [pendingText, fallbackText, showTypingFallback]);

  const statusText = useMemo(() => {
    if (phase === 'thinking') {
      return assistantReplyText ? 'Loga ML Ai is replying…' : 'Loga ML Ai is thinking…';
    }
    if (phase === 'speaking') return 'Loga ML Ai is speaking…';
    if (phase === 'error') return 'Something got in the way';
    if (micState === 'transcribing') return 'Transcribing voice…';
    if (micState === 'initializing') return 'Connecting microphone…';
    if (isDenied) return 'Microphone access denied · type below';
    if (isUnsupported) return 'Voice input unavailable · type below';
    if (isPaused) return 'Loga ML Ai is paused';
    if (engineMode === 'whisper' && hasCapturedSpeech) return 'Listening… (tap ↑ when done)';
    return 'Loga ML Ai is listening…';
  }, [assistantReplyText, engineMode, hasCapturedSpeech, phase, micState, isDenied, isUnsupported, isPaused]);

  const cleanAssistantReply = useMemo(() => {
    const { cleanMarkdown } = extractFollowUpOptions(
      assistantReplyText,
      phase === 'thinking',
    );
    return stripMarkdownForSpeech(cleanMarkdown);
  }, [assistantReplyText, phase]);

  useEffect(() => {
    const el = transcriptBoxRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [cleanAssistantReply, confirmedText, pendingText]);

  const canFlushWhisper =
    phase === 'listening' &&
    engineMode === 'whisper' &&
    hasCapturedSpeech &&
    !manualTypingOpen &&
    micState === 'listening';

  const canSend =
    (phase === 'listening' && combinedText.length > 0) || canFlushWhisper;

  const handleSend = () => {
    unlockSpeechSynthesis();
    if (canFlushWhisper && combinedText.length === 0) {
      void onFlushRecording();
      return;
    }
    if (!canSend) return;
    onSend(combinedText);
  };

  const effectiveAudio = phase === 'speaking' ? speakPulse : isListening ? audioLevel : 0;

  return (
    <motion.section
      key="screen-voice"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{
        opacity: 0,
        scale: 0.985,
        transition: { duration: 0.24, ease: EASE_EMBER },
      }}
      className="absolute inset-0 z-10 flex flex-col items-center justify-between px-4 min-[375px]:px-6 pt-[calc(var(--safe-top)+12px)] sm:pt-[calc(var(--safe-top)+16px)] pb-[calc(var(--safe-bottom)+16px)] sm:pb-[calc(var(--safe-bottom)+24px)]"
    >
      {/* Top Bar: 8px gap, 44px minimum touch targets */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.12, ease: EASE_EMBER }}
        className="flex items-center gap-2"
      >
        <motion.button
          type="button"
          whileTap={{ scale: 0.95 }}
          onClick={onClose}
          className="ember-glass ember-shadow-soft inline-flex min-h-[44px] lg:min-h-[38px] items-center gap-1.5 rounded-full px-4 text-[13px] font-medium text-[#F7EFEA]/90 transition-colors hover:bg-white/[0.12] hover:text-[#F7EFEA]"
        >
          <X className="h-3.5 w-3.5 text-[#F7EFEA]/70" strokeWidth={2} />
          <span>Close chat</span>
        </motion.button>

        {hasConversationMessages && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={onSwitchToChat}
            className="ember-glass ember-shadow-soft inline-flex min-h-[44px] lg:min-h-[38px] items-center gap-1.5 rounded-full px-4 text-[13px] font-medium text-[#F7EFEA]/85 transition-colors hover:bg-white/[0.12] hover:text-[#F7EFEA]"
          >
            <MessageSquare className="h-3.5 w-3.5 text-[#F07A00]" strokeWidth={1.9} />
            <span>Open chat</span>
          </motion.button>
        )}
      </motion.div>

      {/* Center Stage: Signature Orb + Status + Live Transcript */}
      <div className="my-auto flex w-full max-w-[540px] flex-col items-center">
        <motion.div
          initial={
            prefersReducedMotion
              ? { opacity: 0 }
              : { opacity: 0, scale: 0.6, filter: 'blur(14px)' }
          }
          animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
          transition={{ duration: 0.68, delay: 0.12, ease: EASE_EMBER }}
          className="relative flex h-[206px] w-[206px] sm:h-[240px] sm:w-[240px] items-center justify-center"
        >
          <div className="relative flex h-[240px] w-[240px] shrink-0 scale-[0.86] sm:scale-100 items-center justify-center">
            {isPresent && (
              <EmberOrb
                size={240}
                layoutId="ember-orb"
                theme={theme}
                audioLevel={effectiveAudio}
                isListening={isListening || phase === 'speaking'}
                isWorking={phase === 'thinking'}
                isPaused={
                  phase === 'error' ||
                  (phase === 'listening' && (isPaused || isDenied || isUnsupported))
                }
              />
            )}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.18, ease: EASE_EMBER }}
          className="mt-6 flex flex-wrap items-center justify-center gap-2"
        >
          <span
            className={`h-1.5 w-1.5 rounded-full transition-colors ${
              phase === 'error'
                ? 'bg-rose-500'
                : isListening || phase === 'speaking' || phase === 'thinking'
                  ? 'bg-[var(--ember-orange)]'
                  : 'bg-[#F7EFEA]/35'
            }`}
          />
          <p className="text-[13px] font-medium tracking-[-0.01em] text-[#F7EFEA]/55">
            {statusText}
          </p>
          {detectedLanguage && (
            <span className="rounded-full border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ember-text)]">
              Detected: {detectedLanguage}
            </span>
          )}
        </motion.div>

        {/* Live Word-by-Word Blur->Sharp Transcript */}
        <motion.div
          ref={transcriptBoxRef}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="no-scrollbar mt-4 max-h-[210px] w-full max-w-[468px] overflow-y-auto px-2 text-center"
        >
          {phase === 'error' && voiceError ? (
            <div className="mx-auto max-w-[360px] rounded-[24px] border border-rose-500/35 bg-rose-500/10 p-4 text-left ember-shadow-soft backdrop-blur-xl">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-[18px] w-[18px] shrink-0 text-rose-500" />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-rose-500">
                    {voiceError.code === 'MISSING_KEY'
                      ? 'API Key Missing'
                      : voiceError.code === 'INVALID_KEY'
                        ? 'Invalid API Key'
                        : voiceError.code === 'QUOTA_EXHAUSTED'
                          ? 'Quota Finished'
                          : voiceError.code === 'RATE_LIMIT'
                            ? 'Rate Limit Reached'
                            : voiceError.code === 'NO_INTERNET'
                              ? 'Connection Lost'
                              : 'Voice Request Error'}
                  </p>
                  <p className="mt-1 text-[13px] leading-relaxed text-[var(--ember-text-muted)]">
                    {voiceError.message}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={onRetryTurn}
                      className="ember-on-accent inline-flex min-h-[44px] lg:min-h-[32px] items-center gap-1.5 rounded-full bg-[var(--ember-orange)] px-3.5 py-1.5 text-xs font-medium text-white active:scale-95 transition-transform"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Retry
                    </button>
                    {(voiceError.code === 'MISSING_KEY' ||
                      voiceError.code === 'INVALID_KEY' ||
                      voiceError.code === 'QUOTA_EXHAUSTED' ||
                      voiceError.code === 'BILLING_REQUIRED') && (
                      <button
                        type="button"
                        onClick={onOpenApiKeys}
                        className="inline-flex min-h-[44px] lg:min-h-[32px] items-center rounded-full border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] px-3.5 py-1.5 text-xs font-medium text-[var(--ember-text)] active:scale-95 transition-transform"
                      >
                        Open API Keys
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onSwitchToChat}
                      className="inline-flex min-h-[44px] lg:min-h-[32px] items-center rounded-full bg-[var(--ember-pill-bg)] px-3.5 py-1.5 text-xs font-medium text-[var(--ember-text)] active:scale-95 transition-transform"
                    >
                      View in Chat
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : phase === 'thinking' || phase === 'speaking' ? (
            <div className="space-y-2">
              {lastUserPrompt && (
                <p className="mx-auto max-w-[400px] truncate rounded-full border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] px-3.5 py-1 text-[12px] font-medium text-[var(--ember-text-muted)]">
                  You: “{lastUserPrompt}”
                </p>
              )}
              {cleanAssistantReply ? (
                <p className="text-[19px] font-medium leading-[1.38] tracking-[-0.02em] text-[#F7EFEA]/94">
                  {cleanAssistantReply}
                </p>
              ) : (
                <span className="ember-shimmer-text text-[18px] font-medium">
                  Gathering thoughts…
                </span>
              )}
            </div>
          ) : micState === 'transcribing' ? (
            <span className="ember-shimmer-text text-[19px] font-medium">
              Transcribing your voice…
            </span>
          ) : confirmedWords.length === 0 && pendingWords.length === 0 ? (
            <p className="text-[22px] font-medium leading-[1.3] tracking-[-0.025em] text-[#F7EFEA]/40">
              {showTypingFallback
                ? 'Type your prompt below…'
                : engineMode === 'whisper' && hasCapturedSpeech
                  ? 'Listening to your voice…'
                  : 'Speak naturally whenever you’re ready'}
            </p>
          ) : (
            <p
              aria-live="polite"
              className="text-[24px] font-medium leading-[1.28] tracking-[-0.025em]"
            >
              {confirmedWords.map((word, idx) => (
                <motion.span
                  key={`c-${idx}-${word}`}
                  initial={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, filter: 'blur(8px)', y: 4 }
                  }
                  animate={{ opacity: 1, filter: 'blur(0px)', y: 0 }}
                  transition={{ duration: 0.34, ease: EASE_EMBER }}
                  className="inline-block mr-[0.26em] text-[#F7EFEA]"
                >
                  {word}
                </motion.span>
              ))}
              {pendingWords.map((word, idx) => (
                <motion.span
                  key={`p-${confirmedWords.length + idx}-${word}`}
                  initial={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, filter: 'blur(8px)', y: 4 }
                  }
                  animate={{ opacity: 1, filter: 'blur(0px)', y: 0 }}
                  transition={{ duration: 0.32, ease: EASE_EMBER }}
                  className="inline-block mr-[0.26em] text-[#F7EFEA]/45"
                >
                  {word}
                </motion.span>
              ))}
            </p>
          )}
        </motion.div>
      </div>

      {/* Bottom Controls */}
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.56, delay: 0.24, ease: EASE_EMBER }}
        className="flex w-full max-w-[440px] flex-col items-center gap-4"
      >
        {phase === 'listening' && showTypingFallback && (
          <div className="ember-glass ember-shadow-soft flex w-full items-center gap-2 rounded-full px-4 py-2">
            <input
              type="text"
              value={fallbackText}
              onChange={(e) => onFallbackChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={
                isDenied || isUnsupported
                  ? 'Message Loga ML Ai…'
                  : 'Type or speak…'
              }
              className="min-w-0 flex-1 bg-transparent text-[15px] text-[#F7EFEA] placeholder:text-[#F7EFEA]/45 focus:outline-none"
            />
            {(isDenied || isUnsupported) && (
              <button
                type="button"
                onClick={onRetryMic}
                className="rounded-full bg-white/[0.08] px-3 py-1 text-[12px] font-medium text-[#F07A00] hover:bg-white/[0.14]"
              >
                Retry mic
              </button>
            )}
          </div>
        )}

        <div className="flex w-full max-w-[272px] items-center justify-between">
          {phase === 'thinking' ? (
            <motion.button
              type="button"
              aria-label="Stop response and listen"
              whileTap={{ scale: 0.95 }}
              onClick={onCancelThinking}
              className="ember-glass ember-shadow-soft flex h-12 w-12 items-center justify-center rounded-full text-[#FF8559]"
            >
              <X className="h-[18px] w-[18px]" strokeWidth={2} />
            </motion.button>
          ) : phase === 'speaking' ? (
            <motion.button
              type="button"
              aria-label="Skip speaking and listen"
              whileTap={{ scale: 0.95 }}
              onClick={onSkipSpeaking}
              className="ember-glass ember-shadow-soft flex h-12 w-12 items-center justify-center rounded-full text-[#F07A00]"
            >
              <VolumeX className="h-[18px] w-[18px]" strokeWidth={1.9} />
            </motion.button>
          ) : isDenied || isUnsupported ? (
            <motion.button
              type="button"
              aria-label="Toggle keyboard input"
              whileTap={{ scale: 0.95 }}
              onClick={() => setManualTypingOpen((v) => !v)}
              className="ember-glass ember-shadow-soft flex h-12 w-12 items-center justify-center rounded-full text-[#F7EFEA]/85"
            >
              <Keyboard className="h-[18px] w-[18px]" strokeWidth={1.85} />
            </motion.button>
          ) : (
            <motion.button
              type="button"
              aria-label={isPaused ? 'Resume listening' : 'Pause listening'}
              whileTap={{ scale: 0.95 }}
              onClick={onTogglePause}
              className="ember-glass ember-shadow-soft flex h-12 w-12 items-center justify-center rounded-full text-[#F7EFEA]/85 transition-colors hover:text-[#F7EFEA]"
            >
              {isPaused ? (
                <Play className="h-[18px] w-[18px] translate-x-[1px]" strokeWidth={1.9} />
              ) : (
                <Pause className="h-[18px] w-[18px]" strokeWidth={1.9} />
              )}
            </motion.button>
          )}

          {/* Main Glowing Mic Button inside Slow Concentric Pulsing Ring */}
          <div className="relative flex h-[88px] w-[88px] items-center justify-center">
            {!prefersReducedMotion && (isListening || phase === 'speaking') && (
              <>
                <motion.span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-full border border-[var(--ember-orange)]/45"
                  animate={{
                    scale: [1, 1.2 + effectiveAudio * 0.22, 1.38],
                    opacity: [0.65, 0.25, 0],
                  }}
                  transition={{
                    duration: 2.5,
                    repeat: Infinity,
                    ease: EASE_EMBER,
                  }}
                />
                <motion.span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-1.5 rounded-full border border-[var(--ember-orange)]/30"
                  animate={{
                    scale: [1, 1.12 + effectiveAudio * 0.18],
                    opacity: [0.55, 0.15],
                  }}
                  transition={{
                    duration: 1.7,
                    repeat: Infinity,
                    repeatType: 'reverse',
                    ease: EASE_EMBER,
                  }}
                />
              </>
            )}

            <motion.button
              type="button"
              aria-label="Microphone control"
              whileTap={{ scale: 0.95 }}
              onClick={() => {
                if (phase === 'thinking') {
                  onCancelThinking();
                } else if (phase === 'speaking') {
                  onSkipSpeaking();
                } else if (isDenied || isUnsupported) {
                  onRetryMic();
                } else if (isPaused) {
                  onTogglePause();
                } else {
                  setManualTypingOpen((v) => !v);
                }
              }}
              className="relative z-10 flex h-16 w-16 items-center justify-center rounded-full text-white"
              style={{
                background:
                  isPaused || isDenied || isUnsupported
                    ? 'linear-gradient(135deg, #334155 0%, #1E293B 100%)'
                    : 'linear-gradient(135deg, var(--ember-orange, #2563EB) 0%, var(--ember-core, #0EA5E9) 100%)',
                boxShadow:
                  isPaused || isDenied || isUnsupported
                    ? '0 8px 24px rgba(15, 23, 42, 0.35), inset 0 1px 1px rgba(255, 255, 255, 0.14)'
                    : `0 0 ${26 + Math.round(effectiveAudio * 20)}px color-mix(in srgb, var(--ember-orange, #2563EB) ${Math.round((0.46 + effectiveAudio * 0.3) * 100)}%, transparent), inset 0 1px 1px rgba(255, 255, 255, 0.55)`,
              }}
            >
              <Mic className="h-6 w-6" strokeWidth={2} />
            </motion.button>
          </div>

          <motion.button
            type="button"
            aria-label="Send transcript to Loga ML Ai"
            disabled={!canSend}
            whileTap={canSend ? { scale: 0.95 } : undefined}
            onClick={handleSend}
            className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors ${
              canSend
                ? 'ember-on-accent bg-[var(--ember-orange)] text-white ember-shadow-soft'
                : 'ember-glass text-[#F7EFEA]/30 cursor-not-allowed'
            }`}
          >
            <ArrowUp className="h-[18px] w-[18px]" strokeWidth={2.1} />
          </motion.button>
        </div>
      </motion.div>
    </motion.section>
  );
};
