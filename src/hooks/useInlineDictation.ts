import { useCallback, useEffect, useRef, useState } from 'react';
import { ProviderId } from '../types/ember';
import { apiUrl } from '../lib/apiConfig';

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

function pickRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  for (const m of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']) {
    if (typeof MediaRecorder.isTypeSupported !== 'function' || MediaRecorder.isTypeSupported(m)) {
      return m;
    }
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const s = String(r.result || '');
      const i = s.indexOf(',');
      resolve(i >= 0 ? s.slice(i + 1) : '');
    };
    r.onerror = () => reject(r.error || new Error('Audio read failed'));
    r.readAsDataURL(blob);
  });
}

export interface UseInlineDictationOptions {
  language?: string;
  sttProvider?: ProviderId;
  sttApiKey?: string;
  onInterimTranscript?: (fullText: string) => void;
  onFinalTranscript: (text: string) => void;
}

export function useInlineDictation({
  language = 'en-US',
  sttProvider,
  sttApiKey,
  onInterimTranscript,
  onFinalTranscript,
}: UseInlineDictationOptions) {
  const [dictating, setDictating] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [dictateError, setDictateError] = useState<string | null>(null);

  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const finalBufferRef = useRef('');
  const interimRef = useRef('');
  const activeRef = useRef(false);
  const cancelledRef = useRef(false);

  const onInterimRef = useRef(onInterimTranscript);
  const onFinalRef = useRef(onFinalTranscript);
  onInterimRef.current = onInterimTranscript;
  onFinalRef.current = onFinalTranscript;

  const stopMediaTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignore
        }
      });
      streamRef.current = null;
    }
  }, []);

  const stopWhisperRecorder = useCallback(async (discard = false) => {
    const mr = mediaRecRef.current;
    if (!mr) {
      stopMediaTracks();
      setDictating(false);
      return;
    }
    mediaRecRef.current = null;
    setDictating(false);
    if (!discard) setTranscribing(true);

    const blob = await new Promise<Blob>((resolve) => {
      const mime = mr.mimeType || 'audio/webm';
      mr.onstop = () => {
        resolve(new Blob(chunksRef.current, { type: mime }));
        chunksRef.current = [];
      };
      if (mr.state !== 'inactive') {
        try {
          mr.stop();
        } catch {
          resolve(new Blob([], { type: mime }));
        }
      } else {
        resolve(new Blob(chunksRef.current, { type: mime }));
      }
    });

    stopMediaTracks();

    if (discard || blob.size < 450) {
      chunksRef.current = [];
      setTranscribing(false);
      return;
    }

    try {
      const audioBase64 = await blobToBase64(blob);
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (sttProvider) headers['x-ember-provider'] = sttProvider;
      if (sttApiKey) headers['x-ember-api-key'] = sttApiKey;
      const res = await fetch(apiUrl('/api/transcribe'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          audioBase64,
          mimeType: blob.type || 'audio/webm',
          language,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
      if (!res.ok) {
        setDictateError(data.error || 'Voice dictation failed.');
      } else if (data.text?.trim() && !cancelledRef.current) {
        onFinalRef.current(data.text.trim());
      }
    } catch {
      setDictateError('Could not transcribe voice. Check connection and try again.');
    } finally {
      setTranscribing(false);
    }
  }, [language, stopMediaTracks, sttApiKey, sttProvider]);

  const startWhisperFallback = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setDictateError('Microphone dictation is unsupported in this browser.');
      setDictating(false);
      activeRef.current = false;
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const mime = pickRecorderMime();
      const mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mediaRecRef.current = mr;
      mr.start(250);
      setDictating(true);
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      setDictateError(
        name === 'NotAllowedError' || name === 'PermissionDeniedError'
          ? 'Microphone permission denied. Allow access to dictate.'
          : 'Unable to start microphone.',
      );
      setDictating(false);
      activeRef.current = false;
      stopMediaTracks();
    }
  }, [stopMediaTracks]);

  const cancelDictation = useCallback(() => {
    cancelledRef.current = true;
    activeRef.current = false;
    finalBufferRef.current = '';
    interimRef.current = '';
    if (recRef.current) {
      const r = recRef.current;
      recRef.current = null;
      try {
        r.abort();
      } catch {
        // Ignore
      }
      setDictating(false);
    }
    if (mediaRecRef.current) {
      void stopWhisperRecorder(true);
    } else {
      stopMediaTracks();
      setDictating(false);
    }
  }, [stopMediaTracks, stopWhisperRecorder]);

  const stopDictation = useCallback(() => {
    cancelledRef.current = false;
    activeRef.current = false;
    if (recRef.current) {
      const r = recRef.current;
      recRef.current = null;
      try {
        r.stop();
      } catch {
        // Ignore
      }
      const combined = `${finalBufferRef.current} ${interimRef.current}`.trim();
      finalBufferRef.current = '';
      interimRef.current = '';
      if (combined) onFinalRef.current(combined);
      setDictating(false);
    }
    if (mediaRecRef.current) {
      void stopWhisperRecorder(false);
    }
  }, [stopWhisperRecorder]);

  const startDictation = useCallback(() => {
    cancelledRef.current = false;
    setDictateError(null);
    finalBufferRef.current = '';
    interimRef.current = '';

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || language === 'auto') {
      activeRef.current = true;
      void startWhisperFallback();
      return;
    }

    try {
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = language || 'en-US';
      recRef.current = rec;
      activeRef.current = true;
      setDictating(true);

      rec.onresult = (event) => {
        let nextFinal = '';
        let nextPending = '';
        for (let i = 0; i < event.results.length; i++) {
          const r = event.results[i];
          const text = r[0]?.transcript || '';
          if (r.isFinal) nextFinal += `${text} `;
          else nextPending += `${text} `;
        }
        finalBufferRef.current = nextFinal.trim();
        interimRef.current = nextPending.trim();
        const combined = `${finalBufferRef.current} ${interimRef.current}`.trim();
        if (combined) onInterimRef.current?.(combined);
      };

      rec.onerror = (ev) => {
        const errCode = ev.error || '';
        if (errCode === 'aborted') return;
        recRef.current = null;
        if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
          activeRef.current = false;
          setDictating(false);
          setDictateError('Microphone permission denied. Allow mic access in browser settings.');
          return;
        }
        // Fallback smoothly to Whisper STT on network/no-speech engine issues
        if (errCode === 'network' || errCode === 'audio-capture') {
          void startWhisperFallback();
          return;
        }
        if (errCode === 'no-speech') {
          setDictating(false);
          activeRef.current = false;
        }
      };

      rec.onend = () => {
        if (!recRef.current) return;
        recRef.current = null;
        const combined = `${finalBufferRef.current} ${interimRef.current}`.trim();
        finalBufferRef.current = '';
        interimRef.current = '';
        if (combined) onFinalRef.current(combined);
        activeRef.current = false;
        setDictating(false);
      };

      rec.start();
    } catch {
      recRef.current = null;
      void startWhisperFallback();
    }
  }, [language, startWhisperFallback]);

  const toggleDictation = useCallback(() => {
    if (dictating || activeRef.current) {
      stopDictation();
    } else if (!transcribing) {
      startDictation();
    }
  }, [dictating, startDictation, stopDictation, transcribing]);

  useEffect(() => {
    return () => {
      activeRef.current = false;
      if (recRef.current) {
        try {
          recRef.current.abort();
        } catch {
          // Ignore
        }
        recRef.current = null;
      }
      if (mediaRecRef.current && mediaRecRef.current.state !== 'inactive') {
        try {
          mediaRecRef.current.stop();
        } catch {
          // Ignore
        }
      }
      stopMediaTracks();
    };
  }, [stopMediaTracks]);

  return {
    dictating,
    transcribing,
    dictateError,
    clearDictateError: () => setDictateError(null),
    startDictation,
    toggleDictation,
    stopDictation,
    cancelDictation,
  };
}
