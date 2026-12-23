import React, { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import DOMPurify from 'dompurify';
import hljs from 'highlight.js';
import { Check, Copy } from 'lucide-react';

const SAFE_URL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

export function sanitizeMarkdownUrl(rawUrl: string, key?: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';

  // Allow safe relative page fragments only for non-image links
  if (key !== 'src' && trimmed.startsWith('#')) {
    return trimmed;
  }

  // Allow safe raster data URIs strictly on image elements (never SVG/HTML)
  if (
    key === 'src' &&
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)
  ) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed, 'https://ember.invalid');
    if (parsed.origin === 'https://ember.invalid' && !/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)) {
      return '';
    }
    if (SAFE_URL_PROTOCOLS.has(parsed.protocol.toLowerCase())) {
      return key === 'src' && parsed.protocol === 'mailto:' ? '' : trimmed;
    }
  } catch {
    return '';
  }

  return '';
}

const STRICT_SANITIZE_SCHEMA = {
  ...defaultSchema,
  protocols: {
    ...defaultSchema.protocols,
    href: ['http', 'https', 'mailto'],
    src: ['http', 'https'],
  },
  attributes: {
    ...defaultSchema.attributes,
    '*': ['className'],
    a: ['href', 'title'],
    img: ['src', 'alt', 'title'],
    code: ['className'],
  },
  strip: ['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'form', 'input', 'textarea', 'button'],
};

interface CodeBlockProps {
  language?: string;
  code: string;
}

const CodeBlock: React.FC<CodeBlockProps> = ({ language, code }) => {
  const [copied, setCopied] = useState(false);

  const sanitizedHighlightedHtml = useMemo(() => {
    let rawHtml = '';
    try {
      rawHtml =
        language && hljs.getLanguage(language)
          ? hljs.highlight(code, { language }).value
          : hljs.highlightAuto(code).value;
    } catch {
      rawHtml = code
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }
    return DOMPurify.sanitize(rawHtml, {
      ALLOWED_TAGS: ['span'],
      ALLOWED_ATTR: ['class'],
    });
  }, [code, language]);

  const handleCopy = async () => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(code);
      ok = true;
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = code;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-[16px] border border-blue-500/20 bg-[#0B142B] text-slate-100 shadow-[0_10px_24px_rgba(11,23,54,0.18)]">
      <div className="flex items-center justify-between border-b border-white/[0.1] bg-slate-900/80 px-3.5 py-2">
        <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-slate-300">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label="Copy code block"
          className="inline-flex min-h-[44px] lg:min-h-[30px] items-center gap-1.5 rounded-full bg-white/[0.1] px-3 lg:px-2.5 py-1 text-[11px] font-medium text-slate-200 transition-colors hover:bg-white/[0.2] hover:text-white"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-sky-400" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="no-scrollbar overflow-x-auto p-4 text-[13.5px] leading-[1.55]">
        <code
          className="hljs tabular-nums"
          dangerouslySetInnerHTML={{ __html: sanitizedHighlightedHtml }}
        />
      </pre>
    </div>
  );
};

interface MarkdownMessageProps {
  content: string;
  isStreaming?: boolean;
}

export const MarkdownMessage: React.FC<MarkdownMessageProps> = React.memo(({
  content,
  isStreaming = false,
}) => {
  const markdownComponents = useMemo(
    () => ({
      pre({ children }: { children?: React.ReactNode }) {
        return <>{children}</>;
      },
      code({
        className,
        children,
        ...props
      }: React.ComponentPropsWithoutRef<'code'>) {
        const match = /language-([\w-]+)/.exec(className || '');
        const rawCode = String(children).replace(/\n$/, '');
        const isBlock = Boolean(match) || rawCode.includes('\n');

        if (isBlock) {
          return <CodeBlock language={match?.[1]} code={rawCode} />;
        }

        return (
          <code
            {...props}
            className="rounded-md bg-[var(--ember-pill-bg)] px-1.5 py-0.5 text-[13.5px] font-medium text-[var(--ember-orange)]"
          >
            {children}
          </code>
        );
      },
      table({ children }: { children?: React.ReactNode }) {
        return (
          <div className="my-3 overflow-x-auto rounded-[14px] border border-[var(--ember-glass-border)] bg-[var(--ember-card-bg)]">
            <table className="w-full border-collapse text-left text-[13.5px]">
              {children}
            </table>
          </div>
        );
      },
      thead({ children }: { children?: React.ReactNode }) {
        return (
          <thead className="border-b border-white/[0.1] bg-white/[0.04]">
            {children}
          </thead>
        );
      },
      th({ children }: { children?: React.ReactNode }) {
        return (
          <th className="px-3 py-2 font-semibold text-[#F7EFEA] whitespace-nowrap">
            {children}
          </th>
        );
      },
      td({ children }: { children?: React.ReactNode }) {
        return (
          <td className="border-t border-white/[0.06] px-3 py-2 text-[#F7EFEA]/85">
            {children}
          </td>
        );
      },
      img({ src, alt }: React.ComponentPropsWithoutRef<'img'>) {
        const safeSrc = sanitizeMarkdownUrl(src || '', 'src');
        if (!safeSrc) {
          return (
            <span className="inline-block rounded-md border border-white/[0.1] bg-white/[0.04] px-2 py-0.5 text-xs text-[#F7EFEA]/55">
              [Blocked unsafe image{alt ? `: ${alt}` : ''}]
            </span>
          );
        }
        return (
          <img
            src={safeSrc}
            alt={alt || ''}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="my-2 max-h-[320px] rounded-[14px] border border-white/[0.12] object-contain"
          />
        );
      },
      a({ href, children }: React.ComponentPropsWithoutRef<'a'>) {
        const safeHref = sanitizeMarkdownUrl(href || '', 'href');
        if (!safeHref) {
          return (
            <span
              title="Unsafe link blocked by Loga ML Ai XSS policy"
              className="rounded bg-white/[0.06] px-1 text-[#F7EFEA]/65 line-through"
            >
              {children}
            </span>
          );
        }
        return (
          <a
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="text-[#F07A00] underline decoration-[#F07A00]/45 underline-offset-2 hover:text-[#FFA447]"
          >
            {children}
          </a>
        );
      },
    }),
    [],
  );

  const normalizedContent = useMemo(() => {
    // Normalize accidental indented or escaped Markdown headings outside fenced code blocks
    const lines = content.split('\n');
    let inFence = false;
    return lines
      .map((line) => {
        if (/^\s*```/.test(line)) {
          inFence = !inFence;
          return line;
        }
        if (inFence) return line;
        return line.replace(/^[ \t]*\\?(#{1,6}[ \t]+\S.*)$/, '$1');
      })
      .join('\n');
  }, [content]);

  return (
    <div className="ember-markdown text-[15.5px] leading-[1.65]">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeSanitize, STRICT_SANITIZE_SCHEMA]]}
        urlTransform={(url, key) => sanitizeMarkdownUrl(url, key)}
        components={markdownComponents}
      >
        {normalizedContent}
      </ReactMarkdown>
      {isStreaming && (
        <span
          aria-hidden="true"
          className="ml-1 inline-block h-3.5 w-1.5 translate-y-[2px] rounded-full bg-[var(--ember-orange)] animate-pulse"
        />
      )}
    </div>
  );
});
