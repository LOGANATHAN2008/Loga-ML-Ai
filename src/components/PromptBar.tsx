import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import {
  animate,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
} from 'framer-motion';
import {
  Check,
  ChevronDown,
  Command,
  FileCode2,
  FileText,
  Globe,
  Image as ImageIcon,
  Lock,
  Mic,
  Paperclip,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  AttachmentItem,
  AVAILABLE_PLUGINS,
  ChatErrorCode,
  GeminiModelInfo,
  PluginMeta,
  PROMPT_EFFORTS,
  PromptBarCommand,
  PromptBarSendMeta,
  PromptBarSource,
  PromptEffort,
  ProviderId,
} from '../types/ember';
import { AttachmentStrip } from './AttachmentPreview';
import { SnowCapOverlay } from './SnowCapOverlay';
import { PluginBrandIcon } from './settings/PluginsSection';
import { processSelectedFiles } from '../lib/attachments';
import { useInlineDictation } from '../hooks/useInlineDictation';
import { VoicePill } from './VoicePill';

const ARROW_UP = [12, 4, 19, 11, 12.35, 4.35, 12.35, 20, 11.65, 20, 11.65, 4.35, 5, 11];
const SQUARE = [12, 6, 18, 6, 18, 12, 18, 18, 6, 18, 6, 12, 6, 6];
const EASE_IN_OUT: [number, number, number, number] = [0.77, 0, 0.175, 1];
const LINE = 22;
const LIGHT_DURATION = 340;

const VERTEX = `#version 300 es
out vec2 uv;
void main(){
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv;
uniform float time;
uniform float power;
uniform vec3 accent;
out vec4 fragColor;

float grain(vec2 p) {
  return fract(52.982 * fract(dot(p, vec2(0.06711,0.00584))));
}

void main(){
  float t = time * 0.75;
  float x = uv.x;
  float y = uv.y;
  float edge = pow(abs(x * 2.0 - 1.0), 3.0);
  float z = y / (0.27 + edge * 0.5 + power * 0.10);
  float flute = fract(uv.x * 64.0 + y * (2.9 * x - 1.45)) - 0.5;
  float lens = flute / sqrt(0.35 - flute * flute);
  float a = x * 7.0 + 1.25 * sin(x * 3.2 + t) + 0.15 * lens;
  float v = z * 2.3 - a - 0.95 * sin(1.7 * a - t - z) + sin(t) * 2.2;
  float f = 0.5 + 0.5 * cos(v * 2.0);
  float shine = pow(f, 7.0) * (0.4 + 0.3 * cos(a + 1.6 * t));
  float light = 0.23 + f * 0.72 + shine + 0.085 * lens;
  light *= exp(-z * 1.72) * (1.4 + power * 0.84);
  float bloom = smoothstep(0.64, 2.1, light);
  vec3 c = mix(accent * vec3(0.58,0.32,0.9), accent, smoothstep(0.0,0.6,light));
  c = mix(c, vec3(1.0,0.92,0.82), bloom);
  float alpha = (1.0 - exp(-light * 1.35)) * (1.0 - smoothstep(0.18, 0.79, y));
  alpha *= 1.0 - 0.56 * smoothstep(0.055, 0.25, y);
  alpha += (grain(gl_FragCoord.xy)-0.5) * 0.12 * smoothstep(0.0,0.18,alpha);
  fragColor = vec4(c, clamp(alpha,0.0,1.0));
}`;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const pathAt = (a: number[], b: number[], t: number) => {
  let d = '';
  for (let i = 0; i < a.length; i += 2) {
    d += `${i ? 'L' : 'M'}${mix(a[i], b[i], t).toFixed(2)} ${mix(a[i + 1], b[i + 1], t).toFixed(2)}`;
  }
  return `${d}Z`;
};

type Token = { kind: 'at' | 'slash'; query: string; start: number };

const parseToken = (draft: string): Token | null => {
  const m = /(^|\s)([@/])([\w-]*)$/.exec(draft);
  if (!m) return null;
  return {
    kind: m[2] === '@' ? 'at' : 'slash',
    query: m[3].toLowerCase(),
    start: m.index + m[1].length,
  };
};

function VoiceWaveIcon({ className = 'size-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      className={className}
      aria-hidden="true"
    >
      <line x1="4" y1="11.5" x2="4" y2="12.5" />
      <line x1="8" y1="8.2" x2="8" y2="15.8" />
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="16" y1="8.2" x2="16" y2="15.8" />
      <line x1="20" y1="11.5" x2="20" y2="12.5" />
    </svg>
  );
}

interface SendGlyphProps {
  busy: boolean;
  morphDuration: number;
  squash: number;
  tilt: number;
}

function SendGlyph({ busy, morphDuration, squash, tilt }: SendGlyphProps) {
  const reduce = useReducedMotion();
  const svgRef = useRef<SVGSVGElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const dir = useRef(busy ? 1 : -1);
  const t = useMotionValue(busy ? 1 : 0);

  useEffect(() => {
    const target = busy ? 1 : 0;
    dir.current = busy ? 1 : -1;
    if (t.get() === target) return undefined;
    const controls = animate(
      t,
      target,
      reduce ? { duration: 0 } : { duration: morphDuration / 1000, ease: EASE_IN_OUT },
    );
    return () => controls.stop();
  }, [busy, morphDuration, reduce, t]);

  useMotionValueEvent(t, 'change', (v) => {
    pathRef.current?.setAttribute('d', pathAt(ARROW_UP, SQUARE, v));
    const goo = reduce ? 0 : Math.sin(v * Math.PI);
    const sx = 1 - squash * goo;
    if (svgRef.current) {
      svgRef.current.style.transform = goo
        ? `rotate(${dir.current * tilt * goo}deg) scale(${sx}, ${1 / sx})`
        : '';
    }
  });

  return (
    <svg
      ref={svgRef}
      className="block size-5 origin-center"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
    >
      <path ref={pathRef} d={pathAt(ARROW_UP, SQUARE, t.get())} />
    </svg>
  );
}

export const DEFAULT_PROMPT_SOURCES: PromptBarSource[] = [
  {
    key: 'files',
    name: 'Photos & files',
    description: 'Upload from this device',
    attach: true,
  },
  {
    key: 'web',
    name: 'Web search',
    description: 'Live grounded results',
  },
];

export const DEFAULT_PROMPT_COMMANDS: PromptBarCommand[] = [
  {
    key: 'summarize',
    name: '/summarize',
    description: 'Digest the thread so far',
    expandPrompt: 'Summarize the key points, decisions, and next steps from our conversation so far.',
  },
  {
    key: 'explain',
    name: '/explain',
    description: 'A plain-language walkthrough',
    expandPrompt: 'Explain clearly step by step with concrete examples: ',
  },
  {
    key: 'plan',
    name: '/plan',
    description: 'Structured step-by-step plan',
    expandPrompt: 'Create a practical, prioritized action plan for: ',
  },
  {
    key: 'code',
    name: '/code',
    description: 'Clean production implementation',
    expandPrompt: 'Write clean, well-typed production code for: ',
  },
];

export interface PromptBarProps {
  placeholder?: string;
  sources?: PromptBarSource[];
  commands?: PromptBarCommand[];
  models: GeminiModelInfo[];
  selectedModel: GeminiModelInfo | null;
  selectedModelId: string;
  hasVerifiedKey: boolean;
  onSelectModel: (id: string) => void;
  modelsLoading: boolean;
  modelsError: string | null;
  modelsErrorCode?: ChatErrorCode;
  onRetryModels: () => void;
  onOpenApiKeys: () => void;
  efforts?: PromptEffort[];
  effort?: PromptEffort;
  onSelectEffort?: (effort: PromptEffort) => void;
  activeSources?: string[];
  onToggleSource?: (sourceKey: string) => void;
  busy?: boolean;
  voiceAllowed: boolean;
  voiceDisabledReason: string;
  inputLanguage?: string;
  allowFileUploads?: boolean;
  sttProvider?: ProviderId;
  sttApiKey?: string;
  onSend: (text: string, meta: PromptBarSendMeta) => void;
  onStop?: () => void;
  onAttach?: () => void;
  onDictate: () => void;
  background?: string;
  color?: string;
  menuBackground?: string;
  sparkColor?: string;
  sparkBoost?: number;
  width?: number;
  radius?: number;
  maxRows?: number;
  morphDuration?: number;
  squash?: number;
  tilt?: number;
  pressScale?: number;
  autoFocus?: boolean;
  compact?: boolean;
  onRequestExpand?: () => void;
  className?: string;
  /** Compatibility variants passed by HomeScreen / ChatScreen */
  variant?: 'home' | 'chat';
  modelAlign?: 'bottom-left' | 'top-center';
}

export const PromptBar: React.FC<PromptBarProps> = ({
  placeholder = 'Ask anything',
  sources = DEFAULT_PROMPT_SOURCES,
  commands = DEFAULT_PROMPT_COMMANDS,
  models,
  selectedModel,
  selectedModelId,
  hasVerifiedKey,
  onSelectModel,
  modelsLoading,
  modelsError,
  onRetryModels,
  onOpenApiKeys,
  efforts = PROMPT_EFFORTS,
  effort: controlledEffort,
  onSelectEffort,
  activeSources: controlledSources,
  onToggleSource,
  busy = false,
  voiceAllowed,
  voiceDisabledReason,
  inputLanguage = 'en-US',
  allowFileUploads = true,
  sttProvider,
  sttApiKey,
  onSend,
  onStop,
  onAttach,
  onDictate,
  background,
  color,
  menuBackground,
  sparkColor = '#2563EB',
  sparkBoost = 1,
  width = 760,
  radius = 22,
  maxRows = 5,
  morphDuration = 240,
  squash = 0.12,
  tilt = 8,
  pressScale = 0.96,
  autoFocus = false,
  compact = false,
  onRequestExpand,
  className = '',
  variant = 'chat',
}) => {
  const reduce = useReducedMotion();
  const menuId = useId();

  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const glowRef = useRef<HTMLSpanElement>(null);
  const lightRef = useRef<HTMLCanvasElement>(null);
  const charge = useRef(0);
  const rowRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const lastOpen = useRef<string | null>(null);

  const [draft, setDraft] = useState('');
  const [focused, setFocused] = useState(false);
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [voicePillOpen, setVoicePillOpen] = useState(false);
  const dictateBaseRef = useRef('');

  const {
    dictating,
    transcribing,
    dictateError,
    clearDictateError,
    startDictation,
    toggleDictation,
    stopDictation,
    cancelDictation,
  } = useInlineDictation({
    language: inputLanguage,
    sttProvider,
    sttApiKey,
    onInterimTranscript: (spoken) => {
      const base = dictateBaseRef.current.trim();
      setDraft(base ? `${base} ${spoken}` : spoken);
    },
    onFinalTranscript: (spoken) => {
      const base = dictateBaseRef.current.trim();
      const next = base ? `${base} ${spoken}` : spoken;
      dictateBaseRef.current = next;
      setDraft(next);
    },
  });
  const [attachError, setAttachError] = useState<string | null>(null);
  const [acceptFilter, setAcceptFilter] = useState(
    'image/*,application/pdf,.pdf,text/*,.md,.json,.ts,.tsx,.js,.py,.csv',
  );
  const [plusOpen, setPlusOpen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [effortOpen, setEffortOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [active, setActive] = useState(0);
  const [pressed, setPressed] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const [internalEffort, setInternalEffort] = useState<PromptEffort>('Medium');
  const [internalSources, setInternalSources] = useState<string[]>([]);
  const [activeCommandKey, setActiveCommandKey] = useState<string | undefined>(undefined);

  const activeEffort = controlledEffort ?? internalEffort;
  const activeSourceKeys = controlledSources ?? internalSources;

  const effortIndex = Math.max(
    0,
    efforts.indexOf(activeEffort) >= 0
      ? efforts.indexOf(activeEffort)
      : Math.floor((efforts.length - 1) / 2),
  );
  const level = efforts[effortIndex] ?? 'Medium';
  const fraction = effortIndex / Math.max(1, efforts.length - 1);
  const maxed = efforts.length > 1 && effortIndex === efforts.length - 1;

  const [illuminated, setIlluminated] = useState(maxed);
  useEffect(() => {
    if (illuminated === maxed) return;
    if (maxed || reduce) {
      setIlluminated(maxed);
      return;
    }
    const timer = window.setTimeout(() => setIlluminated(false), LIGHT_DURATION);
    return () => window.clearTimeout(timer);
  }, [illuminated, maxed, reduce]);

  const token = dismissed || modelOpen || effortOpen ? null : parseToken(draft);
  const open = plusOpen
    ? 'at'
    : token?.kind === 'at'
      ? 'plugin'
      : token?.kind === 'slash'
        ? 'slash'
        : modelOpen
          ? 'model'
          : effortOpen && efforts.length
            ? 'effort'
            : null;
  const query = plusOpen ? '' : token?.query ?? '';

  const filteredSources = useMemo(
    () =>
      sources.filter(
        (s) => (allowFileUploads || !s.attach) && s.name.toLowerCase().includes(query),
      ),
    [allowFileUploads, query, sources],
  );
  const filteredPlugins = useMemo(
    () =>
      AVAILABLE_PLUGINS.filter(
        (p) =>
          !query ||
          p.name.toLowerCase().includes(query) ||
          p.id.toLowerCase().includes(query),
      ),
    [query],
  );
  const filteredCommands = useMemo(
    () =>
      commands.filter((c) =>
        c.name.replace(/^\//, '').toLowerCase().startsWith(query),
      ),
    [commands, query],
  );

  const rowCount =
    open === 'at'
      ? filteredSources.length
      : open === 'plugin'
        ? filteredPlugins.length
        : open === 'slash'
          ? filteredCommands.length
          : open === 'model'
            ? models.length
            : 0;
  const cursor = Math.min(active, Math.max(0, rowCount - 1));

  const capabilities = selectedModel?.capabilities;
  const imagesAllowed = hasVerifiedKey && Boolean(capabilities?.images);
  const pdfAllowed = hasVerifiedKey && Boolean(capabilities?.pdf);
  const imageDisabledReason = !hasVerifiedKey
    ? 'Verify an API key first to attach images.'
    : capabilities?.reasons.images || 'Selected model does not support images.';
  const pdfDisabledReason = !hasVerifiedKey
    ? 'Verify an API key first to attach PDFs.'
    : capabilities?.reasons.pdf || 'Selected model does not support PDF documents.';

  const canSend = draft.trim().length > 0 || attachments.length > 0;
  const armed = busy || canSend;

  const focusInput = () => inputRef.current?.focus({ preventScroll: true });
  const closeMenus = useCallback(() => {
    setPlusOpen(false);
    setModelOpen(false);
    setEffortOpen(false);
  }, []);

  useEffect(() => {
    if (autoFocus && typeof window !== 'undefined' && window.innerWidth >= 1024) {
      inputRef.current?.focus();
    }
  }, [autoFocus]);

  // Sliding highlight pill (glowRef) inside floating popovers
  useLayoutEffect(() => {
    if (open === 'effort') {
      rootRef.current?.querySelector<HTMLElement>('[role="slider"]')?.focus({ preventScroll: true });
      return;
    }
    const glow = glowRef.current;
    if (!glow || !open) return;
    const row = rowRefs.current[cursor];
    if (!row) {
      glow.style.opacity = '0';
      return;
    }
    const fresh = lastOpen.current !== open;
    lastOpen.current = open;
    if (fresh) glow.style.transition = 'none';
    const menu = row.parentElement;
    if (menu) {
      if (row.offsetTop < menu.scrollTop) menu.scrollTop = row.offsetTop;
      if (row.offsetTop + row.offsetHeight > menu.scrollTop + menu.clientHeight) {
        menu.scrollTop = row.offsetTop + row.offsetHeight - menu.clientHeight;
      }
    }
    glow.style.top = `${row.offsetTop}px`;
    glow.style.height = `${row.offsetHeight}px`;
    glow.style.opacity = '1';
    if (fresh) {
      void glow.offsetHeight;
      glow.style.transition = '';
    }
  }, [open, cursor, filteredSources.length, filteredCommands.length, models.length]);

  useEffect(() => {
    if (!open) lastOpen.current = null;
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e: globalThis.PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        closeMenus();
        setDismissed(true);
      }
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open, closeMenus]);

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = '0px';
    const minPx = variant === 'home' ? 32 : 24;
    const maxPx = Math.max(minPx, LINE * maxRows);
    el.style.height = `${Math.max(minPx, Math.min(el.scrollHeight, maxPx))}px`;
    el.style.overflowY = el.scrollHeight > maxPx ? 'auto' : 'hidden';
  }, [draft, maxRows, variant]);

  // WebGL2 bottom caustic shader when Effort is Max
  useEffect(() => {
    const canvas = lightRef.current;
    if (!canvas || !illuminated) return;
    const gl = canvas.getContext('webgl2', {
      premultipliedAlpha: false,
      antialias: false,
      depth: false,
    });
    if (!gl) return;
    const still = Boolean(reduce) || sparkBoost <= 0;
    let frame = 0;
    let last = 0;
    let t = 0;
    let energy = 0;
    let visible = false;
    let program: WebGLProgram | null = null;
    let timeLoc: WebGLUniformLocation | null = null;
    let powerLoc: WebGLUniformLocation | null = null;
    charge.current = still ? 0 : 1;

    const draw = (now: number) => {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
      last = now;
      charge.current *= Math.exp(-3.2 * dt);
      energy += (charge.current - energy) * (1 - Math.exp(-12 * dt));
      t += dt * (0.52 + energy * 0.82);
      gl.uniform1f(timeLoc, t);
      gl.uniform1f(powerLoc, energy);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!still) frame = requestAnimationFrame(draw);
    };

    const sync = () => {
      cancelAnimationFrame(frame);
      last = 0;
      if (visible && program) draw(performance.now());
    };

    const init = () => {
      const next = gl.createProgram();
      if (!next) return;
      const attach = (type: number, source: string) => {
        const shader = gl.createShader(type);
        if (!shader) return;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(next, shader);
        gl.deleteShader(shader);
      };
      attach(gl.VERTEX_SHADER, VERTEX);
      attach(gl.FRAGMENT_SHADER, FRAGMENT);
      gl.linkProgram(next);
      if (!gl.getProgramParameter(next, gl.LINK_STATUS)) {
        gl.deleteProgram(next);
        return;
      }
      program = next;
      gl.useProgram(program);
      timeLoc = gl.getUniformLocation(program, 'time');
      powerLoc = gl.getUniformLocation(program, 'power');
      const rgb = getComputedStyle(canvas).color.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      const [r, g, b] = rgb ? rgb.slice(1).map(Number) : [240, 122, 0];
      gl.uniform3f(gl.getUniformLocation(program, 'accent'), r / 255, g / 255, b / 255);
      sync();
    };

    const lost = (event: Event) => {
      event.preventDefault();
      cancelAnimationFrame(frame);
      program = null;
    };

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(canvas);
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', init);
    init();
    return () => {
      observer.disconnect();
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', init);
      cancelAnimationFrame(frame);
      gl.useProgram(null);
      gl.deleteProgram(program);
    };
  }, [illuminated, reduce, sparkBoost, sparkColor]);

  const setEffortByIndex = (i: number) => {
    const nextIdx = Math.max(0, Math.min(efforts.length - 1, i));
    const nextEffort = efforts[nextIdx];
    if (!nextEffort) return;
    if (onSelectEffort) onSelectEffort(nextEffort);
    else setInternalEffort(nextEffort);
  };

  const effortFromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const k = (e.clientX - rect.left - 14) / Math.max(1, rect.width - 28);
    const position = efforts.length > 1 ? Math.min(1, Math.max(0, k)) : 0;
    e.currentTarget.style.setProperty('--pb-drag', String(position));
    setEffortByIndex(Math.round(position * (efforts.length - 1)));
  };

  const onEffortKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step =
      e.key === 'ArrowRight' || e.key === 'ArrowUp'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowDown'
          ? -1
          : 0;
    if (step) {
      e.preventDefault();
      setEffortByIndex(effortIndex + step);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setEffortByIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setEffortByIndex(efforts.length - 1);
    } else if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setDismissed(true);
      setEffortOpen(false);
      focusInput();
    }
  };

  const toggleSourceKey = (key: string) => {
    if (onToggleSource) onToggleSource(key);
    else {
      setInternalSources((prev) =>
        prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
      );
    }
  };

  const handleFilesSelected = async (files: FileList) => {
    setAttachError(null);
    if (!allowFileUploads) {
      setAttachError('File uploads are disabled by the admin.');
      return;
    }
    const { items, error } = await processSelectedFiles(
      files,
      attachments.length,
      capabilities ?? {
        images: false,
        pdf: false,
        voice: false,
        thinking: false,
        reasons: {
          images: 'Verify an API key first to attach images.',
          pdf: 'Verify an API key first to attach PDFs.',
        },
      },
    );
    if (items.length > 0) {
      setAttachments((prev) => [...prev, ...items]);
    }
    if (error) {
      setAttachError(error);
    }
  };

  const triggerFilePicker = (accept: string) => {
    onAttach?.();
    const input = fileInputRef.current;
    if (input) {
      input.accept = accept;
      input.value = '';
      input.click();
    }
    setAcceptFilter(accept);
    closeMenus();
  };

  const pickPlugin = (plugin: PluginMeta) => {
    const head = token ? draft.slice(0, token.start) : draft;
    if (plugin.id === 'web-search') {
      toggleSourceKey('web');
    }
    setDraft(`${head}@${plugin.name} `);
    setDismissed(true);
    focusInput();
  };

  const pickSource = (src: PromptBarSource) => {
    const head = token ? draft.slice(0, token.start) : draft;
    if (src.attach) {
      setDraft(head);
      triggerFilePicker(
        imagesAllowed && pdfAllowed
          ? 'image/*,application/pdf,.pdf,text/*,.md,.json,.ts,.tsx,.js,.py,.csv'
          : imagesAllowed
            ? 'image/*,text/*,.md,.json,.ts,.tsx,.js,.py,.csv'
            : pdfAllowed
              ? 'application/pdf,.pdf,text/*,.md,.json,.ts,.tsx,.js,.py,.csv'
              : 'text/*,.md,.json,.ts,.tsx,.js,.py,.csv',
      );
      return;
    }
    if (token?.kind === 'at') {
      setDraft(head);
    }
    toggleSourceKey(src.key);
    setPlusOpen(false);
    setDismissed(false);
    focusInput();
  };

  const pickCommand = (cmd: PromptBarCommand) => {
    const head = token ? draft.slice(0, token.start) : draft;
    setActiveCommandKey(cmd.key);
    setDraft(`${head}${cmd.expandPrompt || `${cmd.name} `}`);
    setPlusOpen(false);
    setDismissed(true);
    focusInput();
  };

  const pickModel = (m: GeminiModelInfo) => {
    onSelectModel(m.id);
    setModelOpen(false);
    focusInput();
  };

  const send = () => {
    if (!canSend || busy) return;
    if (dictating) stopDictation();
    dictateBaseRef.current = '';
    clearDictateError();
    let finalText = draft.trim();
    let commandKey = activeCommandKey;

    if (!finalText && attachments.length > 0) {
      finalText = 'Please analyze the attached file(s).';
    } else {
      const matchedCmd = commands.find(
        (c) =>
          finalText.toLowerCase() === c.name.toLowerCase() ||
          finalText.toLowerCase().startsWith(`${c.name.toLowerCase()} `),
      );
      if (matchedCmd) {
        commandKey = matchedCmd.key;
        if (finalText.toLowerCase() === matchedCmd.name.toLowerCase() && matchedCmd.expandPrompt) {
          finalText = matchedCmd.expandPrompt.trim();
        }
      }
    }

    const outgoingAttachments = attachments.length > 0 ? attachments : undefined;
    setDraft('');
    setAttachments([]);
    setAttachError(null);
    setActiveCommandKey(undefined);
    setDismissed(false);
    closeMenus();

    onSend(finalText, {
      attachments: outgoingAttachments,
      effort: activeEffort,
      activeSources: activeSourceKeys,
      commandKey,
    });
    focusInput();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (open && open !== 'effort' && rowCount > 0) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        setActive((cursor + (e.key === 'ArrowDown' ? 1 : rowCount - 1)) % rowCount);
        return;
      }
      if ((e.key === 'Enter' && !e.shiftKey) || (e.key === 'Tab' && !e.shiftKey)) {
        e.preventDefault();
        if (open === 'at' && filteredSources[cursor]) pickSource(filteredSources[cursor]);
        else if (open === 'plugin' && filteredPlugins[cursor]) pickPlugin(filteredPlugins[cursor]);
        else if (open === 'slash' && filteredCommands[cursor]) pickCommand(filteredCommands[cursor]);
        else if (open === 'model' && models[cursor]) pickModel(models[cursor]);
        return;
      }
    }
    if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        setDismissed(true);
        closeMenus();
      }
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || !armed) return;
    setPressed(true);
  };
  const up = () => setPressed(false);

  const fullModelLabel = modelsLoading
    ? 'Loading models…'
    : selectedModel?.displayName || 'Select model';
  const modelLabel =
    !modelsLoading && fullModelLabel.includes('/')
      ? fullModelLabel.split('/').pop() || fullModelLabel
      : fullModelLabel;
  const activeSourceObjs = sources.filter((s) => !s.attach && activeSourceKeys.includes(s.key));
  const isCompactView =
    Boolean(compact) &&
    !focused &&
    !dictating &&
    !transcribing &&
    !voicePillOpen &&
    draft.trim().length === 0 &&
    attachments.length === 0 &&
    activeSourceObjs.length === 0 &&
    !open;

  return (
    <div
      ref={rootRef}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) {
          closeMenus();
          setDismissed(true);
        }
      }}
      data-compact={isCompactView ? 'true' : 'false'}
      className={`group @container/prompt relative mx-auto [--pb-inner:clamp(4px,calc(var(--pb-radius)-10px),18px)] text-[14px] leading-[22px] [width:min(var(--pb-w),100%)] text-[var(--ember-text)] transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${className}`}
      data-busy={busy ? '' : undefined}
      style={
        {
          ...(background ? { '--pb-bg': background } : {}),
          ...(color ? { '--pb-ink': color } : {}),
          ...(menuBackground ? { '--pb-menu': menuBackground } : {}),
          '--pb-w': isCompactView ? `${Math.min(width, 620)}px` : `${width}px`,
          '--pb-radius': isCompactView ? '28px' : `${radius}px`,
          '--pb-spark': sparkColor,
          '--pb-accent': maxed
            ? `color-mix(in srgb, ${sparkColor} 82%, #ffffff)`
            : color || 'var(--ember-text)',
          '--pb-fade': `${LIGHT_DURATION}ms cubic-bezier(0.32, 0, 0.18, 1)`,
          '--pb-press': pressScale,
        } as CSSProperties
      }
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={acceptFilter}
        onChange={(e) => {
          if (e.target.files?.length) void handleFilesSelected(e.target.files);
          e.target.value = '';
        }}
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
      />

      {/* Floating React Bits Menu Popover */}
      {open ? (
        <div
          key={open}
          id={menuId}
          role={open === 'effort' ? 'dialog' : 'listbox'}
          aria-label={
            open === 'at'
              ? 'Prompt sources and attachments'
              : open === 'plugin'
                ? 'Mention a plugin'
                : open === 'slash'
                  ? 'Slash commands'
                  : open === 'model'
                    ? 'Available AI models'
                    : 'Reasoning effort levels'
          }
          data-kind={open}
          className={`ember-pb-menu ember-pb-pop-anim ember-shadow-deep absolute inset-x-0 bottom-[calc(100%+10px)] z-50 origin-bottom box-border overflow-auto no-scrollbar max-h-[min(42dvh,272px)] rounded-[20px] p-1.5 ${
            open === 'model'
              ? 'right-auto w-[min(340px,100%)] origin-bottom-left'
              : open === 'effort'
                ? 'mx-auto w-[min(276px,100%)] px-3.5 pt-3 pb-1.5'
                : open === 'slash'
                  ? 'w-[min(340px,100%)] origin-bottom-left'
                  : 'w-[min(360px,100%)] origin-bottom-left'
          }`}
        >
          {open === 'effort' ? (
            <>
              <div
                className="ember-pb-title-pop truncate text-center text-[15px] font-[550] leading-[21px] tracking-[-0.02em]"
                style={{ color: 'var(--ember-orange, #2563EB)' }}
              >
                <span key={level}>{level}</span>
              </div>

              <div
                className="group/track relative h-11 mt-1 cursor-pointer outline-none touch-none select-none [-webkit-tap-highlight-color:transparent]"
                role="slider"
                tabIndex={0}
                aria-label="Reasoning effort slider"
                aria-valuemin={0}
                aria-valuemax={efforts.length - 1}
                aria-valuenow={effortIndex}
                aria-valuetext={level}
                style={{ '--pb-position': `var(--pb-drag, ${fraction})` } as CSSProperties}
                onPointerDown={(e) => {
                  if (e.button !== 0 || !e.isPrimary) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  e.currentTarget.focus({ preventScroll: true });
                  effortFromPointer(e);
                }}
                onPointerMove={(e) => {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) effortFromPointer(e);
                }}
                onLostPointerCapture={(e) => e.currentTarget.style.removeProperty('--pb-drag')}
                onKeyDown={onEffortKey}
              >
                <span className="absolute inset-y-2 inset-x-3.5 pointer-events-none before:absolute before:inset-y-0 before:-inset-x-3.5 before:rounded-full before:bg-[var(--ember-pill-bg)] group-focus-visible/track:before:outline group-focus-visible/track:before:outline-1 group-focus-visible/track:before:outline-[var(--ember-orange)]">
                  <span className="absolute inset-y-0 -inset-x-3.5 rounded-full bg-[color-mix(in_srgb,var(--ember-orange)_26%,transparent)] [clip-path:inset(0_calc((1-var(--pb-position))*(100%-28px))_0_0_round_14px)] motion-safe:[transition:clip-path_200ms_cubic-bezier(0.23,1,0.32,1)] group-active/track:transition-none">
                    <span
                      className="ember-pb-tide-fill absolute inset-0 rounded-full transition-opacity duration-300"
                      style={{ opacity: maxed ? 1 : 0 }}
                      data-max={maxed ? 'true' : undefined}
                    />
                  </span>
                  {efforts.map((lbl, i) => (
                    <span
                      key={lbl}
                      className={`absolute top-1/2 size-1 -mt-0.5 -ml-0.5 rounded-full ${
                        i <= effortIndex ? 'bg-[var(--ember-orange)]' : 'bg-[var(--ember-text-muted)]/35'
                      }`}
                      style={{ left: `${(100 * i) / Math.max(1, efforts.length - 1)}%` }}
                    />
                  ))}
                  <span className="absolute top-1/2 [left:calc(100%*var(--pb-position))] size-[22px] -mt-[11px] -ml-[11px] rounded-full border border-[var(--ember-orange)]/35 bg-white shadow-[0_2px_8px_rgba(15,23,42,0.22)] motion-safe:[transition:left_200ms_cubic-bezier(0.23,1,0.32,1)] group-active/track:transition-none" />
                </span>
              </div>

              <div className="mt-0.5 flex justify-between px-1 pb-1">
                {efforts.map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => {
                      setEffortByIndex(efforts.indexOf(lvl));
                      setEffortOpen(false);
                      focusInput();
                    }}
                    className={`rounded-md px-1.5 py-0.5 text-[10.5px] font-medium transition-colors ${
                      lvl === level
                        ? 'text-[#F07A00]'
                        : 'text-[#F7EFEA]/45 hover:text-[#F7EFEA]/80'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="relative">
              {/* Fluid Sliding Glow Highlight */}
              <span
                ref={glowRef}
                className="ember-pb-glow pointer-events-none absolute inset-x-0 rounded-xl bg-white/[0.08] opacity-0"
                aria-hidden="true"
              />

              {open === 'model' && (
                <div className="sticky top-0 z-10 -mx-1.5 -mt-1.5 mb-1 flex items-center justify-between border-b border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] px-3.5 py-2.5">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-[var(--ember-text-muted)]">
                    Your Key&apos;s Models
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        closeMenus();
                        onOpenApiKeys();
                      }}
                      className="rounded-full bg-[color-mix(in_srgb,var(--ember-orange)_14%,transparent)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--ember-orange)] hover:brightness-110"
                    >
                      Keys
                    </button>
                    <button
                      type="button"
                      aria-label="Refresh models"
                      onClick={onRetryModels}
                      className="rounded-full p-1 text-[#F7EFEA]/60 hover:bg-white/[0.1] hover:text-[#F7EFEA]"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${modelsLoading ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                </div>
              )}

              {open === 'at' && (
                <>
                  {filteredSources.map((src, i) => {
                    const isActive = activeSourceKeys.includes(src.key);
                    return (
                      <button
                        key={src.key}
                        ref={(el) => {
                          rowRefs.current[i] = el;
                        }}
                        type="button"
                        role="option"
                        tabIndex={-1}
                        id={`${menuId}-${i}`}
                        aria-selected={i === cursor}
                        onMouseDown={(e) => e.preventDefault()}
                        onPointerMove={(e) => {
                          if (e.pointerType === 'mouse') setActive(i);
                        }}
                        onClick={() => pickSource(src)}
                        className="relative z-[1] flex min-h-[42px] w-full cursor-pointer items-center gap-2.5 rounded-xl bg-transparent px-2.5 py-2 text-left text-inherit outline-none"
                      >
                        <span className="inline-flex w-5 shrink-0 justify-center text-[#F07A00]">
                          {src.attach ? (
                            <Paperclip className="h-4 w-4" strokeWidth={1.85} />
                          ) : (
                            <Globe className="h-4 w-4" strokeWidth={1.85} />
                          )}
                        </span>
                        <span className="shrink-0 text-[13px] font-medium">{src.name}</span>
                        <span className="min-w-0 flex-1 truncate text-[12px] text-[#F7EFEA]/55">
                          {src.description}
                        </span>
                        {isActive && <Check className="h-3.5 w-3.5 shrink-0 text-[#F07A00]" />}
                      </button>
                    );
                  })}

                  {/* Quick photo / PDF / code direct upload tiles */}
                  {plusOpen && allowFileUploads && (
                    <div className="relative z-[1] mt-1 grid grid-cols-3 gap-1 border-t border-white/[0.08] px-1 pt-1.5">
                      <button
                        type="button"
                        disabled={!imagesAllowed}
                        title={!imagesAllowed ? imageDisabledReason : 'Attach image'}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => triggerFilePicker('image/*')}
                        className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-2 text-[11.5px] font-medium transition-colors ${
                          imagesAllowed
                            ? 'bg-white/[0.05] text-[#F7EFEA]/85 hover:bg-white/[0.11]'
                            : 'cursor-not-allowed bg-white/[0.02] text-[#F7EFEA]/35'
                        }`}
                      >
                        {imagesAllowed ? (
                          <ImageIcon className="h-3.5 w-3.5 text-[#F07A00]" />
                        ) : (
                          <Lock className="h-3 w-3" />
                        )}
                        <span>Photo</span>
                      </button>
                      <button
                        type="button"
                        disabled={!pdfAllowed}
                        title={!pdfAllowed ? pdfDisabledReason : 'Attach PDF'}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => triggerFilePicker('application/pdf,.pdf')}
                        className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-2 text-[11.5px] font-medium transition-colors ${
                          pdfAllowed
                            ? 'bg-white/[0.05] text-[#F7EFEA]/85 hover:bg-white/[0.11]'
                            : 'cursor-not-allowed bg-white/[0.02] text-[#F7EFEA]/35'
                        }`}
                      >
                        {pdfAllowed ? (
                          <FileText className="h-3.5 w-3.5 text-[#F07A00]" />
                        ) : (
                          <Lock className="h-3 w-3" />
                        )}
                        <span>PDF</span>
                      </button>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() =>
                          triggerFilePicker('text/*,.md,.json,.ts,.tsx,.js,.py,.csv,.sql,.yaml,.yml')
                        }
                        className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-white/[0.05] px-2 text-[11.5px] font-medium text-[#F7EFEA]/85 transition-colors hover:bg-white/[0.11]"
                      >
                        <FileCode2 className="h-3.5 w-3.5 text-[#F07A00]" />
                        <span>Code</span>
                      </button>
                    </div>
                  )}
                </>
              )}

              {open === 'plugin' &&
                filteredPlugins.map((plugin, i) => (
                  <button
                    key={plugin.id}
                    ref={(el) => {
                      rowRefs.current[i] = el;
                    }}
                    type="button"
                    role="option"
                    tabIndex={-1}
                    aria-selected={i === cursor}
                    data-active={i === cursor || undefined}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => pickPlugin(plugin)}
                    className={`flex min-h-[46px] w-full items-center justify-between gap-3 rounded-[14px] px-3 py-2 text-left transition-colors ${
                      i === cursor
                        ? 'bg-[var(--ember-pill-bg)] text-[var(--ember-text)]'
                        : 'text-[var(--ember-text)] hover:bg-[var(--ember-pill-bg)]/60'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <PluginBrandIcon id={plugin.id} size="xs" />
                      <span className="truncate text-[14.5px] font-semibold tracking-[-0.01em]">
                        {plugin.name}
                      </span>
                    </span>
                    <span className="shrink-0 text-[12.5px] font-medium text-[var(--ember-text-muted)]">
                      Plugin
                    </span>
                  </button>
                ))}

              {open === 'slash' &&
                filteredCommands.map((cmd, i) => (
                  <button
                    key={cmd.key}
                    ref={(el) => {
                      rowRefs.current[i] = el;
                    }}
                    type="button"
                    role="option"
                    tabIndex={-1}
                    id={`${menuId}-${i}`}
                    aria-selected={i === cursor}
                    onMouseDown={(e) => e.preventDefault()}
                    onPointerMove={(e) => {
                      if (e.pointerType === 'mouse') setActive(i);
                    }}
                    onClick={() => pickCommand(cmd)}
                    className="relative z-[1] flex min-h-[40px] w-full cursor-pointer items-center gap-2.5 rounded-xl bg-transparent px-2.5 py-1.5 text-left text-inherit outline-none"
                  >
                    <Command className="h-3.5 w-3.5 shrink-0 text-[#F07A00]" />
                    <span className="shrink-0 text-[13px] font-medium">{cmd.name}</span>
                    <span className="min-w-0 flex-1 truncate text-[12px] text-[#F7EFEA]/55">
                      {cmd.description}
                    </span>
                  </button>
                ))}

              {open === 'model' &&
                (models.length === 0 ? (
                  <div className="relative z-[1] p-3 text-center">
                    <p className="text-[12.5px] text-[#F7EFEA]/70">
                      {modelsError || 'No API key verified yet.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        closeMenus();
                        onOpenApiKeys();
                      }}
                      className="mt-2 rounded-full bg-[#F07A00] px-3 py-1 text-[11.5px] font-medium text-[#050000]"
                    >
                      Verify API Key
                    </button>
                  </div>
                ) : (
                  models.map((m, i) => {
                    const selected = m.id === (selectedModel?.id ?? selectedModelId);
                    return (
                      <button
                        key={m.id}
                        ref={(el) => {
                          rowRefs.current[i] = el;
                        }}
                        type="button"
                        role="option"
                        tabIndex={-1}
                        id={`${menuId}-${i}`}
                        aria-selected={i === cursor}
                        onMouseDown={(e) => e.preventDefault()}
                        onPointerMove={(e) => {
                          if (e.pointerType === 'mouse') setActive(i);
                        }}
                        onClick={() => pickModel(m)}
                        className={`relative z-[1] flex min-h-[46px] w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left text-inherit outline-none transition-colors ${
                          selected
                            ? 'bg-[#F07A00]/14 ring-1 ring-[#F07A00]/30'
                            : 'bg-transparent'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <span className="block truncate text-[13.5px] font-medium leading-snug text-[#F7EFEA]">
                            {m.displayName}
                          </span>
                          <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px] font-medium">
                            <span className="rounded-md bg-white/[0.07] px-1.5 py-0.5 capitalize text-[#F7EFEA]/65">
                              {m.provider}
                            </span>
                            {m.capabilities.images && (
                              <span className="rounded-md bg-white/[0.05] px-1.5 py-0.5 text-[#F7EFEA]/55">
                                Img
                              </span>
                            )}
                            {m.capabilities.pdf && (
                              <span className="rounded-md bg-white/[0.05] px-1.5 py-0.5 text-[#F7EFEA]/55">
                                PDF
                              </span>
                            )}
                            {m.capabilities.voice && (
                              <span className="rounded-md bg-[#F07A00]/14 px-1.5 py-0.5 text-[#F07A00]">
                                Voice
                              </span>
                            )}
                          </div>
                        </div>
                        <Check
                          className={`h-4 w-4 shrink-0 text-[#F07A00] transition-opacity ${
                            selected ? 'opacity-100' : 'opacity-0'
                          }`}
                        />
                      </button>
                    );
                  })
                ))}

              {open !== 'model' && rowCount === 0 && (
                <div className="relative z-[1] flex h-[38px] items-center px-3 text-[12px] text-[#F7EFEA]/55">
                  No matches for &ldquo;{query}&rdquo;
                </div>
              )}
            </div>
          )}
        </div>
      ) : null}

      {/* Main React Bits PromptBar Surface */}
      <div
        role="presentation"
        onDragOver={(e) => {
          e.preventDefault();
          if (!isDragging) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files?.length) void handleFilesSelected(e.dataTransfer.files);
        }}
        onPointerDown={(e) => {
          if (e.target === e.currentTarget || e.target === inputRef.current) closeMenus();
        }}
        onClick={(e) => {
          onRequestExpand?.();
          if (!(e.target as Element).closest('button')) focusInput();
        }}
        style={{
          borderRadius: isCompactView ? '9999px' : `${radius}px`,
          ...(background ? { background } : {}),
          ...(color ? { color } : {}),
        }}
        className={`ember-pb-surface ${
          variant === 'home' ? 'ember-compact-kb-sheet' : ''
        } relative isolate flex cursor-text transition-[padding,gap,border-radius] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isCompactView
            ? 'flex-row items-center gap-1.5 px-2 py-1.5 min-h-[44px]'
            : 'flex-col gap-2 sm:gap-3 px-2.5 sm:px-3 pt-2.5 sm:pt-3 pb-2 sm:pb-2.5'
        } backdrop-blur-[14px] has-[textarea:focus-visible]:outline has-[textarea:focus-visible]:outline-1 has-[textarea:focus-visible]:outline-white/[0.14] has-[textarea:focus-visible]:-outline-offset-1`}
      >
        {/* WebGL2 Max-Effort Caustic Bottom Glow Shader */}
        <SnowCapOverlay compact={isCompactView} />
        <canvas
          ref={lightRef}
          width={896}
          height={200}
          aria-hidden="true"
          style={{
            color: sparkColor,
            opacity: maxed ? 1 : 0,
            transition: `opacity ${LIGHT_DURATION}ms cubic-bezier(0.32, 0, 0.18, 1)`,
          }}
          className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[96px] w-full rounded-[inherit] bg-[linear-gradient(transparent_55%,color-mix(in_srgb,var(--pb-spark,#F07A00)_18%,transparent))]"
        />

        {isDragging && (
          <div className="absolute inset-1 z-30 flex items-center justify-center rounded-[inherit] border-2 border-dashed border-[var(--ember-orange)] bg-[var(--ember-surface-bg)]/94 backdrop-blur-md">
            <span className="text-[13px] font-medium text-[var(--ember-text)]">
              Drop photos, PDFs, or code files here
            </span>
          </div>
        )}

        {/* Active @ Source Chips, Attachments & Dictation Notice */}
        {(attachments.length > 0 || activeSourceObjs.length > 0 || attachError || dictateError) && (
          <div className="space-y-2 px-1">
            {(attachError || dictateError) && (
              <p className="rounded-[12px] border border-rose-500/35 bg-rose-500/12 px-2.5 py-1 text-[11.5px] font-medium text-rose-500">
                {attachError || dictateError}
              </p>
            )}
            {activeSourceObjs.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {activeSourceObjs.map((src) => (
                  <span
                    key={src.key}
                    className="ember-pb-pop-anim inline-flex h-[26px] items-center gap-1.5 rounded-lg bg-[#F07A00]/16 pr-1 pl-2 text-[12px] text-[#F7EFEA] ring-1 ring-[#F07A00]/40"
                  >
                    <Globe className="h-3 w-3 text-[#F07A00]" />
                    <span>{src.name}</span>
                    <button
                      type="button"
                      aria-label={`Disable ${src.name}`}
                      onClick={() => {
                        toggleSourceKey(src.key);
                        focusInput();
                      }}
                      className="inline-grid h-[18px] w-[18px] place-items-center rounded-[5px] text-[#F7EFEA]/65 hover:bg-white/[0.12] hover:text-[#F7EFEA]"
                    >
                      <X className="h-2.5 w-2.5" strokeWidth={2.5} />
                    </button>
                  </span>
                ))}
              </div>
            )}
            {attachments.length > 0 && (
              <AttachmentStrip
                attachments={attachments}
                onRemove={(id) =>
                  setAttachments((prev) => prev.filter((item) => item.id !== id))
                }
              />
            )}
          </div>
        )}

        {isCompactView && (
          <button
            type="button"
            aria-label="Attach files and expand input"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              onRequestExpand?.();
              setPlusOpen(true);
              focusInput();
            }}
            className="inline-grid h-9 w-9 shrink-0 cursor-pointer touch-manipulation place-items-center rounded-full bg-white/[0.08] text-[#F7EFEA]/85 transition-transform hover:bg-white/[0.14] active:scale-95"
          >
            <Plus className="h-[18px] w-[18px]" strokeWidth={2} />
          </button>
        )}

        {/* Textarea */}
        <textarea
          ref={inputRef}
          rows={1}
          value={draft}
          placeholder={
            hasVerifiedKey
              ? placeholder
              : 'Verify an API key in Settings → API Keys to begin'
          }
          aria-label="Prompt"
          aria-autocomplete="list"
          aria-controls={open ? menuId : undefined}
          aria-activedescendant={open && rowCount > 0 ? `${menuId}-${cursor}` : undefined}
          onFocus={() => {
            setFocused(true);
            onRequestExpand?.();
          }}
          onBlur={() => setFocused(false)}
          onChange={(e) => {
            setDraft(e.target.value);
            if (maxed && !reduce && sparkBoost > 0) {
              charge.current = Math.min(1, charge.current + 0.38 * sparkBoost);
            }
            setDismissed(false);
            closeMenus();
            setActive(0);
          }}
          onPaste={(e) => {
            const files = e.clipboardData?.files;
            if (files && files.length > 0) {
              e.preventDefault();
              void handleFilesSelected(files);
            }
          }}
          onKeyDown={onKeyDown}
          className={`no-scrollbar block box-border resize-none border-0 bg-transparent outline-none [overflow-wrap:anywhere] tracking-[-0.015em] leading-[21px] text-inherit placeholder:text-[#F7EFEA]/45 ${
            isCompactView
              ? 'min-w-0 flex-1 px-1.5 py-0 text-[13.5px] max-h-[24px] overflow-hidden'
              : 'w-full px-1.5 py-0 text-[14px] sm:text-[15px]'
          }`}
        />

        {isCompactView && (
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              aria-label={dictating ? 'Stop dictating' : 'Dictate voice to text'}
              title={dictating ? 'Stop dictating' : 'Dictate'}
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation();
                onRequestExpand?.();
                if (!dictating) dictateBaseRef.current = draft;
                clearDictateError();
                toggleDictation();
                focusInput();
              }}
              className="inline-grid h-9 w-9 shrink-0 cursor-pointer touch-manipulation place-items-center rounded-full text-[#F7EFEA]/85 transition-colors hover:bg-white/[0.1] hover:text-[#F7EFEA] active:scale-95"
            >
              <Mic className="h-[18px] w-[18px]" strokeWidth={2} />
            </button>
            <button
              type="button"
              disabled={!armed && !voiceAllowed}
              aria-label={
                busy ? 'Stop generating' : armed ? 'Send message' : 'Open Voice mode'
              }
              title={
                busy
                  ? 'Stop generating'
                  : armed
                    ? 'Send message'
                    : voiceAllowed
                      ? 'Voice mode'
                      : voiceDisabledReason
              }
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation();
                if (busy) {
                  onStop?.();
                } else if (armed) {
                  send();
                } else if (voiceAllowed) {
                  onDictate();
                }
              }}
              style={
                armed
                  ? {
                      background: `linear-gradient(135deg, ${sparkColor} 0%, var(--ember-core, #0EA5E9) 100%)`,
                      boxShadow: `0 0 18px color-mix(in srgb, ${sparkColor} 45%, transparent)`,
                    }
                  : undefined
              }
              className={`inline-grid h-9 w-9 shrink-0 place-items-center rounded-full transition-all ${
                armed
                  ? 'ember-on-accent cursor-pointer text-white hover:brightness-110 active:scale-95'
                  : voiceAllowed
                    ? 'cursor-pointer bg-[var(--ember-pill-bg)] text-[var(--ember-text)] hover:brightness-95 active:scale-95'
                    : 'cursor-not-allowed bg-white/[0.06] text-[var(--ember-text-muted)]'
              }`}
            >
              {armed ? (
                <SendGlyph
                  busy={busy}
                  morphDuration={morphDuration}
                  squash={squash}
                  tilt={tilt}
                />
              ) : (
                <VoiceWaveIcon className="size-[19px]" />
              )}
            </button>
          </div>
        )}

        {/* Bottom Interactive Controls Row (hidden cleanly in compact scroll pill) */}
        {!isCompactView && (
          <div className="flex items-center gap-1 @max-[328px]/prompt:gap-0.5 sm:gap-1.5">
          {/* + Sources Button */}
          <button
            type="button"
            aria-label="Attach files and sources"
            aria-haspopup="listbox"
            aria-expanded={plusOpen}
            data-on={plusOpen ? '' : undefined}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setDismissed(true);
              setModelOpen(false);
              setEffortOpen(false);
              setActive(0);
              setPlusOpen((v) => !v);
              focusInput();
            }}
            className="relative inline-grid h-8 w-8 sm:size-9 shrink-0 cursor-pointer touch-manipulation place-items-center rounded-[var(--pb-inner)] border-0 bg-white/[0.06] p-0 text-[#F7EFEA]/80 outline-none select-none transition-[background-color,color,transform] duration-150 hover:bg-white/[0.1] hover:text-[#F7EFEA] active:scale-[0.94] data-[on]:bg-white/[0.12] data-[on]:text-[#F7EFEA] [&>svg]:transition-transform [&>svg]:duration-200 data-[on]:[&>svg]:rotate-45"
          >
            <Plus className="h-[17px] w-[17px] sm:h-[19px] sm:w-[19px]" strokeWidth={2} />
            {activeSourceKeys.length > 0 && (
              <span
                aria-hidden="true"
                className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#F07A00]"
              />
            )}
          </button>

          {/* Model Picker Pill (hidden smoothly while VoicePill expands on narrow screens) */}
          {!voicePillOpen && (
            <button
              type="button"
              aria-label="Select AI model"
              title={fullModelLabel}
              aria-haspopup="listbox"
              aria-expanded={modelOpen}
              data-on={modelOpen ? '' : undefined}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setDismissed(true);
                setPlusOpen(false);
                setEffortOpen(false);
                const idx = models.findIndex((m) => m.id === (selectedModel?.id ?? selectedModelId));
                setActive(Math.max(0, idx));
                setModelOpen((v) => !v);
                focusInput();
              }}
              className="inline-flex h-8 sm:h-9 min-w-0 max-w-[175px] sm:max-w-[235px] shrink cursor-pointer touch-manipulation items-center gap-1 sm:gap-1.5 rounded-[var(--pb-inner)] border-0 bg-transparent px-1.5 sm:px-2 text-[11.5px] sm:text-[13px] font-medium tracking-[-0.015em] text-[#F7EFEA]/88 outline-none select-none transition-[background-color,color] duration-150 hover:bg-white/[0.08] hover:text-[#F7EFEA] data-[on]:bg-white/[0.1] data-[on]:text-[#F7EFEA] [&>svg]:transition-transform [&>svg]:duration-200 data-[on]:[&>svg]:rotate-180"
            >
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  modelsError || models.length === 0 ? 'bg-rose-500' : 'bg-[var(--ember-orange)]'
                }`}
              />
              <span className="truncate">{modelLabel}</span>
              <ChevronDown className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0 opacity-70" strokeWidth={2} />
            </button>
          )}

          {/* Effort Pill */}
          {!voicePillOpen && efforts.length > 0 && (
            <button
              type="button"
              aria-label="Select reasoning effort"
              aria-description={level}
              aria-haspopup="dialog"
              aria-expanded={effortOpen}
              aria-controls={effortOpen ? menuId : undefined}
              data-on={effortOpen ? '' : undefined}
              data-max={maxed ? '' : undefined}
              onClick={() => {
                setDismissed(true);
                setPlusOpen(false);
                setModelOpen(false);
                setEffortOpen((v) => !v);
                if (effortOpen) focusInput();
              }}
              className="inline-flex h-8 sm:h-9 min-w-0 shrink-0 cursor-pointer touch-manipulation items-center justify-center rounded-[var(--pb-inner)] border-0 bg-transparent px-1.5 sm:px-2 text-[11.5px] sm:text-[13px] font-medium tracking-[-0.015em] outline-none select-none transition-[background-color,color] duration-200 hover:bg-white/[0.08] data-[on]:bg-white/[0.1] data-[max]:text-[var(--ember-orange)]"
              style={{
                color: maxed ? sparkColor : 'var(--ember-text)',
              }}
            >
              <span>{level}</span>
            </button>
          )}

          <span className="flex-auto" />

          {/* Interactive React Bits VoicePill (tap OR hold + slide-to-cancel + live waveform) */}
          <VoicePill
            accentColor="var(--ember-orange, #2563EB)"
            iconColor="var(--ember-text)"
            background="var(--ember-pill-bg)"
            size={28}
            shape="pill"
            reach={8}
            showTime
            waveform
            slideToCancel
            cancelDistance={64}
            attack={40}
            release={240}
            sensitivity={1}
            floor={0.1}
            openDuration={200}
            pressScale={0.95}
            mode="auto"
            holdAfter={300}
            reactive="simulated"
            transcribing={transcribing}
            active={dictating}
            ariaLabel="Dictate to text"
            onStart={() => {
              setVoicePillOpen(true);
              dictateBaseRef.current = draft;
              clearDictateError();
              startDictation();
            }}
            onStop={({ reason }) => {
              setVoicePillOpen(false);
              if (reason === 'cancel') {
                cancelDictation();
                setDraft(dictateBaseRef.current);
              } else {
                stopDictation();
              }
              focusInput();
            }}
          />

          {/* Right Action Tile: Voice Mode Waveform when empty -> Send (↑) / Stop (■) when typing/busy */}
          <button
            type="button"
            disabled={!armed && !voiceAllowed}
            aria-disabled={!armed && !voiceAllowed}
            aria-label={
              busy ? 'Stop generating' : armed ? 'Send message' : 'Open Voice mode'
            }
            title={
              busy
                ? 'Stop generating'
                : armed
                  ? 'Send message'
                  : voiceAllowed
                    ? 'Voice mode'
                    : voiceDisabledReason
            }
            data-armed={armed ? '' : undefined}
            data-pressed={pressed ? '' : undefined}
            onMouseDown={(e) => e.preventDefault()}
            onPointerDown={down}
            onPointerUp={up}
            onPointerCancel={up}
            onPointerLeave={up}
            onClick={() => {
              if (busy) {
                onStop?.();
              } else if (armed) {
                send();
              } else if (voiceAllowed) {
                onDictate();
              }
            }}
            style={
              armed
                ? {
                    background: `linear-gradient(135deg, ${sparkColor} 0%, var(--ember-core, #0EA5E9) 100%)`,
                    boxShadow: `0 0 20px color-mix(in srgb, ${sparkColor} 45%, transparent), inset 0 1px 1px rgba(255,255,255,0.45)`,
                    transform: pressed ? `scale(${pressScale})` : undefined,
                  }
                : {
                    transform: pressed ? `scale(${pressScale})` : undefined,
                  }
            }
            className={`relative inline-grid h-8 w-8 sm:size-9 shrink-0 touch-manipulation place-items-center rounded-[var(--pb-inner)] border-0 p-0 outline-none select-none transition-[background-color,color,transform,box-shadow] duration-200 ${
              armed
                ? 'ember-on-accent cursor-pointer text-white hover:brightness-110'
                : voiceAllowed
                  ? 'cursor-pointer bg-[var(--ember-pill-bg)] text-[var(--ember-text)] hover:brightness-95 active:scale-[0.94]'
                  : 'cursor-not-allowed bg-white/[0.06] text-[var(--ember-text-muted)]'
            }`}
          >
            {armed ? (
              <SendGlyph
                busy={busy}
                morphDuration={morphDuration}
                squash={squash}
                tilt={tilt}
              />
            ) : (
              <VoiceWaveIcon className="size-[19px]" />
            )}
          </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default PromptBar;
