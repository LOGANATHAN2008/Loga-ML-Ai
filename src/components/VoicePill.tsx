import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ChevronLeft, Loader2, Mic, Square, X } from 'lucide-react';

export type VoicePillStartSource = 'tap' | 'hold';
export type VoicePillStopReason = 'tap' | 'release' | 'cancel';

export interface VoicePillProps {
  accentColor?: string;
  iconColor?: string;
  background?: string;
  size?: number;
  shape?: 'pill' | 'rounded' | 'circle';
  reach?: number;
  showTime?: boolean;
  waveform?: boolean;
  slideToCancel?: boolean;
  cancelDistance?: number;
  attack?: number;
  release?: number;
  sensitivity?: number;
  floor?: number;
  openDuration?: number;
  pressScale?: number;
  mode?: 'auto' | 'tap' | 'hold';
  holdAfter?: number;
  reactive?: 'simulated' | 'live';
  audioLevel?: number;
  transcribing?: boolean;
  disabled?: boolean;
  active?: boolean;
  ariaLabel?: string;
  onStart?: (meta: { source: VoicePillStartSource }) => void;
  onStop?: (meta: { reason: VoicePillStopReason; duration: number }) => void;
  className?: string;
}

function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const VoicePill: React.FC<VoicePillProps> = ({
  accentColor = '#fafafa',
  iconColor = '#d4d4d8',
  background = '#1c1c1e',
  size = 28,
  shape = 'pill',
  reach = 8,
  showTime = true,
  waveform = true,
  slideToCancel = true,
  cancelDistance = 64,
  attack = 40,
  release = 240,
  sensitivity = 1,
  floor = 0.1,
  openDuration = 200,
  pressScale = 0.95,
  mode = 'auto',
  holdAfter = 300,
  reactive = 'simulated',
  audioLevel = 0,
  transcribing = false,
  disabled = false,
  active: externalActive,
  ariaLabel = 'Dictate voice to text',
  onStart,
  onStop,
  className = '',
}) => {
  const reduceMotion = useReducedMotion();
  const [internalOpen, setInternalOpen] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [sourceMode, setSourceMode] = useState<VoicePillStartSource>('tap');
  const [slideX, setSlideX] = useState(0);
  const [cancelReady, setCancelReady] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [bars, setBars] = useState<number[]>(() => Array.from({ length: 14 }, () => floor));

  const isOpen = internalOpen || Boolean(externalActive);
  const startTsRef = useRef<number>(0);
  const holdTimerRef = useRef<number | null>(null);
  const pointerDownRef = useRef(false);
  const downXRef = useRef(0);
  const enteredHoldRef = useRef(false);
  const smoothedLevelRef = useRef(floor);
  const cancelReadyRef = useRef(false);

  const onStartRef = useRef(onStart);
  const onStopRef = useRef(onStop);
  onStartRef.current = onStart;
  onStopRef.current = onStop;

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  const beginRecording = useCallback((source: VoicePillStartSource) => {
    startTsRef.current = performance.now();
    setElapsedMs(0);
    setSlideX(0);
    setCancelReady(false);
    cancelReadyRef.current = false;
    setSourceMode(source);
    setInternalOpen(true);
    onStartRef.current?.({ source });
  }, []);

  const finishRecording = useCallback(
    (reason: VoicePillStopReason) => {
      clearHoldTimer();
      pointerDownRef.current = false;
      enteredHoldRef.current = false;
      setPressed(false);
      setSlideX(0);
      setCancelReady(false);
      cancelReadyRef.current = false;
      const duration = startTsRef.current > 0 ? Math.round(performance.now() - startTsRef.current) : 0;
      startTsRef.current = 0;
      setInternalOpen(false);
      onStopRef.current?.({ reason, duration });
    },
    [clearHoldTimer],
  );

  useEffect(() => {
    const onWinMove = (ev: PointerEvent) => {
      if (!pointerDownRef.current || !enteredHoldRef.current || !slideToCancel) return;
      const dx = Math.min(0, ev.clientX - downXRef.current);
      const clamped = Math.max(-cancelDistance * 1.35, dx);
      setSlideX(clamped);
      const ready = Math.abs(clamped) >= cancelDistance;
      cancelReadyRef.current = ready;
      setCancelReady(ready);
    };

    const onWinUp = () => {
      if (!pointerDownRef.current) return;
      pointerDownRef.current = false;
      setPressed(false);
      clearHoldTimer();

      if (enteredHoldRef.current) {
        finishRecording(cancelReadyRef.current ? 'cancel' : 'release');
        return;
      }

      if (mode === 'auto' || mode === 'tap') {
        if (internalOpen) {
          finishRecording('tap');
        } else {
          beginRecording('tap');
        }
      }
    };

    const onWinCancel = () => {
      if (!pointerDownRef.current) return;
      clearHoldTimer();
      pointerDownRef.current = false;
      setPressed(false);
      if (enteredHoldRef.current) {
        finishRecording('cancel');
      }
    };

    window.addEventListener('pointermove', onWinMove);
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinCancel);
    return () => {
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', onWinUp);
      window.removeEventListener('pointercancel', onWinCancel);
    };
  }, [beginRecording, cancelDistance, clearHoldTimer, finishRecording, internalOpen, mode, slideToCancel]);

  useEffect(() => {
    if (externalActive === false && internalOpen && !enteredHoldRef.current) {
      // External controller ended (e.g. Web Speech API auto-ended on silence)
      setInternalOpen(false);
      setElapsedMs(0);
      setSlideX(0);
      setCancelReady(false);
    }
  }, [externalActive, internalOpen]);

  // Timer + attack/release reactive waveform loop
  useEffect(() => {
    if (!isOpen) return undefined;
    let raf = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.max(1, now - lastTs);
      lastTs = now;
      if (startTsRef.current > 0) {
        setElapsedMs(now - startTsRef.current);
      }

      const rawTarget =
        reactive === 'live' && audioLevel > 0.02
          ? Math.min(1, Math.max(floor, audioLevel * sensitivity))
          : Math.min(
              1,
              Math.max(
                floor,
                (0.42 +
                  0.28 * Math.sin(now * 0.009) +
                  0.2 * Math.sin(now * 0.021 + 1.1) +
                  0.1 * Math.cos(now * 0.037)) *
                  sensitivity,
              ),
            );

      const tau = rawTarget > smoothedLevelRef.current ? Math.max(10, attack) : Math.max(20, release);
      const alpha = 1 - Math.exp(-dt / tau);
      smoothedLevelRef.current += (rawTarget - smoothedLevelRef.current) * alpha;

      const count = 14;
      const lvl = smoothedLevelRef.current;
      const nextBars = Array.from({ length: count }, (_, idx) => {
        if (reduceMotion) return Math.min(1, Math.max(floor, 0.35 + (idx % 3) * 0.18));
        const envelope = Math.sin(((idx + 0.5) / count) * Math.PI);
        const ripple =
          0.62 +
          0.38 *
            Math.sin(now * 0.014 + idx * 0.85 + Math.cos(now * 0.006 - idx * 0.4));
        return Math.min(1, Math.max(floor, lvl * envelope * ripple + floor * 0.4));
      });
      setBars(nextBars);
      raf = window.requestAnimationFrame(step);
    };

    raf = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(raf);
  }, [attack, audioLevel, floor, isOpen, reactive, reduceMotion, release, sensitivity]);

  useEffect(() => () => clearHoldTimer(), [clearHoldTimer]);

  const onPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (disabled || transcribing || e.button !== 0) return;
    if (isOpen && sourceMode === 'tap') {
      e.preventDefault();
      finishRecording('tap');
      return;
    }
    pointerDownRef.current = true;
    enteredHoldRef.current = false;
    downXRef.current = e.clientX;
    setPressed(true);

    if (mode === 'hold') {
      enteredHoldRef.current = true;
      beginRecording('hold');
      return;
    }

    if (mode === 'auto') {
      clearHoldTimer();
      holdTimerRef.current = window.setTimeout(() => {
        if (!pointerDownRef.current) return;
        enteredHoldRef.current = true;
        beginRecording('hold');
      }, holdAfter);
    }
  };

  const radiusCss =
    shape === 'circle' ? '9999px' : shape === 'pill' ? '9999px' : '12px';

  const openTransitionSec = Math.max(0.12, openDuration / 1000);
  const pillHeight = Math.max(size, 36);

  return (
    <div className={`relative flex items-center ${className}`}>
      {isOpen ? (
        <motion.div
          role="region"
          aria-label="Voice dictation active"
          initial={{ opacity: 0.65, scale: 0.94, x: 8 }}
          animate={{ opacity: 1, scale: 1, x: slideToCancel ? slideX * 0.25 : 0 }}
          exit={{ opacity: 0, scale: 0.94 }}
          transition={
            reduceMotion
              ? { duration: 0.05 }
              : { duration: openTransitionSec, ease: [0.22, 1, 0.36, 1] }
          }
          style={{
            background,
            borderRadius: radiusCss,
            minHeight: `${pillHeight}px`,
            paddingLeft: `${Math.max(8, reach)}px`,
            paddingRight: '5px',
          }}
          className={`inline-flex items-center gap-2 border shadow-[0_8px_24px_rgba(15,23,42,0.18)] backdrop-blur-xl transition-colors ${
            cancelReady
              ? 'border-rose-400/55 ring-1 ring-rose-500/35'
              : 'border-[var(--ember-glass-border)]'
          }`}
        >
          {/* Cancel Button (Tap mode) or Slide-to-cancel hint (Hold mode) */}
          {sourceMode === 'tap' ? (
            <button
              type="button"
              aria-label="Cancel dictation"
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation();
                finishRecording('cancel');
              }}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/[0.12] text-[var(--ember-text)] transition-colors hover:bg-rose-500/20 hover:text-rose-500"
            >
              <X className="h-3.5 w-3.5" strokeWidth={2.2} />
            </button>
          ) : slideToCancel ? (
            <span
              className={`inline-flex items-center gap-0.5 pl-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                cancelReady ? 'text-rose-400' : 'text-[var(--ember-text-muted)]'
              }`}
            >
              <ChevronLeft className="h-3.5 w-3.5 animate-pulse" />
              <span>{cancelReady ? 'Release to cancel' : 'Slide to cancel'}</span>
            </span>
          ) : null}

          {/* Reactive Multi-Bar Waveform */}
          {waveform && (
            <div
              className="flex h-5 items-center gap-[2px] px-0.5"
              aria-hidden="true"
            >
              {bars.map((val, idx) => (
                <span
                  key={idx}
                  style={{
                    backgroundColor: cancelReady ? '#fda4af' : accentColor,
                    height: `${Math.round(4 + val * 14)}px`,
                    opacity: 0.5 + val * 0.5,
                  }}
                  className="w-[2px] rounded-full transition-[height] duration-75"
                />
              ))}
            </div>
          )}

          {/* Elapsed Recording Timer */}
          {showTime && (
            <span
              style={{ color: cancelReady ? '#fda4af' : accentColor }}
              className="min-w-[30px] text-right font-mono text-[11.5px] font-medium tabular-nums"
            >
              {formatDuration(elapsedMs)}
            </span>
          )}

          {/* Stop / Commit Button */}
          <button
            type="button"
            aria-label="Finish and insert speech"
            onMouseDown={(e) => e.preventDefault()}
            onPointerDown={sourceMode === 'hold' ? undefined : onPointerDown}
            onClick={(e) => {
              e.stopPropagation();
              if (sourceMode === 'tap') {
                finishRecording('tap');
              }
            }}
            style={{
              backgroundColor: cancelReady ? 'rgba(244,63,94,0.28)' : accentColor,
              color: cancelReady ? '#fecdd3' : '#ffffff',
              transform: pressed ? `scale(${pressScale})` : undefined,
            }}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full shadow-sm transition-transform hover:brightness-95 active:scale-95"
          >
            <Square className="h-2.5 w-2.5 fill-current" />
          </button>
        </motion.div>
      ) : (
        <button
          type="button"
          disabled={disabled || transcribing}
          aria-label={transcribing ? 'Transcribing speech…' : ariaLabel}
          title={
            transcribing
              ? 'Transcribing speech…'
              : 'Tap to dictate or hold to record (slide left to cancel)'
          }
          onMouseDown={(e) => e.preventDefault()}
          onPointerDown={onPointerDown}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              beginRecording('tap');
            }
          }}
          style={{
            color: transcribing ? 'var(--ember-orange, #2563EB)' : iconColor,
            width: `${Math.max(size, 36)}px`,
            height: `${Math.max(size, 36)}px`,
            borderRadius: radiusCss,
            transform: pressed ? `scale(${pressScale})` : undefined,
          }}
          className={`inline-grid shrink-0 touch-manipulation place-items-center border-0 bg-transparent p-0 outline-none select-none transition-[background-color,color,transform] duration-150 ${
            transcribing
              ? 'cursor-wait bg-white/[0.08]'
              : 'cursor-pointer hover:bg-white/[0.08] hover:text-[var(--ember-text)]'
          }`}
        >
          {transcribing ? (
            <Loader2 className="h-[18px] w-[18px] animate-spin" strokeWidth={2} />
          ) : (
            <Mic className="h-[18px] w-[18px]" strokeWidth={2} />
          )}
        </button>
      )}
    </div>
  );
};

export default VoicePill;
