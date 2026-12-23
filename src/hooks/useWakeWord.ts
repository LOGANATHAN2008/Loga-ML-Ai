import { useEffect, useRef, useState } from 'react';

export type WakeWordStatus = 'off' | 'listening' | 'triggered' | 'denied' | 'unsupported';

interface SpeechRecognitionAltLike {
  transcript: string;
}
interface SpeechRecognitionResLike {
  isFinal: boolean;
  0: SpeechRecognitionAltLike;
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResLike>;
}
interface SpeechRecognitionErrorLike {
  error: string;
}
interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: SpeechRecognitionErrorLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

// Matches "Hey Loga" + natural phonetic variations + Tamil equivalents
const WAKE_WORD_RE =
  /(?:hey|hi|hello|ok|okay|a)\s+(?:loga|logan|logger|loka|loca|logo|yoga|log\b)|(?:ஹே|ஹாய்|ஹலோ|ஓகே)\s*லோகா/i;

export function extractCommandAfterWakeWord(transcript: string): {
  matched: boolean;
  command: string;
} {
  const clean = (transcript || '').trim();
  const match = WAKE_WORD_RE.exec(clean);
  if (!match) return { matched: false, command: '' };
  const after = clean.slice(match.index + match[0].length).replace(/^[\s,.:;!?-]+/, '').trim();
  return { matched: true, command: after };
}

export interface UseWakeWordOptions {
  enabled: boolean;
  suspended: boolean;
  lang?: string;
  onWake: (inlineCommand?: string) => void;
}

export function useWakeWord({
  enabled,
  suspended,
  lang = 'en-IN',
  onWake,
}: UseWakeWordOptions): { status: WakeWordStatus } {
  const [status, setStatus] = useState<WakeWordStatus>(() => {
    if (!enabled) return 'off';
    return getSpeechCtor() ? 'listening' : 'unsupported';
  });

  const onWakeRef = useRef(onWake);
  onWakeRef.current = onWake;
  const lastTriggerRef = useRef<number>(0);

  useEffect(() => {
    if (!enabled) {
      setStatus('off');
      return;
    }
    const Ctor = getSpeechCtor();
    if (!Ctor) {
      setStatus('unsupported');
      return;
    }
    if (suspended) {
      return;
    }

    let cancelled = false;
    let recognition: SpeechRecognitionLike | null = null;
    let restartTimer: number | null = null;
    let triggerResetTimer: number | null = null;

    const startListener = () => {
      if (cancelled) return;
      try {
        recognition = new Ctor();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = lang === 'auto' ? 'en-IN' : lang || 'en-IN';

        recognition.onresult = (event) => {
          if (cancelled) return;
          const now = Date.now();
          if (now - lastTriggerRef.current < 2600) return;

          for (let i = event.resultIndex; i < event.results.length; i++) {
            const chunk = event.results[i]?.[0]?.transcript ?? '';
            const { matched, command } = extractCommandAfterWakeWord(chunk);
            if (!matched) continue;

            // If user only said "Hey Loga" (or finished phrase), trigger immediately;
            // if they spoke a longer command right after, wait for final result if short.
            if (!command || event.results[i].isFinal || command.split(/\s+/).length >= 3) {
              lastTriggerRef.current = now;
              setStatus('triggered');
              try {
                recognition?.abort();
              } catch {
                // ignore
              }
              onWakeRef.current(command || undefined);
              triggerResetTimer = window.setTimeout(() => {
                if (!cancelled) setStatus('listening');
              }, 1400);
              return;
            }
          }
        };

        recognition.onerror = (event) => {
          if (cancelled) return;
          if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            setStatus('denied');
            cancelled = true;
          }
        };

        recognition.onend = () => {
          if (cancelled) return;
          if (restartTimer !== null) window.clearTimeout(restartTimer);
          restartTimer = window.setTimeout(() => {
            if (!cancelled) startListener();
          }, 350);
        };

        recognition.start();
        setStatus('listening');
      } catch {
        if (!cancelled) {
          restartTimer = window.setTimeout(() => {
            if (!cancelled) startListener();
          }, 1200);
        }
      }
    };

    startListener();

    return () => {
      cancelled = true;
      if (restartTimer !== null) window.clearTimeout(restartTimer);
      if (triggerResetTimer !== null) window.clearTimeout(triggerResetTimer);
      if (recognition) {
        try {
          recognition.onresult = null;
          recognition.onerror = null;
          recognition.onend = null;
          recognition.abort();
        } catch {
          // ignore
        }
      }
    };
  }, [enabled, suspended, lang]);

  return { status };
}
