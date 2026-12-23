import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { useReducedMotion } from 'framer-motion';

export type HoldFillDirection = 'right' | 'left' | 'top' | 'bottom';
export type HoldButtonSize = 'sm' | 'md' | 'lg';

export interface HoldButtonProps {
  children: React.ReactNode;
  doneLabel?: React.ReactNode;
  icon?: React.ReactNode;
  doneIcon?: React.ReactNode;
  backgroundColor?: string;
  fillColor?: string;
  textColor?: string;
  fillTextColor?: string;
  borderColor?: string;
  size?: HoldButtonSize;
  radius?: number;
  fillDirection?: HoldFillDirection;
  holdTime?: number;
  releaseTime?: number;
  pressScale?: number;
  wave?: boolean;
  waveAmplitude?: number;
  glow?: boolean;
  resetAfter?: number;
  disabled?: boolean;
  fullWidth?: boolean;
  align?: 'center' | 'start';
  ariaLabel?: string;
  className?: string;
  onHold?: () => void;
}

const SIZE_CLASSES: Record<HoldButtonSize, string> = {
  sm: 'min-h-[38px] px-3.5 py-2 text-[12.5px]',
  md: 'min-h-[44px] px-3.5 py-2 text-[13px]',
  lg: 'min-h-[48px] px-5 py-2.5 text-[14px]',
};

/**
 * Tactile hold-to-confirm button with 60fps liquid wave fill, dual-layer contrast
 * text clipping, spring retraction on early release, keyboard Space/Enter hold
 * accessibility, and strict-CSP compatibility (zero inline <style> injection).
 */
export const HoldButton: React.FC<HoldButtonProps> = ({
  children,
  doneLabel = 'Done',
  icon,
  doneIcon,
  backgroundColor = '#27272a',
  fillColor = '#dc3745',
  textColor = '#f5f5f5',
  fillTextColor = '#ffffff',
  borderColor,
  size = 'md',
  radius = 14,
  fillDirection = 'right',
  holdTime = 2000,
  releaseTime = 200,
  pressScale = 0.97,
  wave = true,
  waveAmplitude = 6,
  glow = true,
  resetAfter = 1200,
  disabled = false,
  fullWidth = false,
  align = 'center',
  ariaLabel,
  className = '',
  onHold,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const clipId = useId();

  const [progress, setProgress] = useState(0);
  const [isHolding, setIsHolding] = useState(false);
  const [isDone, setIsDone] = useState(false);
  const [wavePhase, setWavePhase] = useState(0);

  const progressRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const resetTimerRef = useRef<number | null>(null);
  const holdingRef = useRef(false);
  const doneRef = useRef(false);
  const lastFrameRef = useRef<number>(0);

  const stopRaf = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const clearResetTimer = useCallback(() => {
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
  }, []);

  const triggerConfirm = useCallback(() => {
    stopRaf();
    holdingRef.current = false;
    doneRef.current = true;
    progressRef.current = 1;
    setProgress(1);
    setIsHolding(false);
    setIsDone(true);

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(14);
      }
    } catch {
      // Ignore vibration errors in restricted contexts
    }

    onHold?.();

    clearResetTimer();
    if (resetAfter > 0) {
      resetTimerRef.current = window.setTimeout(() => {
        doneRef.current = false;
        progressRef.current = 0;
        setIsDone(false);
        setProgress(0);
      }, resetAfter);
    }
  }, [clearResetTimer, onHold, resetAfter, stopRaf]);

  const startLoop = useCallback(
    (direction: 'forward' | 'backward') => {
      stopRaf();
      const now0 = performance.now();
      const safeHoldMs = Math.max(120, holdTime);
      const safeReleaseMs = Math.max(60, releaseTime);
      const originTs =
        direction === 'forward'
          ? now0 - progressRef.current * safeHoldMs
          : now0 - (1 - progressRef.current) * safeReleaseMs;
      lastFrameRef.current = now0;

      const tick = (now: number) => {
        const dt = Math.max(1, now - lastFrameRef.current);
        lastFrameRef.current = now;

        if (direction === 'forward') {
          const next = Math.min(1, (now - originTs) / safeHoldMs);
          progressRef.current = next;
          setProgress(next);
          if (wave && !prefersReducedMotion) {
            setWavePhase((prev) => (prev + dt * 0.0085) % (Math.PI * 2));
          }

          if (next >= 1) {
            triggerConfirm();
            return;
          }
          if (holdingRef.current) {
            rafRef.current = requestAnimationFrame(tick);
          }
        } else {
          const next = Math.max(0, 1 - (now - originTs) / safeReleaseMs);
          progressRef.current = next;
          setProgress(next);
          if (wave && !prefersReducedMotion) {
            setWavePhase((prev) => (prev + dt * 0.006) % (Math.PI * 2));
          }

          if (next <= 0) {
            stopRaf();
            return;
          }
          if (!holdingRef.current && !doneRef.current) {
            rafRef.current = requestAnimationFrame(tick);
          }
        }
      };

      rafRef.current = requestAnimationFrame(tick);
    },
    [holdTime, prefersReducedMotion, releaseTime, stopRaf, triggerConfirm, wave],
  );

  const beginHold = useCallback(() => {
    if (disabled || doneRef.current || holdingRef.current) return;
    clearResetTimer();
    holdingRef.current = true;
    setIsHolding(true);
    startLoop('forward');
  }, [clearResetTimer, disabled, startLoop]);

  const cancelHold = useCallback(() => {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    setIsHolding(false);
    if (!doneRef.current) {
      startLoop('backward');
    }
  }, [startLoop]);

  useEffect(() => {
    return () => {
      stopRaf();
      clearResetTimer();
    };
  }, [clearResetTimer, stopRaf]);

  const pct = Math.max(0, Math.min(100, progress * 100));
  const activeWaveAmp =
    wave && !prefersReducedMotion && progress > 0.005 && progress < 0.995 ? waveAmplitude : 0;

  // Build SVG wave polygon in 0..100 normalized viewBox coordinates
  const buildWavePath = (): string => {
    const steps = 12;
    const amp = activeWaveAmp;

    if (fillDirection === 'right') {
      const edgeX = pct;
      let d = `M 0 0 L ${edgeX.toFixed(2)} 0 `;
      for (let i = 0; i <= steps; i++) {
        const y = (i / steps) * 100;
        const offset = Math.sin(wavePhase + i * 0.72) * amp;
        const x = Math.max(0, Math.min(100, edgeX + offset));
        d += `L ${x.toFixed(2)} ${y.toFixed(2)} `;
      }
      d += 'L 0 100 Z';
      return d;
    }

    if (fillDirection === 'left') {
      const edgeX = 100 - pct;
      let d = `M 100 0 L ${edgeX.toFixed(2)} 0 `;
      for (let i = 0; i <= steps; i++) {
        const y = (i / steps) * 100;
        const offset = Math.sin(wavePhase + i * 0.72) * amp;
        const x = Math.max(0, Math.min(100, edgeX - offset));
        d += `L ${x.toFixed(2)} ${y.toFixed(2)} `;
      }
      d += 'L 100 100 Z';
      return d;
    }

    if (fillDirection === 'top') {
      const edgeY = 100 - pct;
      let d = `M 0 100 L 0 ${edgeY.toFixed(2)} `;
      for (let i = 0; i <= steps; i++) {
        const x = (i / steps) * 100;
        const offset = Math.sin(wavePhase + i * 0.72) * amp;
        const y = Math.max(0, Math.min(100, edgeY + offset));
        d += `L ${x.toFixed(2)} ${y.toFixed(2)} `;
      }
      d += 'L 100 100 Z';
      return d;
    }

    // bottom
    const edgeY = pct;
    let d = `M 0 0 L 0 ${edgeY.toFixed(2)} `;
    for (let i = 0; i <= steps; i++) {
      const x = (i / steps) * 100;
      const offset = Math.sin(wavePhase + i * 0.72) * amp;
      const y = Math.max(0, Math.min(100, edgeY + offset));
      d += `L ${x.toFixed(2)} ${y.toFixed(2)} `;
    }
    d += 'L 100 0 Z';
    return d;
  };

  // Sync text contrast clip with leading edge
  const textClipInset =
    fillDirection === 'right'
      ? `inset(0 ${(100 - pct).toFixed(2)}% 0 0)`
      : fillDirection === 'left'
        ? `inset(0 0 0 ${(100 - pct).toFixed(2)}%)`
        : fillDirection === 'top'
          ? `inset(${(100 - pct).toFixed(2)}% 0 0 0)`
          : `inset(0 0 ${(100 - pct).toFixed(2)}% 0)`;

  const scaleFactor = isHolding ? pressScale : 1;
  const glowIntensity = glow && (isHolding || isDone) ? Math.max(0.22, progress) : 0;

  const contentNode = isDone ? (
    <>
      <span className="flex shrink-0 items-center justify-center">
        {doneIcon ?? <Check className="h-4 w-4 shrink-0" strokeWidth={2.4} />}
      </span>
      <span className="truncate font-semibold tracking-[-0.01em]">{doneLabel}</span>
    </>
  ) : (
    <>
      {icon && <span className="flex shrink-0 items-center justify-center">{icon}</span>}
      <span className="truncate font-medium">{children}</span>
    </>
  );

  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={ariaLabel}
      aria-pressed={isHolding || isDone}
      onPointerDown={(e) => {
        if (disabled) return;
        if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore environments without pointer capture
        }
        beginHold();
      }}
      onPointerUp={(e) => {
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore
        }
        cancelHold();
      }}
      onPointerCancel={cancelHold}
      onLostPointerCapture={cancelHold}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault();
          beginHold();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          cancelHold();
        }
      }}
      onBlur={cancelHold}
      onContextMenu={(e) => {
        if (isHolding) e.preventDefault();
      }}
      style={{
        backgroundColor,
        color: textColor,
        borderRadius: `${radius}px`,
        border: `1px solid ${borderColor || (isHolding || isDone ? fillColor : 'rgba(255,255,255,0.1)')}`,
        transform: `scale(${scaleFactor})`,
        boxShadow:
          glowIntensity > 0
            ? `0 0 ${Math.round(14 + glowIntensity * 16)}px color-mix(in srgb, ${fillColor} ${Math.round(28 + glowIntensity * 32)}%, transparent), inset 0 1px 0 rgba(255,255,255,0.1)`
            : 'inset 0 1px 0 rgba(255,255,255,0.06)',
        transition:
          'transform 160ms cubic-bezier(0.22, 1, 0.36, 1), border-color 180ms ease, box-shadow 220ms ease',
        WebkitUserSelect: 'none',
        userSelect: 'none',
        WebkitTouchCallout: 'none',
        touchAction: 'manipulation',
      }}
      className={`relative overflow-hidden ${fullWidth ? 'flex w-full' : 'inline-flex'} ${
        align === 'start' ? 'justify-start' : 'justify-center'
      } items-center gap-2.5 ${SIZE_CLASSES[size]} disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-[#F07A00] focus-visible:outline-offset-2 ${className}`}
    >
      {/* Liquid SVG Wave Fill Layer */}
      <svg
        aria-hidden="true"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <defs>
          <clipPath id={clipId}>
            <path d={buildWavePath()} />
          </clipPath>
        </defs>
        <rect
          x="0"
          y="0"
          width="100"
          height="100"
          fill={fillColor}
          clipPath={`url(#${clipId})`}
        />
      </svg>

      {/* Base Text Layer */}
      <span
        className={`relative z-10 flex min-w-0 items-center gap-2.5 ${
          align === 'start' ? 'justify-start' : 'justify-center'
        }`}
      >
        {contentNode}
      </span>

      {/* High-Contrast Clipped Fill Text Layer */}
      {progress > 0 && (
        <span
          aria-hidden="true"
          style={{
            color: fillTextColor,
            clipPath: textClipInset,
          }}
          className={`pointer-events-none absolute inset-0 z-20 flex ${
            align === 'start' ? 'justify-start' : 'justify-center'
          } items-center gap-2.5 ${SIZE_CLASSES[size]}`}
        >
          {contentNode}
        </span>
      )}
    </button>
  );
};

export default HoldButton;
