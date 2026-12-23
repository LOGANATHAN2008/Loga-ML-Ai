import { useCallback, useEffect, useRef, useState } from 'react';
import { ProviderId } from '../types/ember';
import { detectLanguageFromText, normalizeWhisperLangToBcp47 } from '../lib/speech';
import { apiUrl } from '../lib/apiConfig';

export type MicPermissionState =
  | 'initializing'
  | 'listening'
  | 'transcribing'
  | 'paused'
  | 'denied'
  | 'unsupported';

export type VoiceEngineMode = 'speech-api' | 'whisper';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function pickSupportedRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const m of candidates) {
    if (typeof MediaRecorder.isTypeSupported !== 'function' || MediaRecorder.isTypeSupported(m)) {
      return m;
    }
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const str = String(reader.result || '');
      const idx = str.indexOf(',');
      resolve(idx >= 0 ? str.slice(idx + 1) : '');
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to encode audio'));
    reader.readAsDataURL(blob);
  });
}

const WHISPER_HALLUCINATION_RE =
  /^(?:thank you(?: for watching| very much)?|thanks(?: for watching)?|please subscribe|subscribe|like and subscribe|subtitles by.*|amara\.org.*|bye(?:-bye)?|goodbye|you|okay|uh|um|hm+|ah+|oh|\[.*\]|\(.*\))$/i;

function isMeaningfulVoiceTranscript(raw: string): boolean {
  const cleaned = (raw || '').trim();
  if (!cleaned) return false;
  // Must contain at least 2 real letters or digits (supports English, Tamil, Hindi, etc.)
  const letters = cleaned.match(/[\p{L}\p{N}]/gu) ?? [];
  if (letters.length < 2) return false;
  // Strip outer punctuation for hallucination check
  const bare = cleaned.replace(/^[\s.,!?'"…—-]+|[\s.,!?'"…—-]+$/g, '').trim();
  if (!bare) return false;
  if (WHISPER_HALLUCINATION_RE.test(bare)) return false;
  return true;
}

export interface UseVoiceEngineOptions {
  sessionOpen: boolean;
  isListeningPhase: boolean;
  inputLanguage?: string;
  autoListenLoop?: boolean;
  sttProvider?: ProviderId;
  sttApiKey?: string;
  onTranscriptCommit?: (text: string) => void;
}

export interface UseVoiceEngineResult {
  micState: MicPermissionState;
  engineMode: VoiceEngineMode;
  audioLevel: number;
  confirmedText: string;
  pendingText: string;
  fallbackText: string;
  hasCapturedSpeech: boolean;
  detectedLanguage: string | null;
  setFallbackText: (value: string) => void;
  togglePause: () => void;
  retryMic: () => void;
  flushRecording: () => Promise<void>;
  resetTranscript: () => void;
}

/**
 * Dual-engine voice capture hook:
 * - Keeps the OS microphone stream & AudioContext alive across a whole Voice session
 *   so mobile Safari/Chrome never prompt repeatedly or drop between turns.
 * - Uses native Web Speech API when available & healthy for live word-by-word captions,
 *   and falls back seamlessly to MediaRecorder + Silence VAD + Groq Whisper (/api/transcribe)
 *   whenever Web Speech API is missing, blocked, or fails with network/audio-capture errors.
 */
export function useVoiceEngine({
  sessionOpen,
  isListeningPhase,
  inputLanguage = 'en-US',
  autoListenLoop = true,
  sttProvider,
  sttApiKey,
  onTranscriptCommit,
}: UseVoiceEngineOptions): UseVoiceEngineResult {
  const [micState, setMicState] = useState<MicPermissionState>('initializing');
  const [engineMode, setEngineMode] = useState<VoiceEngineMode>(() =>
    inputLanguage === 'auto' || !getSpeechRecognitionCtor() ? 'whisper' : 'speech-api',
  );
  const [detectedLanguage, setDetectedLanguage] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [confirmedText, setConfirmedText] = useState('');
  const [pendingText, setPendingText] = useState('');
  const [fallbackText, setFallbackText] = useState('');
  const [hasCapturedSpeech, setHasCapturedSpeech] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [attemptCounter, setAttemptCounter] = useState(0);

  const isPausedRef = useRef(isPaused);
  isPausedRef.current = isPaused;
  const sessionOpenRef = useRef(sessionOpen);
  sessionOpenRef.current = sessionOpen;
  const listeningPhaseRef = useRef(isListeningPhase);
  listeningPhaseRef.current = isListeningPhase;
  const engineModeRef = useRef(engineMode);
  engineModeRef.current = engineMode;
  const autoLoopRef = useRef(autoListenLoop);
  autoLoopRef.current = autoListenLoop;
  const inputLangRef = useRef(inputLanguage);
  inputLangRef.current = inputLanguage;
  const sttProviderRef = useRef(sttProvider);
  sttProviderRef.current = sttProvider;
  const sttApiKeyRef = useRef(sttApiKey);
  sttApiKeyRef.current = sttApiKey;
  const onCommitRef = useRef(onTranscriptCommit);
  onCommitRef.current = onTranscriptCommit;

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number>(0);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const accumulatedFinalRef = useRef('');

  // MediaRecorder + VAD refs for Whisper fallback
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recorderStartedAtRef = useRef<number>(0);
  const speechStartedAtRef = useRef<number>(0);
  const lastVoiceAtRef = useRef<number>(0);
  const isTranscribingRef = useRef(false);

  const stopRecognition = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // Ignore teardown errors
      }
      recognitionRef.current = null;
    }
  }, []);

  const stopRecorder = useCallback((discard = true) => {
    const rec = recorderRef.current;
    recorderRef.current = null;
    if (rec && rec.state !== 'inactive') {
      try {
        if (discard) {
          rec.ondataavailable = null;
          rec.onstop = null;
        }
        rec.stop();
      } catch {
        // Ignore stop errors
      }
    }
    if (discard) {
      chunksRef.current = [];
      speechStartedAtRef.current = 0;
      lastVoiceAtRef.current = 0;
      setHasCapturedSpeech(false);
    }
  }, []);

  const transcribeRecordedBlob = useCallback(async (blob: Blob) => {
    if (blob.size < 450 || isTranscribingRef.current || !sessionOpenRef.current) return;
    isTranscribingRef.current = true;
    setMicState('transcribing');
    const timeoutCtrl = new AbortController();
    const timeoutId = window.setTimeout(() => timeoutCtrl.abort(), 10_000);
    try {
      const audioBase64 = await blobToBase64(blob);
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (sttProviderRef.current) headers['x-ember-provider'] = sttProviderRef.current;
      if (sttApiKeyRef.current) headers['x-ember-api-key'] = sttApiKeyRef.current;
      const res = await fetch(apiUrl('/api/transcribe'), {
        method: 'POST',
        headers,
        signal: timeoutCtrl.signal,
        body: JSON.stringify({
          audioBase64,
          mimeType: blob.type || 'audio/webm',
          language: inputLangRef.current,
        }),
      });
      if (!res.ok) {
        return;
      }
      const data = (await res.json()) as { text?: string; detectedLanguage?: string };
      const text = (data.text || '').trim();
      if (!isMeaningfulVoiceTranscript(text)) {
        return;
      }
      const langTag =
        normalizeWhisperLangToBcp47(data.detectedLanguage) ||
        detectLanguageFromText(text) ||
        null;
      if (langTag) {
        setDetectedLanguage(langTag);
      }
      if (sessionOpenRef.current && listeningPhaseRef.current) {
        setConfirmedText(text);
        setPendingText('');
        onCommitRef.current?.(text);
      }
    } catch {
      // Timeout or network glitch: recover cleanly back to listening
    } finally {
      window.clearTimeout(timeoutId);
      isTranscribingRef.current = false;
      speechStartedAtRef.current = 0;
      lastVoiceAtRef.current = 0;
      setHasCapturedSpeech(false);
      if (sessionOpenRef.current) {
        setMicState(isPausedRef.current ? 'paused' : 'listening');
      }
    }
  }, []);

  const startWhisperCapture = useCallback(() => {
    const stream = streamRef.current;
    if (!stream || typeof MediaRecorder === 'undefined') {
      setMicState('unsupported');
      return;
    }
    if (recorderRef.current && recorderRef.current.state === 'recording') return;
    if (isTranscribingRef.current) return;

    chunksRef.current = [];
    speechStartedAtRef.current = 0;
    lastVoiceAtRef.current = 0;
    setHasCapturedSpeech(false);

    const mimeType = pickSupportedRecorderMime();
    try {
      const recOpts: MediaRecorderOptions = {
        ...(mimeType ? { mimeType } : {}),
        audioBitsPerSecond: 64000,
      };
      let rec: MediaRecorder;
      try {
        rec = new MediaRecorder(stream, recOpts);
      } catch {
        rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      }
      recorderRef.current = rec;
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };
      rec.onstop = () => {
        const recorded = chunksRef.current;
        chunksRef.current = [];
        if (recorded.length === 0 || !speechStartedAtRef.current) return;
        const blob = new Blob(recorded, { type: rec.mimeType || mimeType || 'audio/webm' });
        void transcribeRecordedBlob(blob);
      };
      rec.start(250);
      recorderStartedAtRef.current = Date.now();
      setMicState('listening');
    } catch {
      setMicState('unsupported');
    }
  }, [transcribeRecordedBlob]);

  const flushRecording = useCallback(async () => {
    if (engineModeRef.current !== 'whisper') return;
    const rec = recorderRef.current;
    if (!rec || rec.state !== 'recording') return;
    if (!speechStartedAtRef.current) {
      speechStartedAtRef.current = Date.now() - 400;
    }
    recorderRef.current = null;
    try {
      rec.stop();
    } catch {
      // Ignore
    }
  }, []);

  // 1. Session-long MediaStream + RMS Audio Visualizer
  useEffect(() => {
    if (!sessionOpen) {
      stopRecognition();
      stopRecorder(true);
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
      analyserRef.current = null;
      setAudioLevel(0);
      setIsPaused(false);
      return;
    }

    let cancelled = false;

    const initMicSession = async () => {
      const RecognitionCtor = getSpeechRecognitionCtor();
      const hasMedia = Boolean(navigator.mediaDevices?.getUserMedia);

      if (!hasMedia && !RecognitionCtor) {
        setMicState('unsupported');
        return;
      }

      setMicState('initializing');

      if (hasMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              channelCount: 1,
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          streamRef.current = stream;

          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          if (AudioCtx) {
            const ctx = new AudioCtx();
            audioCtxRef.current = ctx;
            const source = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            analyser.smoothingTimeConstant = 0.72;
            source.connect(analyser);
            analyserRef.current = analyser;

            const data = new Uint8Array(analyser.frequencyBinCount);
            const sampleVolume = () => {
              if (cancelled) return;
              const activelyListening =
                sessionOpenRef.current &&
                listeningPhaseRef.current &&
                !isPausedRef.current &&
                !isTranscribingRef.current &&
                !document.hidden;

              if (activelyListening && analyserRef.current) {
                analyserRef.current.getByteTimeDomainData(data);
                let sumSquares = 0;
                for (let i = 0; i < data.length; i++) {
                  const norm = (data[i] - 128) / 128;
                  sumSquares += norm * norm;
                }
                const rms = Math.sqrt(sumSquares / data.length);
                const boosted = Math.min(1, Math.max(0, (rms - 0.015) * 4.5));
                setAudioLevel(boosted);

                // VAD silence detector when running Whisper mode
                if (engineModeRef.current === 'whisper' && recorderRef.current?.state === 'recording') {
                  const now = Date.now();
                  // Ignore the first 450ms mic-open pop so AI never speaks before the user
                  if (now - recorderStartedAtRef.current < 450) {
                    // skip startup transient
                  } else if (boosted > 0.14) {
                    if (!speechStartedAtRef.current) {
                      speechStartedAtRef.current = now;
                      setHasCapturedSpeech(true);
                    }
                    lastVoiceAtRef.current = now;
                  } else if (
                    autoLoopRef.current &&
                    speechStartedAtRef.current > 0 &&
                    now - speechStartedAtRef.current >= 450 &&
                    now - lastVoiceAtRef.current >= 1050
                  ) {
                    const rec = recorderRef.current;
                    recorderRef.current = null;
                    try {
                      rec.stop();
                    } catch {
                      // Ignore
                    }
                  }
                }
              } else {
                setAudioLevel(0);
              }
              rafRef.current = requestAnimationFrame(sampleVolume);
            };
            rafRef.current = requestAnimationFrame(sampleVolume);
          }

          if (!RecognitionCtor) {
            setEngineMode('whisper');
          }
          setMicState(isPausedRef.current ? 'paused' : 'listening');
        } catch (err) {
          if (cancelled) return;
          const name = err instanceof Error ? err.name : '';
          if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
            setMicState('denied');
          } else {
            setMicState('unsupported');
          }
        }
      }
    };

    void initMicSession();

    return () => {
      cancelled = true;
      stopRecognition();
      stopRecorder(true);
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [sessionOpen, attemptCounter, stopRecognition, stopRecorder]);

  const canCaptureAudio =
    sessionOpen &&
    isListeningPhase &&
    !isPaused &&
    micState !== 'initializing' &&
    micState !== 'denied' &&
    micState !== 'unsupported' &&
    micState !== 'transcribing';

  // 2. Start/Pause speech capture cleanly between turns without dropping mic permission
  useEffect(() => {
    if (!canCaptureAudio) {
      stopRecognition();
      stopRecorder(true);
      return;
    }

    const RecognitionCtor = getSpeechRecognitionCtor();
    if (engineMode === 'whisper' || inputLanguage === 'auto' || !RecognitionCtor) {
      if (streamRef.current) {
        startWhisperCapture();
      }
      return;
    }

    let cancelled = false;
    try {
      const recognition = new RecognitionCtor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = inputLanguage || navigator.language || 'en-US';
      recognitionRef.current = recognition;
      accumulatedFinalRef.current = '';

      recognition.onresult = (event) => {
        if (cancelled || isPausedRef.current || !listeningPhaseRef.current) return;
        let interim = '';
        let newFinals = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const chunk = res[0]?.transcript ?? '';
          if (res.isFinal) {
            newFinals += chunk;
          } else {
            interim += chunk;
          }
        }
        if (newFinals) {
          accumulatedFinalRef.current = `${accumulatedFinalRef.current} ${newFinals}`.trim();
          setConfirmedText(accumulatedFinalRef.current);
        }
        setPendingText(interim.trim());
      };

      recognition.onerror = (event) => {
        if (cancelled) return;
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          if (streamRef.current) {
            // Fall back to Whisper over already-granted getUserMedia if Google Web Speech is blocked
            stopRecognition();
            setEngineMode('whisper');
          } else {
            setMicState('denied');
          }
        } else if (
          event.error === 'network' ||
          event.error === 'audio-capture' ||
          event.error === 'language-not-supported'
        ) {
          // Automatically fall back to Whisper on mobile/Chrome SpeechRecognition errors
          stopRecognition();
          if (streamRef.current) {
            setEngineMode('whisper');
          } else {
            setMicState('unsupported');
          }
        }
      };

      recognition.onend = () => {
        if (
          cancelled ||
          !sessionOpenRef.current ||
          !listeningPhaseRef.current ||
          isPausedRef.current ||
          engineModeRef.current !== 'speech-api'
        ) {
          return;
        }
        if (restartTimerRef.current !== null) {
          window.clearTimeout(restartTimerRef.current);
        }
        restartTimerRef.current = window.setTimeout(() => {
          restartTimerRef.current = null;
          if (
            cancelled ||
            !sessionOpenRef.current ||
            !listeningPhaseRef.current ||
            isPausedRef.current ||
            engineModeRef.current !== 'speech-api'
          ) {
            return;
          }
          try {
            recognition.start();
          } catch {
            // Avoid tight restart crash
          }
        }, 220);
      };

      recognition.start();
      setMicState('listening');
    } catch {
      if (streamRef.current) {
        setEngineMode('whisper');
      } else {
        setMicState('unsupported');
      }
    }

    return () => {
      cancelled = true;
      stopRecognition();
    };
  }, [
    canCaptureAudio,
    engineMode,
    inputLanguage,
    startWhisperCapture,
    stopRecognition,
    stopRecorder,
  ]);

  const togglePause = useCallback(() => {
    if (micState === 'denied' || micState === 'unsupported') return;
    setIsPaused((prev) => {
      const next = !prev;
      setMicState(next ? 'paused' : 'listening');
      if (next) {
        setAudioLevel(0);
      } else if (audioCtxRef.current?.state === 'suspended') {
        void audioCtxRef.current.resume().catch(() => {});
      }
      return next;
    });
  }, [micState]);

  const retryMic = useCallback(() => {
    setIsPaused(false);
    setAttemptCounter((c) => c + 1);
  }, []);

  const resetTranscript = useCallback(() => {
    accumulatedFinalRef.current = '';
    setConfirmedText('');
    setPendingText('');
    setFallbackText('');
    setHasCapturedSpeech(false);
    setDetectedLanguage(null);
  }, []);

  return {
    micState,
    engineMode,
    audioLevel,
    confirmedText,
    pendingText,
    fallbackText,
    hasCapturedSpeech,
    detectedLanguage,
    setFallbackText,
    togglePause,
    retryMic,
    flushRecording,
    resetTranscript,
  };
}
