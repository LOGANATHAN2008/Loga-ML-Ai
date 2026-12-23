import React, { useEffect, useRef, useState } from 'react';
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'framer-motion';
import GlassSurface from './GlassSurface';

export interface LiquidDockItem<T extends string = string> {
  id: T;
  label: string;
  icon: (active: boolean) => React.ReactNode;
}

interface LiquidGlassDockProps<T extends string> {
  items: ReadonlyArray<LiquidDockItem<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
  className?: string;
}

/**
 * Interactive iOS-style Liquid Glass segmented pill dock.
 * Supports smooth finger/mouse scrubbing across tabs with optical droplet
 * swell, specular glass rim highlights, rubber-band edge resistance, and snap physics.
 */
export function LiquidGlassDock<T extends string>({
  items,
  value,
  onChange,
  ariaLabel = 'Mobile workspace switcher',
  className = '',
}: LiquidGlassDockProps<T>) {
  const reduce = useReducedMotion();
  const trackRef = useRef<HTMLElement>(null);
  const [segWidth, setSegWidth] = useState(72);
  const [isDragging, setIsDragging] = useState(false);

  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.id === value),
  );

  // Target x offset of the liquid droplet inside the 4px-padded track
  const targetX = useMotionValue(activeIndex * segWidth);
  const springX = useSpring(targetX, {
    stiffness: isDragging ? 720 : 440,
    damping: isDragging ? 42 : 31,
    mass: 0.72,
  });

  const dragMetaRef = useRef<{
    active: boolean;
    pointerId: number;
    startClientX: number;
    startTime: number;
    lastX: number;
    lastTime: number;
    velocityX: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: -1,
    startClientX: 0,
    startTime: 0,
    lastX: 0,
    lastTime: 0,
    velocityX: 0,
    moved: false,
  });

  // Measure track segment width accurately across mobile widths
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const measure = () => {
      const inner = Math.max(160, el.clientWidth - 8);
      setSegWidth(inner / Math.max(1, items.length));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [items.length]);

  // Keep droplet synced to value when not actively scrubbing
  useEffect(() => {
    if (!isDragging) {
      targetX.set(activeIndex * segWidth);
    }
  }, [activeIndex, isDragging, segWidth, targetX]);

  const clampWithRubber = (rawLeft: number) => {
    const maxLeft = Math.max(0, (items.length - 1) * segWidth);
    if (rawLeft < 0) return rawLeft * 0.22;
    if (rawLeft > maxLeft) return maxLeft + (rawLeft - maxLeft) * 0.22;
    return rawLeft;
  };

  const indexFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return activeIndex;
    const rect = el.getBoundingClientRect();
    const rel = clientX - rect.left - 4;
    return Math.max(0, Math.min(items.length - 1, Math.floor(rel / segWidth)));
  };

  const xFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return activeIndex * segWidth;
    const rect = el.getBoundingClientRect();
    // Center the droplet under the pointer
    const centered = clientX - rect.left - 4 - segWidth / 2;
    return clampWithRubber(centered);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    const now = performance.now();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore unsupported capture contexts
    }
    dragMetaRef.current = {
      active: true,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startTime: now,
      lastX: e.clientX,
      lastTime: now,
      velocityX: 0,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const meta = dragMetaRef.current;
    if (!meta.active || meta.pointerId !== e.pointerId) return;

    const now = performance.now();
    const dt = Math.max(1, now - meta.lastTime);
    meta.velocityX = (e.clientX - meta.lastX) / dt;
    meta.lastX = e.clientX;
    meta.lastTime = now;

    if (!meta.moved && Math.abs(e.clientX - meta.startClientX) >= 5) {
      meta.moved = true;
      setIsDragging(true);
    }

    if (meta.moved) {
      const nextX = xFromClientX(e.clientX);
      targetX.set(nextX);

      // Update live hovered tab as finger scrubs across icons
      const maxLeft = Math.max(0, (items.length - 1) * segWidth);
      const clamped = Math.max(0, Math.min(maxLeft, nextX));
      const nearestIdx = Math.max(
        0,
        Math.min(items.length - 1, Math.round(clamped / segWidth)),
      );
      const candidate = items[nearestIdx];
      if (candidate && candidate.id !== value) {
        onChange(candidate.id);
      }
    }
  };

  const finishPointer = (e: React.PointerEvent<HTMLElement>, canceled = false) => {
    const meta = dragMetaRef.current;
    if (!meta.active || meta.pointerId !== e.pointerId) return;
    meta.active = false;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }

    if (!canceled) {
      if (meta.moved) {
        const currentX = xFromClientX(e.clientX);
        const momentumX = currentX + meta.velocityX * 70;
        const maxLeft = Math.max(0, (items.length - 1) * segWidth);
        const clamped = Math.max(0, Math.min(maxLeft, momentumX));
        const snappedIdx = Math.max(
          0,
          Math.min(items.length - 1, Math.round(clamped / segWidth)),
        );
        const picked = items[snappedIdx];
        if (picked && picked.id !== value) {
          onChange(picked.id);
        }
        targetX.set(snappedIdx * segWidth);
      } else {
        const tappedIdx = indexFromClientX(e.clientX);
        const picked = items[tappedIdx];
        if (picked && picked.id !== value) {
          onChange(picked.id);
        }
        targetX.set(tappedIdx * segWidth);
      }
    } else {
      targetX.set(activeIndex * segWidth);
    }

    setIsDragging(false);
  };

  return (
    <GlassSurface
      width="100%"
      height={56}
      borderRadius={40}
      tint="auto"
      tintOpacity={0.74}
      frost={14}
      refraction={1}
      depth={20}
      zoom={1}
      dispersion={0}
      shine={1}
      lightAngle={315}
      shadow={0.5}
      saturation={1.1}
      brightness={1}
      elasticity={0.7}
      followPointer
      className={`mx-auto max-w-[320px] select-none touch-none ${className}`}
    >
      <nav
        ref={trackRef}
        aria-label={ariaLabel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishPointer(e, false)}
        onPointerCancel={(e) => finishPointer(e, true)}
        className="relative flex h-full w-full items-center p-1 select-none touch-none"
      >
        {/* Draggable Optical Liquid Glass Droplet Lens powered by GlassSurface */}
        <motion.div
          aria-hidden="true"
          style={{
            width: `${segWidth}px`,
            x: reduce ? activeIndex * segWidth : springX,
          }}
          animate={
            reduce
              ? undefined
              : {
                  scaleX: isDragging ? 1.12 : 1,
                  scaleY: isDragging ? 1.15 : 1,
                }
          }
          transition={{ type: 'spring', stiffness: 460, damping: 28 }}
          className="pointer-events-none absolute top-1 bottom-1 left-1"
        >
          <GlassSurface
            width="100%"
            height="100%"
            borderRadius={32}
            tint="auto"
            tintOpacity={isDragging ? 0.92 : 0.84}
            frost={10}
            refraction={1.2}
            depth={22}
            dispersion={isDragging ? 0.45 : 0.2}
            shine={1.25}
            lightAngle={315}
            shadow={0.42}
            saturation={1.18}
            elasticity={1}
          />
        </motion.div>

        {items.map((item) => {
          const active = item.id === value;
          return (
            <button
              key={item.id}
              type="button"
              aria-label={item.label}
              aria-current={active ? 'page' : undefined}
              onClick={() => {
                // Keyboard Enter/Space activation or accessibility click
                if (!dragMetaRef.current.moved && item.id !== value) {
                  onChange(item.id);
                }
              }}
              className={`relative z-10 flex h-full flex-1 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 transition-transform duration-150 outline-none ${
                active
                  ? isDragging
                    ? 'scale-[1.12] text-[var(--ember-orange)]'
                    : 'text-[var(--ember-orange)]'
                  : 'text-[#F7EFEA]/55 hover:text-[#F7EFEA]/85'
              }`}
            >
              <span className="pointer-events-none flex items-center justify-center">
                {item.icon(active)}
              </span>
            </button>
          );
        })}
      </nav>
    </GlassSurface>
  );
}
