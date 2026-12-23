import { ClientTimeContext, gatherLiveContext } from './realtime.js';

export type PluginId =
  | 'weather'
  | 'web-search'
  | 'web-reader'
  | 'currency'
  | 'calculator'
  | 'wikipedia'
  | 'units'
  | 'dictionary'
  | 'world-time'
  | 'crypto'
  | 'translator'
  | 'news';

export interface PluginExecutionResult {
  contextBlock: string;
  usedPlugins: Array<{ id: PluginId; label: string; summary: string }>;
}

const CURRENCY_ALIASES: Record<string, string> = {
  usd: 'USD', dollar: 'USD', dollars: 'USD', '$': 'USD',
  inr: 'INR', rupee: 'INR', rupees: 'INR', rs: 'INR', '₹': 'INR',
  eur: 'EUR', euro: 'EUR', euros: 'EUR', '€': 'EUR',
  gbp: 'GBP', pound: 'GBP', pounds: 'GBP', '£': 'GBP',
  jpy: 'JPY', yen: 'JPY', '¥': 'JPY',
  aed: 'AED', dirham: 'AED', dirhams: 'AED',
  sgd: 'SGD',
  myr: 'MYR', ringgit: 'MYR',
  aud: 'AUD',
  cad: 'CAD',
  cny: 'CNY', yuan: 'CNY',
  sar: 'SAR', riyal: 'SAR',
  qar: 'QAR',
  lkr: 'LKR',
  krw: 'KRW', won: 'KRW',
};

function isPrivateOrLocalHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (h === 'localhost' || h === '::1' || h.endsWith('.local')) return true;
  if (/^127\./.test(h) || /^10\./.test(h) || /^169\.254\./.test(h)) return true;
  if (/^192\.168\./.test(h)) return true;
  const m172 = h.match(/^172\.(\d+)\./);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return true;
  return false;
}

function stripHtmlToText(html: string): { title: string; text: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = (titleMatch?.[1] || '')
    .replace(/\s+/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();

  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<(nav|footer|header)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h1|h2|h3|h4|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { title, text: cleaned.slice(0, 8000) };
}

function extractYouTubeVideoId(url: URL): string | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'youtu.be') {
    const id = url.pathname.replace(/^\/+/, '').split('/')[0];
    return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
  }
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
    const v = url.searchParams.get('v');
    if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
    const parts = url.pathname.split('/').filter(Boolean);
    if ((parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') && /^[a-zA-Z0-9_-]{11}$/.test(parts[1] || '')) {
      return parts[1];
    }
  }
  return null;
}

async function runYouTubeReader(videoId: string): Promise<{ block: string; summary: string } | null> {
  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  let title = '';
  let author = '';
  let description = '';
  let transcript = '';

  // 1. Official oEmbed for reliable title & channel
  try {
    const oeRes = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`,
      { signal: AbortSignal.timeout(3500) },
    );
    if (oeRes.ok) {
      const oe = (await oeRes.json()) as { title?: string; author_name?: string };
      title = (oe.title || '').trim();
      author = (oe.author_name || '').trim();
    }
  } catch {
    // ignore
  }

  // 2. Fetch watch HTML for description + captionTracks transcript
  try {
    const pageRes = await fetch(watchUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9,ta;q=0.8',
      },
      signal: AbortSignal.timeout(5000),
    });
    if (pageRes.ok) {
      const html = await pageRes.text();
      const descMatch = html.match(/"shortDescription":"((?:\\.|[^"\\])*)"/);
      if (descMatch?.[1]) {
        try {
          description = JSON.parse(`"${descMatch[1]}"`).slice(0, 2000);
        } catch {
          description = descMatch[1].slice(0, 2000);
        }
      }
      const tracksMatch = html.match(/"captionTracks":(\[[\s\S]*?\])/);
      if (tracksMatch?.[1]) {
        try {
          const tracks = JSON.parse(tracksMatch[1]) as Array<{
            baseUrl?: string;
            languageCode?: string;
          }>;
          const preferred =
            tracks.find((t) => t.languageCode?.startsWith('en')) ||
            tracks.find((t) => t.languageCode?.startsWith('ta')) ||
            tracks[0];
          if (preferred?.baseUrl) {
            const capRes = await fetch(preferred.baseUrl, {
              signal: AbortSignal.timeout(3500),
            });
            if (capRes.ok) {
              const xml = await capRes.text();
              transcript = xml
                .replace(/<[^>]+>/g, ' ')
                .replace(/&amp;/g, '&')
                .replace(/&quot;/g, '"')
                .replace(/&#39;/g, "'")
                .replace(/&lt;/g, '<')
                .replace(/&gt;/g, '>')
                .replace(/\s+/g, ' ')
                .trim()
                .slice(0, 8000);
            }
          }
        } catch {
          // ignore caption parse errors
        }
      }
    }
  } catch {
    // ignore
  }

  if (!title && !description && !transcript) return null;

  return {
    summary: title ? `YouTube: ${title.slice(0, 48)}` : `YouTube: ${videoId}`,
    block: [
      `[PLUGIN: YOUTUBE VIDEO READER — Live data for ${watchUrl}]`,
      ...(title ? [`- Title: **${title}**`] : []),
      ...(author ? [`- Channel: ${author}`] : []),
      ...(description ? [`- Description:\n${description}`] : []),
      ...(transcript
        ? [`- Transcript:\n${transcript}`]
        : [
            '- Note: Auto-captions/transcript were unavailable for this video; summarize accurately using the title and description above, and clearly mention if captions were disabled.',
          ]),
      'IMPORTANT: Summarize the actual YouTube video above (do NOT say "there have been no key points discussed in our conversation").',
    ].join('\n'),
  };
}

async function runWebReaderPlugin(text: string): Promise<{ block: string; summary: string } | null> {
  const urlMatch = text.match(/https?:\/\/[^\s<>"')]+/i);
  if (!urlMatch) return null;
  let parsed: URL;
  try {
    parsed = new URL(urlMatch[0]);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  if (isPrivateOrLocalHost(parsed.hostname)) return null;

  const ytId = extractYouTubeVideoId(parsed);
  if (ytId) {
    return await runYouTubeReader(ytId);
  }

  try {
    const res = await fetch(parsed.toString(), {
      headers: {
        'User-Agent': 'LogaMLAi-Plugin/1.0 (+https://localhost)',
        Accept: 'text/html,text/plain;q=0.9',
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const ctype = (res.headers.get('content-type') || '').toLowerCase();
    if (!ctype.includes('text/html') && !ctype.includes('text/plain')) return null;
    const raw = await res.text();
    const { title, text: extracted } = ctype.includes('text/html')
      ? stripHtmlToText(raw)
      : { title: parsed.hostname, text: raw.slice(0, 8000) };
    if (!extracted || extracted.length < 30) return null;

    return {
      summary: title ? `Read "${title.slice(0, 48)}"` : `Read ${parsed.hostname}`,
      block: [
        `[PLUGIN: WEB READER — Live content fetched from ${parsed.toString()}]`,
        ...(title ? [`Title: ${title}`] : []),
        extracted,
      ].join('\n'),
    };
  } catch {
    return null;
  }
}

function normalizeCurrency(raw: string): string | null {
  const key = raw.trim().toLowerCase();
  return CURRENCY_ALIASES[key] || (/^[A-Z]{3}$/.test(raw.trim()) ? raw.trim() : null);
}

async function runCurrencyPlugin(text: string): Promise<{ block: string; summary: string } | null> {
  const match = text.match(
    /(\d+(?:[.,]\d+)?)\s*(usd|dollars?|\$|inr|rupees?|rs\.?|₹|eur|euros?|€|gbp|pounds?|£|jpy|yen|¥|aed|dirhams?|sgd|myr|ringgit|aud|cad|cny|yuan|sar|riyal|qar|lkr|krw|won)\s+(?:to|in|into|=)\s+(usd|dollars?|inr|rupees?|rs\.?|eur|euros?|gbp|pounds?|jpy|yen|aed|dirhams?|sgd|myr|ringgit|aud|cad|cny|yuan|sar|riyal|qar|lkr|krw|won)/i,
  );
  if (!match) return null;

  const amount = Number(match[1].replace(/,/g, ''));
  const from = normalizeCurrency(match[2].replace(/\.$/, ''));
  const to = normalizeCurrency(match[3].replace(/\.$/, ''));
  if (!Number.isFinite(amount) || !from || !to || from === to) return null;

  try {
    const res = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(from)}`, {
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      result?: string;
      rates?: Record<string, number>;
      time_last_update_utc?: string;
    };
    const rate = data.rates?.[to];
    if (typeof rate !== 'number' || !Number.isFinite(rate)) return null;
    const converted = amount * rate;
    const formatted = converted.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return {
      summary: `${amount} ${from} = ${formatted} ${to}`,
      block: [
        `[PLUGIN: LIVE CURRENCY CONVERTER]`,
        `- Conversion: **${amount.toLocaleString('en-US')} ${from} = ${formatted} ${to}**`,
        `- Live exchange rate: 1 ${from} = ${rate.toFixed(4)} ${to}`,
        ...(data.time_last_update_utc ? [`- Rate updated: ${data.time_last_update_utc}`] : []),
        'Answer clearly with this exact live converted value.',
      ].join('\n'),
    };
  } catch {
    return null;
  }
}

/**
 * Safe recursive-descent arithmetic evaluator (no eval / new Function).
 * Supports +, -, *, /, ^, parentheses, decimals, and unary minus.
 */
function safeEvaluateMath(expr: string): number | null {
  const s = expr.replace(/\s+/g, '');
  if (!s || !/^[0-9+\-*/().^]+$/.test(s)) return null;
  let pos = 0;

  const parseExpr = (): number => {
    let val = parseTerm();
    while (pos < s.length && (s[pos] === '+' || s[pos] === '-')) {
      const op = s[pos++];
      const rhs = parseTerm();
      val = op === '+' ? val + rhs : val - rhs;
    }
    return val;
  };

  const parseTerm = (): number => {
    let val = parsePower();
    while (pos < s.length && (s[pos] === '*' || s[pos] === '/')) {
      const op = s[pos++];
      const rhs = parsePower();
      if (op === '/') {
        if (rhs === 0) return Number.NaN;
        val /= rhs;
      } else {
        val *= rhs;
      }
    }
    return val;
  };

  const parsePower = (): number => {
    let val = parseUnary();
    if (pos < s.length && s[pos] === '^') {
      pos++;
      const rhs = parsePower();
      val = Math.pow(val, rhs);
    }
    return val;
  };

  const parseUnary = (): number => {
    if (s[pos] === '-') {
      pos++;
      return -parseUnary();
    }
    if (s[pos] === '+') {
      pos++;
      return parseUnary();
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    if (s[pos] === '(') {
      pos++;
      const val = parseExpr();
      if (s[pos] !== ')') return Number.NaN;
      pos++;
      return val;
    }
    const start = pos;
    while (pos < s.length && /[0-9.]/.test(s[pos])) pos++;
    if (start === pos) return Number.NaN;
    return Number(s.slice(start, pos));
  };

  const result = parseExpr();
  if (pos !== s.length || !Number.isFinite(result)) return null;
  return result;
}

function runCalculatorPlugin(text: string): { block: string; summary: string } | null {
  const clean = text.trim();
  // Percentage pattern: "15% of 4500"
  const pct = clean.match(/(\d+(?:[.,]\d+)?)\s*%\s+of\s+(\d+(?:[.,]\d+)?)/i);
  if (pct) {
    const p = Number(pct[1].replace(/,/g, ''));
    const base = Number(pct[2].replace(/,/g, ''));
    if (Number.isFinite(p) && Number.isFinite(base)) {
      const val = (p / 100) * base;
      const formatted = Number.isInteger(val) ? String(val) : val.toFixed(6).replace(/\.?0+$/, '');
      return {
        summary: `${p}% of ${base} = ${formatted}`,
        block: `[PLUGIN: EXACT CALCULATOR]\n- Expression: ${p}% of ${base}\n- Exact verified result: **${formatted}**`,
      };
    }
  }

  // Standard arithmetic expression inside prompt
  const normalized = clean
    .replace(/[×xX]/g, '*')
    .replace(/÷/g, '/')
    .replace(/^(?:what\s+is|calculate|compute|solve|eval(?:uate)?)\s+/i, '')
    .replace(/\s*\?+\s*$/, '')
    .trim();

  if (!/[\d)]/.test(normalized) || !/[+\-*/^]/.test(normalized)) return null;
  if (!/^[\d\s+\-*/().^]+$/.test(normalized)) return null;
  const val = safeEvaluateMath(normalized);
  if (val === null) return null;
  const formatted = Number.isInteger(val) ? String(val) : val.toFixed(6).replace(/\.?0+$/, '');
  return {
    summary: `${normalized} = ${formatted}`,
    block: `[PLUGIN: EXACT CALCULATOR]\n- Expression: \`${normalized}\`\n- Exact verified result: **${formatted}**`,
  };
}

async function runWikipediaPlugin(text: string): Promise<{ block: string; summary: string } | null> {
  const wikiMatch = text.match(
    /^(?:wiki(?:pedia)?|tell me about|who is|who was|what is|explain)\s+(?:a |an |the )?([a-zA-Z0-9\s.'-]{2,60}?)\??$/i,
  );
  if (!wikiMatch) return null;
  const topic = wikiMatch[1].trim();
  // Skip creator / time / weather / math questions
  if (/^(you|your|loga|loganathan|time|date|day|weather|temperature|temp|my name)/i.test(topic)) {
    return null;
  }
  try {
    const res = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topic.replace(/\s+/g, '_'))}`,
      {
        headers: { 'User-Agent': 'LogaMLAi-Plugin/1.0' },
        signal: AbortSignal.timeout(3500),
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      title?: string;
      description?: string;
      extract?: string;
      content_urls?: { desktop?: { page?: string } };
      type?: string;
    };
    if (data.type === 'disambiguation' || !data.extract) return null;
    const url = data.content_urls?.desktop?.page || '';
    return {
      summary: `Wikipedia: ${data.title || topic}`,
      block: [
        `[PLUGIN: WIKIPEDIA SUMMARY]`,
        `- Topic: **${data.title || topic}**${data.description ? ` — ${data.description}` : ''}`,
        `- Summary: ${data.extract}`,
        ...(url ? [`- Source: ${url}`] : []),
      ].join('\n'),
    };
  } catch {
    return null;
  }
}

function runUnitConverterPlugin(text: string): { block: string; summary: string } | null {
  const m = text.match(
    /(-?\d+(?:[.,]\d+)?)\s*(km|kilometers?|mi|miles?|m|meters?|cm|centimeters?|mm|in|inch|inches|ft|feet|kg|kilograms?|g|grams?|lb|lbs|pounds?|oz|ounces?|c|celsius|f|fahrenheit|gb|gigabytes?|mb|megabytes?|tb|terabytes?|kb|kilobytes?)\s+(?:to|in|into|=)\s+(km|kilometers?|mi|miles?|m|meters?|cm|centimeters?|mm|in|inch|inches|ft|feet|kg|kilograms?|g|grams?|lb|lbs|pounds?|oz|ounces?|c|celsius|f|fahrenheit|gb|gigabytes?|mb|megabytes?|tb|terabytes?|kb|kilobytes?)\b/i,
  );
  if (!m) return null;
  const val = Number(m[1].replace(/,/g, ''));
  if (!Number.isFinite(val)) return null;
  const norm = (u: string) => {
    const k = u.toLowerCase();
    if (/^(km|kilometer)/.test(k)) return 'km';
    if (/^(mi|mile)/.test(k)) return 'mi';
    if (/^(cm|centimeter)/.test(k)) return 'cm';
    if (/^(mm)/.test(k)) return 'mm';
    if (/^(m|meter)/.test(k)) return 'm';
    if (/^(in|inch)/.test(k)) return 'in';
    if (/^(ft|feet)/.test(k)) return 'ft';
    if (/^(kg|kilogram)/.test(k)) return 'kg';
    if (/^(g|gram)/.test(k)) return 'g';
    if (/^(lb|pound)/.test(k)) return 'lb';
    if (/^(oz|ounce)/.test(k)) return 'oz';
    if (/^(c|celsius)/.test(k)) return 'c';
    if (/^(f|fahrenheit)/.test(k)) return 'f';
    if (/^(tb|terabyte)/.test(k)) return 'tb';
    if (/^(gb|gigabyte)/.test(k)) return 'gb';
    if (/^(mb|megabyte)/.test(k)) return 'mb';
    if (/^(kb|kilobyte)/.test(k)) return 'kb';
    return k;
  };
  const from = norm(m[2]);
  const to = norm(m[3]);
  if (from === to) return null;

  let out: number | null = null;
  if (from === 'c' && to === 'f') out = (val * 9) / 5 + 32;
  else if (from === 'f' && to === 'c') out = ((val - 32) * 5) / 9;
  else {
    const lengthToM: Record<string, number> = { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, mi: 1609.344 };
    const weightToG: Record<string, number> = { g: 1, kg: 1000, oz: 28.349523125, lb: 453.59237 };
    const dataToKB: Record<string, number> = { kb: 1, mb: 1024, gb: 1024 ** 2, tb: 1024 ** 3 };
    if (lengthToM[from] && lengthToM[to]) out = (val * lengthToM[from]) / lengthToM[to];
    else if (weightToG[from] && weightToG[to]) out = (val * weightToG[from]) / weightToG[to];
    else if (dataToKB[from] && dataToKB[to]) out = (val * dataToKB[from]) / dataToKB[to];
  }
  if (out === null || !Number.isFinite(out)) return null;
  const formatted = Number.isInteger(out) ? String(out) : out.toFixed(4).replace(/\.?0+$/, '');
  return {
    summary: `${val} ${from} = ${formatted} ${to}`,
    block: `[PLUGIN: EXACT UNIT CONVERTER]\n- Conversion: **${val} ${from} = ${formatted} ${to}**\nAnswer clearly with this exact value.`,
  };
}

async function runDictionaryPlugin(text: string): Promise<{ block: string; summary: string } | null> {
  const m = text.match(/^(?:define|meaning of|definition of)\s+([a-zA-Z-]{2,32})\??$/i);
  if (!m) return null;
  const word = m[1].trim().toLowerCase();
  try {
    const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, {
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{
      word?: string;
      phonetic?: string;
      meanings?: Array<{ partOfSpeech?: string; definitions?: Array<{ definition?: string; example?: string }> }>;
    }>;
    const entry = data?.[0];
    if (!entry?.meanings?.length) return null;
    const lines = [`[PLUGIN: DICTIONARY — "${entry.word || word}"]${entry.phonetic ? ` (${entry.phonetic})` : ''}`];
    for (const mg of entry.meanings.slice(0, 3)) {
      const def = mg.definitions?.[0];
      if (def?.definition) {
        lines.push(`- **${mg.partOfSpeech || 'meaning'}**: ${def.definition}${def.example ? ` — _"${def.example}"_` : ''}`);
      }
    }
    return { summary: `Defined "${entry.word || word}"`, block: lines.join('\n') };
  } catch {
    return null;
  }
}

async function runCryptoPlugin(text: string): Promise<{ block: string; summary: string } | null> {
  if (!/(price|rate|value|worth|cost|how much)/i.test(text)) return null;
  const coinMap: Record<string, { id: string; label: string }> = {
    bitcoin: { id: 'bitcoin', label: 'Bitcoin (BTC)' },
    btc: { id: 'bitcoin', label: 'Bitcoin (BTC)' },
    ethereum: { id: 'ethereum', label: 'Ethereum (ETH)' },
    eth: { id: 'ethereum', label: 'Ethereum (ETH)' },
    solana: { id: 'solana', label: 'Solana (SOL)' },
    sol: { id: 'solana', label: 'Solana (SOL)' },
    dogecoin: { id: 'dogecoin', label: 'Dogecoin (DOGE)' },
    doge: { id: 'dogecoin', label: 'Dogecoin (DOGE)' },
  };
  let found: { id: string; label: string } | null = null;
  for (const [k, v] of Object.entries(coinMap)) {
    if (new RegExp(`\\b${k}\\b`, 'i').test(text)) {
      found = v;
      break;
    }
  }
  if (!found) return null;
  try {
    const res = await fetch(
      `https://api.coingecko.com/api/v3/simple/price?ids=${found.id}&vs_currencies=usd,inr&include_24hr_change=true`,
      { signal: AbortSignal.timeout(3500) },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as Record<string, { usd?: number; inr?: number; usd_24h_change?: number }>;
    const row = data[found.id];
    if (!row || (row.usd === undefined && row.inr === undefined)) return null;
    return {
      summary: `${found.label}: $${row.usd?.toLocaleString('en-US')}`,
      block: [
        `[PLUGIN: LIVE CRYPTO PRICES — ${found.label}]`,
        ...(row.usd !== undefined ? [`- USD: **$${row.usd.toLocaleString('en-US')}**`] : []),
        ...(row.inr !== undefined ? [`- INR: **₹${row.inr.toLocaleString('en-IN')}**`] : []),
        ...(row.usd_24h_change !== undefined ? [`- 24h change: **${row.usd_24h_change.toFixed(2)}%**`] : []),
      ].join('\n'),
    };
  } catch {
    return null;
  }
}

async function runTechNewsPlugin(text: string): Promise<{ block: string; summary: string } | null> {
  if (!/\b(tech news|hacker news|top stories|trending tech|ai news|latest news)\b/i.test(text)) {
    return null;
  }
  try {
    const idsRes = await fetch('https://hacker-news.firebaseio.com/v0/topstories.json', {
      signal: AbortSignal.timeout(3000),
    });
    if (!idsRes.ok) return null;
    const ids = ((await idsRes.json()) as number[]).slice(0, 5);
    const items = await Promise.all(
      ids.map(async (id) => {
        try {
          const r = await fetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`, {
            signal: AbortSignal.timeout(2500),
          });
          if (!r.ok) return null;
          return (await r.json()) as { title?: string; url?: string; score?: number };
        } catch {
          return null;
        }
      }),
    );
    const valid = items.filter((i): i is { title: string; url?: string; score?: number } => Boolean(i?.title));
    if (valid.length === 0) return null;
    const lines = valid.map(
      (i, idx) => `${idx + 1}. **${i.title}**${i.score ? ` (${i.score} pts)` : ''}${i.url ? ` — ${i.url}` : ''}`,
    );
    return {
      summary: `Fetched ${valid.length} live tech stories`,
      block: `[PLUGIN: LIVE TOP TECH NEWS]\n${lines.join('\n')}`,
    };
  } catch {
    return null;
  }
}

export async function executeEnabledPlugins(opts: {
  latestUserText: string;
  enabledPlugins?: Partial<Record<PluginId, boolean>>;
  webSearch?: boolean;
  clientContext?: ClientTimeContext;
}): Promise<PluginExecutionResult> {
  const clean = (opts.latestUserText || '').trim();
  if (!clean) return { contextBlock: '', usedPlugins: [] };

  const isEnabled = (id: PluginId): boolean => opts.enabledPlugins?.[id] !== false;

  const blocks: string[] = [];
  const usedPlugins: Array<{ id: PluginId; label: string; summary: string }> = [];

  // Synchronous exact calculator & unit converter
  if (isEnabled('calculator')) {
    const calc = runCalculatorPlugin(clean);
    if (calc) {
      blocks.push(calc.block);
      usedPlugins.push({ id: 'calculator', label: 'Calculator', summary: calc.summary });
    }
  }
  if (isEnabled('units')) {
    const unit = runUnitConverterPlugin(clean);
    if (unit) {
      blocks.push(unit.block);
      usedPlugins.push({ id: 'units', label: 'Unit Converter', summary: unit.summary });
    }
  }

  // Parallel live plugins
  const asyncTasks: Array<Promise<void>> = [];

  if (isEnabled('dictionary')) {
    asyncTasks.push(
      runDictionaryPlugin(clean).then((res) => {
        if (res) {
          blocks.push(res.block);
          usedPlugins.push({ id: 'dictionary', label: 'Dictionary', summary: res.summary });
        }
      }),
    );
  }

  if (isEnabled('crypto')) {
    asyncTasks.push(
      runCryptoPlugin(clean).then((res) => {
        if (res) {
          blocks.push(res.block);
          usedPlugins.push({ id: 'crypto', label: 'Crypto Prices', summary: res.summary });
        }
      }),
    );
  }

  if (isEnabled('news')) {
    asyncTasks.push(
      runTechNewsPlugin(clean).then((res) => {
        if (res) {
          blocks.push(res.block);
          usedPlugins.push({ id: 'news', label: 'Top Tech News', summary: res.summary });
        }
      }),
    );
  }

  if (isEnabled('web-reader')) {
    asyncTasks.push(
      runWebReaderPlugin(clean).then((res) => {
        if (res) {
          blocks.push(res.block);
          usedPlugins.push({ id: 'web-reader', label: 'Web Reader', summary: res.summary });
        }
      }),
    );
  }

  if (isEnabled('currency')) {
    asyncTasks.push(
      runCurrencyPlugin(clean).then((res) => {
        if (res) {
          blocks.push(res.block);
          usedPlugins.push({ id: 'currency', label: 'Currency Converter', summary: res.summary });
        }
      }),
    );
  }

  if (isEnabled('wikipedia')) {
    asyncTasks.push(
      runWikipediaPlugin(clean).then((res) => {
        if (res) {
          blocks.push(res.block);
          usedPlugins.push({ id: 'wikipedia', label: 'Wikipedia', summary: res.summary });
        }
      }),
    );
  }

  const allowWeather = isEnabled('weather');
  const allowWebSearch = isEnabled('web-search') && Boolean(opts.webSearch);
  if (allowWeather || isEnabled('web-search')) {
    asyncTasks.push(
      gatherLiveContext(clean, allowWebSearch, opts.clientContext).then((ctx) => {
        if (ctx) {
          if (ctx.includes('LIVE REAL-TIME WEATHER') && allowWeather) {
            blocks.push(ctx);
            usedPlugins.push({ id: 'weather', label: 'Live Weather', summary: 'Fetched live forecast' });
          } else if (ctx.includes('LIVE WEB LOOKUP') && isEnabled('web-search')) {
            blocks.push(ctx);
            usedPlugins.push({ id: 'web-search', label: 'Web Lookup', summary: 'Searched live web' });
          }
        }
      }),
    );
  }

  await Promise.all(asyncTasks);
  return {
    contextBlock: blocks.join('\n\n'),
    usedPlugins,
  };
}
