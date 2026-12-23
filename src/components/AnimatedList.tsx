import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { motion, useReducedMotion } from 'framer-motion';

export interface AnimatedListItemData {
  id?: string;
  title: string;
  description?: string;
  meta?: string;
  groupHeader?: string;
}

export type AnimatedListItem = string | AnimatedListItemData;

export interface AnimatedListProps<T extends AnimatedListItem = AnimatedListItem> {
  items: T[];
  onItemSelect?: (item: T, index: number) => void;
  animation?: 'pop' | 'slide' | 'fade';
  theme?: 'auto' | 'light' | 'dark';
  width?: number | string;
  maxHeight?: number | string;
  radius?: number;
  gap?: number;
  stagger?: number;
  fadeSize?: number;
  frame?: boolean;
  showGradients?: boolean;
  displayScrollbar?: boolean;
  selectOnHover?: boolean;
  enableArrowNavigation?: boolean;
  loop?: boolean;
  animateOnce?: boolean;
  initialSelectedIndex?: number;
  selectedIndex?: number;
  renderItem?: (item: T, index: number, state: { selected: boolean; hovered: boolean }) => ReactNode;
  emptyContent?: ReactNode;
  className?: string;
  fadeBackgroundColor?: string;
}

function toSize(val: number | string | undefined, fallback: string): string {
  if (val === undefined) return fallback;
  return typeof val === 'number' ? `${val}px` : val;
}

const EASE_POP: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function AnimatedList<T extends AnimatedListItem = AnimatedListItem>({
  items,
  onItemSelect,
  animation = 'pop',
  theme = 'auto',
  width,
  maxHeight,
  radius = 14,
  gap = 8,
  stagger = 0.05,
  fadeSize = 56,
  frame = false,
  showGradients = true,
  displayScrollbar = false,
  selectOnHover = true,
  enableArrowNavigation = true,
  loop = false,
  animateOnce: _animateOnce = true,
  initialSelectedIndex = -1,
  selectedIndex: controlledIndex,
  renderItem,
  emptyContent,
  className = '',
  fadeBackgroundColor,
}: AnimatedListProps<T>) {
  const reduceMotion = useReducedMotion();
  const listRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Array<HTMLDivElement | null>>([]);

  const [internalSelected, setInternalSelected] = useState<number>(initialSelectedIndex);
  const [hoveredIdx, setHoveredIdx] = useState<number>(-1);
  const [topFadeOpacity, setTopFadeOpacity] = useState<number>(0);
  const [bottomFadeOpacity, setBottomFadeOpacity] = useState<number>(0);
  const [keyboardNavigating, setKeyboardNavigating] = useState(false);

  const activeIdx = controlledIndex !== undefined ? controlledIndex : internalSelected;

  const [resolvedDark, setResolvedDark] = useState<boolean>(() => {
    if (theme === 'dark') return true;
    if (theme === 'light') return false;
    if (typeof document === 'undefined') return false;
    const t = document.documentElement.getAttribute('data-theme');
    return t === 'dark' || t === 'ember';
  });

  useEffect(() => {
    if (theme !== 'auto') {
      setResolvedDark(theme === 'dark');
    }
  }, [theme]);

  const updateScrollFades = useCallback(() => {
    const el = listRef.current;
    if (!el || !showGradients) {
      setTopFadeOpacity(0);
      setBottomFadeOpacity(0);
      return;
    }
    const { scrollTop, scrollHeight, clientHeight } = el;
    const denom = Math.max(24, fadeSize);
    setTopFadeOpacity(Math.min(1, Math.max(0, scrollTop / denom)));
    const distBottom = scrollHeight - clientHeight - scrollTop;
    setBottomFadeOpacity(distBottom <= 2 ? 0 : Math.min(1, Math.max(0, distBottom / denom)));
  }, [fadeSize, showGradients]);

  useEffect(() => {
    updateScrollFades();
    const el = listRef.current;
    if (!el) return;
    const ro = new ResizeObserver(updateScrollFades);
    ro.observe(el);
    return () => ro.disconnect();
  }, [items.length, updateScrollFades]);

  useEffect(() => {
    if (!keyboardNavigating || activeIdx < 0) return;
    const target = itemRefs.current[activeIdx];
    target?.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
    setKeyboardNavigating(false);
  }, [activeIdx, keyboardNavigating, reduceMotion]);

  const setSelected = useCallback(
    (idx: number) => {
      if (controlledIndex === undefined) {
        setInternalSelected(idx);
      }
    },
    [controlledIndex],
  );

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!enableArrowNavigation || items.length === 0) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (e.key === 'ArrowDown' || (e.key === 'Tab' && !e.shiftKey)) {
      if (e.key === 'Tab') return;
      e.preventDefault();
      setKeyboardNavigating(true);
      const next =
        activeIdx < 0
          ? 0
          : activeIdx + 1 < items.length
            ? activeIdx + 1
            : loop
              ? 0
              : items.length - 1;
      setSelected(next);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setKeyboardNavigating(true);
      const prev =
        activeIdx < 0
          ? items.length - 1
          : activeIdx - 1 >= 0
            ? activeIdx - 1
            : loop
              ? items.length - 1
              : 0;
      setSelected(prev);
    } else if (e.key === 'Enter' && activeIdx >= 0 && items[activeIdx]) {
      e.preventDefault();
      onItemSelect?.(items[activeIdx], activeIdx);
    }
  };

  const fadeBg =
    fadeBackgroundColor ??
    (theme === 'dark'
      ? '#0B1328'
      : theme === 'light'
        ? '#FFFFFF'
        : 'var(--ember-sidebar-bg)');

  const motionVariants = (idx: number) => {
    if (reduceMotion) {
      return {
        initial: { opacity: 1 },
        animate: { opacity: 1 },
        transition: { duration: 0 },
      };
    }
    const delay = Math.min(idx * stagger, 0.24);
    if (animation === 'slide') {
      return {
        initial: { opacity: 0, x: -12 },
        animate: { opacity: 1, x: 0 },
        transition: { duration: 0.22, delay, ease: EASE_POP },
      };
    }
    if (animation === 'fade') {
      return {
        initial: { opacity: 0, y: 6 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.2, delay, ease: EASE_POP },
      };
    }
    return {
      initial: { opacity: 0, scale: 0.96, y: 6 },
      animate: { opacity: 1, scale: 1, y: 0 },
      transition: {
        type: 'spring' as const,
        stiffness: 420,
        damping: 32,
        mass: 0.7,
        delay,
      },
    };
  };

  return (
    <div
      tabIndex={enableArrowNavigation ? 0 : undefined}
      onKeyDown={handleKeyDown}
      style={{
        width: toSize(width, '100%'),
        maxHeight: maxHeight !== undefined ? toSize(maxHeight, 'none') : undefined,
        borderRadius: frame ? `${radius + 6}px` : undefined,
      }}
      className={`relative flex flex-col outline-none ${
        frame
          ? resolvedDark
            ? 'border border-white/[0.1] bg-[#0B1328]/85 p-2 shadow-[0_18px_48px_rgba(0,0,0,0.45)]'
            : 'border border-blue-500/15 bg-white/90 p-2 shadow-[0_16px_42px_rgba(15,45,115,0.1)]'
          : ''
      } ${className}`}
    >
      <div
        ref={listRef}
        onScroll={updateScrollFades}
        style={{
          gap: `${gap}px`,
          maxHeight: maxHeight !== undefined ? toSize(maxHeight, 'none') : undefined,
        }}
        className={`flex flex-1 min-h-0 flex-col overflow-y-auto px-0.5 py-1 ${
          displayScrollbar ? '' : 'no-scrollbar'
        }`}
      >
        {items.length === 0 ? (
          emptyContent ?? null
        ) : (
          items.map((item, idx) => {
            const isObj = typeof item !== 'string';
            const groupHeader = isObj ? item.groupHeader : undefined;
            const key = (isObj && item.id) || `al-${idx}`;
            const isSelected = idx === activeIdx;
            const isHovered = idx === hoveredIdx;
            const animProps = motionVariants(idx);

            return (
              <React.Fragment key={key}>
                {groupHeader && (
                  <div className="px-2.5 pt-2 pb-0.5 text-[10.5px] font-semibold uppercase tracking-[0.09em] text-[var(--ember-text-muted)]">
                    {groupHeader}
                  </div>
                )}

                <motion.div
                  ref={(el) => {
                    itemRefs.current[idx] = el;
                  }}
                  {...animProps}
                  onMouseEnter={() => {
                    setHoveredIdx(idx);
                    if (selectOnHover) setSelected(idx);
                  }}
                  onMouseLeave={() => {
                    setHoveredIdx((curr) => (curr === idx ? -1 : curr));
                  }}
                  style={{ borderRadius: `${radius}px` }}
                  className="shrink-0"
                >
                  {renderItem ? (
                    renderItem(item, idx, { selected: isSelected, hovered: isHovered })
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSelected(idx);
                        onItemSelect?.(item, idx);
                      }}
                      style={{ borderRadius: `${radius}px` }}
                      className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-all ${
                        isSelected
                          ? resolvedDark
                            ? 'bg-sky-500/18 text-white ring-1 ring-sky-400/45'
                            : 'bg-blue-500/12 text-[#0B1736] ring-1 ring-blue-500/35'
                          : resolvedDark
                            ? 'bg-white/[0.04] text-slate-100 hover:bg-white/[0.08]'
                            : 'bg-white text-[#0B1736] ring-1 ring-blue-500/10 hover:bg-blue-50/70'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-medium">
                          {isObj ? item.title : item}
                        </p>
                        {isObj && item.description && (
                          <p
                            className={`mt-0.5 truncate text-[11.5px] ${
                              resolvedDark ? 'text-slate-400' : 'text-slate-500'
                            }`}
                          >
                            {item.description}
                          </p>
                        )}
                      </div>
                      {isObj && item.meta && (
                        <span
                          className={`shrink-0 text-[11px] font-medium ${
                            resolvedDark ? 'text-slate-400' : 'text-slate-500'
                          }`}
                        >
                          {item.meta}
                        </span>
                      )}
                    </button>
                  )}
                </motion.div>
              </React.Fragment>
            );
          })
        )}
      </div>

      {/* Top Scroll Gradient Fade */}
      {showGradients && fadeSize > 0 && (
        <div
          aria-hidden="true"
          style={{
            height: `${fadeSize}px`,
            opacity: topFadeOpacity,
            background: `linear-gradient(to bottom, ${fadeBg} 0%, transparent 100%)`,
          }}
          className="pointer-events-none absolute inset-x-0 top-0 z-10 transition-opacity duration-200"
        />
      )}

      {/* Bottom Scroll Gradient Fade */}
      {showGradients && fadeSize > 0 && (
        <div
          aria-hidden="true"
          style={{
            height: `${fadeSize}px`,
            opacity: bottomFadeOpacity,
            background: `linear-gradient(to top, ${fadeBg} 0%, transparent 100%)`,
          }}
          className="pointer-events-none absolute inset-x-0 bottom-0 z-10 transition-opacity duration-200"
        />
      )}
    </div>
  );
}

export default AnimatedList;
