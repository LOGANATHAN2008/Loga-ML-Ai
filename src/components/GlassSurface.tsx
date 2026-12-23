import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'framer-motion';

export interface GlassSurfaceProps {
  children?: ReactNode;
  width?: number | string;
  height?: number | string;
  borderRadius?: number;
  shape?: string;
  tint?: 'auto' | string;
  tintOpacity?: number;
  frost?: number;
  refraction?: number;
  depth?: number;
  zoom?: number;
  dispersion?: number;
  shine?: number;
  lightAngle?: number;
  shadow?: number;
  saturation?: number;
  brightness?: number;
  elasticity?: number;
  followPointer?: boolean;
  className?: string;
  style?: CSSProperties;
  onClick?: React.MouseEventHandler<HTMLDivElement>;
}

function toCssSize(v: number | string | undefined, fallback: string): string {
  if (v === undefined) return fallback;
  return typeof v === 'number' ? `${v}px` : v;
}

/**
 * Hardware-accelerated iOS 26 Liquid Glass surface.
 * Uses pure GPU compositor layers (backdrop blur/saturate, multi-stop bevel rims,
 * directional specular sheen driven by CSS custom properties via rAF with zero React re-renders)
 * so both mobile and desktop stay locked at 60-120fps.
 */
export const GlassSurface: React.FC<GlassSurfaceProps> = ({
  children,
  width,
  height,
  borderRadius = 40,
  shape,
  tint = 'auto',
  tintOpacity = 0.7,
  frost = 10,
  refraction = 1,
  depth = 20,
  zoom = 1,
  dispersion = 0,
  shine = 1,
  lightAngle = 315,
  shadow = 0.5,
  saturation = 1,
  brightness = 1,
  elasticity = 1,
  followPointer = false,
  className = '',
  style,
  onClick,
}) => {
  const reduceMotion = useReducedMotion();
  const hostRef = useRef<HTMLDivElement>(null);
  const sheenRef = useRef<HTMLSpanElement>(null);
  const moveRafRef = useRef<number>(0);

  const [autoDark, setAutoDark] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    const t = document.documentElement.getAttribute('data-theme');
    return t === 'dark' || t === 'ember';
  });

  useEffect(() => {
    if (tint !== 'auto' || typeof document === 'undefined') return;
    const update = () => {
      const t = document.documentElement.getAttribute('data-theme');
      setAutoDark(t === 'dark' || t === 'ember');
    };
    update();
    const obs = new MutationObserver(update);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, [tint]);

  useEffect(() => {
    return () => {
      if (moveRafRef.current) cancelAnimationFrame(moveRafRef.current);
    };
  }, []);

  const elasticX = useMotionValue(0);
  const elasticY = useMotionValue(0);
  const elasticScale = useMotionValue(1);

  const springCfg = useMemo(
    () => ({
      stiffness: 340 + Math.round((elasticity || 1) * 70),
      damping: 24,
      mass: 0.65,
    }),
    [elasticity],
  );
  const tx = useSpring(elasticX, springCfg);
  const ty = useSpring(elasticY, springCfg);
  const sc = useSpring(elasticScale, springCfg);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!followPointer && elasticity <= 0) return;
      const el = hostRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
      const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));

      if (moveRafRef.current) cancelAnimationFrame(moveRafRef.current);
      moveRafRef.current = requestAnimationFrame(() => {
        if (sheenRef.current && followPointer) {
          sheenRef.current.style.setProperty('--gs-px', `${Math.round(nx * 100)}%`);
          sheenRef.current.style.setProperty('--gs-py', `${Math.round(ny * 100)}%`);
          sheenRef.current.style.opacity = '1';
        }
        if (!reduceMotion && elasticity > 0 && followPointer) {
          const pull = 2.8 * Math.min(elasticity, 2);
          elasticX.set((nx - 0.5) * pull);
          elasticY.set((ny - 0.5) * pull);
        }
      });
    },
    [elasticX, elasticY, elasticity, followPointer, reduceMotion],
  );

  const handlePointerLeave = useCallback(() => {
    if (moveRafRef.current) cancelAnimationFrame(moveRafRef.current);
    if (sheenRef.current) sheenRef.current.style.opacity = '0';
    elasticX.set(0);
    elasticY.set(0);
    elasticScale.set(1);
  }, [elasticScale, elasticX, elasticY]);

  const handlePointerDown = useCallback(() => {
    if (!reduceMotion && elasticity > 0) {
      elasticScale.set(Math.max(0.95, 1 - 0.025 * Math.min(elasticity, 1.5)));
    }
  }, [elasticScale, elasticity, reduceMotion]);

  const handlePointerUp = useCallback(() => {
    elasticScale.set(1);
  }, [elasticScale]);

  const tintBg = useMemo(() => {
    const alpha = Math.max(0, Math.min(1, tintOpacity));
    if (tint === 'auto') {
      return autoDark
        ? `linear-gradient(165deg, rgba(24, 40, 82, ${Math.min(0.86, alpha * 0.72)}) 0%, rgba(10, 18, 42, ${Math.min(0.92, alpha * 0.85)}) 100%)`
        : `linear-gradient(165deg, rgba(255, 255, 255, ${Math.min(0.94, alpha * 0.96)}) 0%, rgba(235, 244, 255, ${Math.min(0.9, alpha * 0.86)}) 100%)`;
    }
    return `color-mix(in srgb, ${tint} ${Math.round(alpha * 100)}%, transparent)`;
  }, [autoDark, tint, tintOpacity]);

  const [isNative] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    return document.documentElement.getAttribute('data-native') === 'true';
  });

  const isSvgShaped = Boolean(shape);
  const radiusCss = isSvgShaped ? '0px' : `${borderRadius}px`;
  const effectiveBlur = isNative ? 0 : Math.min(16, Math.max(0, frost));
  const shadowAlpha = Math.max(0, Math.min(1, shadow));
  const bevelStrength = Math.min(1, (refraction * depth) / 28);

  const boxShadowCss = isSvgShaped
    ? undefined
    : autoDark
      ? `0 14px 32px rgba(2, 6, 23, ${(0.42 * shadowAlpha).toFixed(2)}), 0 2px 8px rgba(2, 6, 23, ${(0.24 * shadowAlpha).toFixed(2)}), inset 0 1px 0 rgba(255, 255, 255, ${(0.26 * shine).toFixed(2)}), inset 0 -1px 0 rgba(56, 189, 248, ${(0.18 * bevelStrength).toFixed(2)})`
      : `0 12px 28px rgba(15, 45, 115, ${(0.18 * shadowAlpha).toFixed(2)}), 0 2px 8px rgba(37, 99, 235, ${(0.1 * shadowAlpha).toFixed(2)}), inset 0 1.5px 1px rgba(255, 255, 255, ${(0.95 * Math.min(1, shine)).toFixed(2)}), inset 0 -1px 2px rgba(37, 99, 235, ${(0.16 * bevelStrength).toFixed(2)})`;

  return (
    <motion.div
      ref={hostRef}
      onClick={onClick}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      style={{
        width: toCssSize(width, 'auto'),
        height: toCssSize(height, 'auto'),
        borderRadius: radiusCss,
        x: tx,
        y: ty,
        scale: sc,
        boxShadow: boxShadowCss,
        ...(isSvgShaped
          ? {
              WebkitMaskImage: `url(${shape})`,
              maskImage: `url(${shape})`,
              WebkitMaskSize: 'contain',
              maskSize: 'contain',
              WebkitMaskRepeat: 'no-repeat',
              maskRepeat: 'no-repeat',
              WebkitMaskPosition: 'center',
              maskPosition: 'center',
            }
          : undefined),
        ...style,
      }}
      className={`relative isolate overflow-hidden will-change-transform ${className}`}
    >
      {/* Frosted GPU Backdrop Layer */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          borderRadius: radiusCss,
          background: tintBg,
          backdropFilter:
            effectiveBlur > 0
              ? `blur(${effectiveBlur}px) saturate(${Math.max(0.2, saturation * 1.4)}) brightness(${Math.max(0.3, brightness)})`
              : undefined,
          WebkitBackdropFilter:
            effectiveBlur > 0
              ? `blur(${effectiveBlur}px) saturate(${Math.max(0.2, saturation * 1.4)}) brightness(${Math.max(0.3, brightness)})`
              : undefined,
          transform: zoom !== 1 ? `scale(${zoom})` : undefined,
        }}
      />

      {/* Base Specular Bevel Gloss + Optional Chromatic Fringe */}
      {shine > 0 && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            borderRadius: radiusCss,
            background: `linear-gradient(${lightAngle}deg, rgba(255, 255, 255, ${Math.min(0.55, 0.28 * shine)}) 0%, rgba(255, 255, 255, 0.03) 44%, rgba(37, 99, 235, ${autoDark ? 0.12 : 0.06}) 100%)`,
          }}
        />
      )}

      {/* Pointer-Follow Specular Spot (pure CSS vars, 0 React re-renders) */}
      {followPointer && shine > 0 && (
        <span
          ref={sheenRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200"
          style={{
            borderRadius: radiusCss,
            background: `radial-gradient(110% 100% at var(--gs-px, 50%) var(--gs-py, 30%), rgba(255, 255, 255, ${Math.min(0.58, 0.32 * shine)}) 0%, rgba(147, 197, 253, ${Math.min(0.24, 0.12 * shine)}) 38%, transparent 72%)`,
          }}
        />
      )}

      {/* Specular Rim Light Border */}
      {!isSvgShaped && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            borderRadius: radiusCss,
            padding: '1px',
            background:
              dispersion > 0
                ? `linear-gradient(${lightAngle}deg, rgba(255, 255, 255, 0.96) 0%, rgba(56, 189, 248, 0.62) 45%, rgba(129, 140, 248, 0.42) 72%, rgba(37, 99, 235, 0.22) 100%)`
                : autoDark
                  ? `linear-gradient(${lightAngle}deg, rgba(255, 255, 255, ${Math.min(0.5, 0.34 * shine)}) 0%, rgba(56, 189, 248, 0.2) 45%, rgba(255, 255, 255, 0.08) 100%)`
                  : `linear-gradient(${lightAngle}deg, rgba(255, 255, 255, 0.96) 0%, rgba(147, 197, 253, 0.52) 48%, rgba(37, 99, 235, 0.18) 100%)`,
            WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
            WebkitMaskComposite: 'xor',
            maskComposite: 'exclude',
          }}
        />
      )}

      <div className="relative z-10 flex h-full w-full items-center justify-center">
        {children}
      </div>
    </motion.div>
  );
};

export interface GlassGroupProps extends React.HTMLAttributes<HTMLDivElement> {
  merge?: number;
  children: ReactNode;
}

export const GlassGroup: React.FC<GlassGroupProps> = ({
  merge = 16,
  className = '',
  style,
  children,
  ...rest
}) => {
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const groupFilterId = `glass-group-merge-${rawId}`;
  const blurStd = Math.max(0, merge * 0.45);

  return (
    <div
      {...rest}
      className={`relative ${className}`}
      style={{
        ...(merge > 0 ? { filter: `url(#${groupFilterId})` } : {}),
        ...style,
      }}
    >
      {merge > 0 && (
        <svg
          width="0"
          height="0"
          aria-hidden="true"
          className="pointer-events-none absolute opacity-0"
        >
          <defs>
            <filter id={groupFilterId}>
              <feGaussianBlur in="SourceGraphic" stdDeviation={blurStd} result="blur" />
              <feColorMatrix
                in="blur"
                mode="matrix"
                values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7"
                result="goo"
              />
              <feComposite in="SourceGraphic" in2="goo" operator="atop" />
            </filter>
          </defs>
        </svg>
      )}
      {children}
    </div>
  );
};

export default GlassSurface;
