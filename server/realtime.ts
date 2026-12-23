export interface ClientTimeContext {
  nowIso?: string;
  localDateTime?: string;
  timeZone?: string;
  latitude?: number;
  longitude?: number;
}

const CITY_TIMEZONES: Record<string, { label: string; tz: string }> = {
  // India
  mumbai: { label: 'Mumbai, India (IST)', tz: 'Asia/Kolkata' },
  bombay: { label: 'Mumbai, India (IST)', tz: 'Asia/Kolkata' },
  chennai: { label: 'Chennai, India (IST)', tz: 'Asia/Kolkata' },
  madras: { label: 'Chennai, India (IST)', tz: 'Asia/Kolkata' },
  delhi: { label: 'New Delhi, India (IST)', tz: 'Asia/Kolkata' },
  'new delhi': { label: 'New Delhi, India (IST)', tz: 'Asia/Kolkata' },
  bengaluru: { label: 'Bengaluru, India (IST)', tz: 'Asia/Kolkata' },
  bangalore: { label: 'Bengaluru, India (IST)', tz: 'Asia/Kolkata' },
  hyderabad: { label: 'Hyderabad, India (IST)', tz: 'Asia/Kolkata' },
  kolkata: { label: 'Kolkata, India (IST)', tz: 'Asia/Kolkata' },
  pune: { label: 'Pune, India (IST)', tz: 'Asia/Kolkata' },
  coimbatore: { label: 'Coimbatore, India (IST)', tz: 'Asia/Kolkata' },
  madurai: { label: 'Madurai, India (IST)', tz: 'Asia/Kolkata' },
  salem: { label: 'Salem, India (IST)', tz: 'Asia/Kolkata' },
  trichy: { label: 'Tiruchirappalli, India (IST)', tz: 'Asia/Kolkata' },
  india: { label: 'India (IST)', tz: 'Asia/Kolkata' },
  ist: { label: 'IST (India)', tz: 'Asia/Kolkata' },
  // Global
  colombo: { label: 'Colombo, Sri Lanka', tz: 'Asia/Colombo' },
  'sri lanka': { label: 'Sri Lanka', tz: 'Asia/Colombo' },
  dubai: { label: 'Dubai, UAE', tz: 'Asia/Dubai' },
  'abu dhabi': { label: 'Abu Dhabi, UAE', tz: 'Asia/Dubai' },
  uae: { label: 'UAE', tz: 'Asia/Dubai' },
  riyadh: { label: 'Riyadh, Saudi Arabia', tz: 'Asia/Riyadh' },
  doha: { label: 'Doha, Qatar', tz: 'Asia/Qatar' },
  singapore: { label: 'Singapore', tz: 'Asia/Singapore' },
  kuala: { label: 'Kuala Lumpur, Malaysia', tz: 'Asia/Kuala_Lumpur' },
  malaysia: { label: 'Malaysia', tz: 'Asia/Kuala_Lumpur' },
  bangkok: { label: 'Bangkok, Thailand', tz: 'Asia/Bangkok' },
  tokyo: { label: 'Tokyo, Japan', tz: 'Asia/Tokyo' },
  japan: { label: 'Japan', tz: 'Asia/Tokyo' },
  seoul: { label: 'Seoul, South Korea', tz: 'Asia/Seoul' },
  beijing: { label: 'Beijing, China', tz: 'Asia/Shanghai' },
  shanghai: { label: 'Shanghai, China', tz: 'Asia/Shanghai' },
  china: { label: 'China', tz: 'Asia/Shanghai' },
  hongkong: { label: 'Hong Kong', tz: 'Asia/Hong_Kong' },
  'hong kong': { label: 'Hong Kong', tz: 'Asia/Hong_Kong' },
  london: { label: 'London, UK', tz: 'Europe/London' },
  uk: { label: 'United Kingdom', tz: 'Europe/London' },
  paris: { label: 'Paris, France', tz: 'Europe/Paris' },
  france: { label: 'France', tz: 'Europe/Paris' },
  berlin: { label: 'Berlin, Germany', tz: 'Europe/Berlin' },
  germany: { label: 'Germany', tz: 'Europe/Berlin' },
  moscow: { label: 'Moscow, Russia', tz: 'Europe/Moscow' },
  'new york': { label: 'New York, USA', tz: 'America/New_York' },
  nyc: { label: 'New York, USA', tz: 'America/New_York' },
  chicago: { label: 'Chicago, USA', tz: 'America/Chicago' },
  dallas: { label: 'Dallas, USA', tz: 'America/Chicago' },
  denver: { label: 'Denver, USA', tz: 'America/Denver' },
  'los angeles': { label: 'Los Angeles, USA', tz: 'America/Los_Angeles' },
  'san francisco': { label: 'San Francisco, USA', tz: 'America/Los_Angeles' },
  california: { label: 'California, USA', tz: 'America/Los_Angeles' },
  toronto: { label: 'Toronto, Canada', tz: 'America/Toronto' },
  canada: { label: 'Canada (Eastern)', tz: 'America/Toronto' },
  sydney: { label: 'Sydney, Australia', tz: 'Australia/Sydney' },
  melbourne: { label: 'Melbourne, Australia', tz: 'Australia/Melbourne' },
  australia: { label: 'Australia (Sydney)', tz: 'Australia/Sydney' },
  auckland: { label: 'Auckland, New Zealand', tz: 'Pacific/Auckland' },
  utc: { label: 'UTC', tz: 'UTC' },
  gmt: { label: 'GMT / UTC', tz: 'UTC' },
};

const CORE_WORLD_CLOCKS: Array<{ label: string; tz: string }> = [
  { label: 'India (Mumbai/Chennai/Delhi)', tz: 'Asia/Kolkata' },
  { label: 'UTC', tz: 'UTC' },
  { label: 'Dubai', tz: 'Asia/Dubai' },
  { label: 'Singapore', tz: 'Asia/Singapore' },
  { label: 'Tokyo', tz: 'Asia/Tokyo' },
  { label: 'London', tz: 'Europe/London' },
  { label: 'New York', tz: 'America/New_York' },
  { label: 'Los Angeles', tz: 'America/Los_Angeles' },
  { label: 'Sydney', tz: 'Australia/Sydney' },
];

export function formatInTz(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
      timeZone,
      timeZoneName: 'short',
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
      timeZone: 'UTC',
      timeZoneName: 'short',
    }).format(date);
  }
}

export function tryDirectClockAnswer(
  latestUserText: string,
  clientContext?: ClientTimeContext,
): string | null {
  const raw = (latestUserText || '').trim();
  if (!raw || raw.length > 80) return null;
  const lower = raw.toLowerCase();

  // Only short-circuit pure time/date/day questions (not complex questions like "time complexity" or "date format in JS")
  if (
    /\b(complexity|code|javascript|python|sql|regex|format|calculate|difference|between|convert|zone\s+list|schedule|timer|alarm|countdown|meaning|history|birthday|holiday|festival|weather|news)\b/i.test(
      lower,
    )
  ) {
    return null;
  }

  const asksTime =
    /\b(time|clock|mani)\b/i.test(lower) || /(மணி|நேரம்)/.test(raw);
  const asksDate =
    /\b(date|thedhi|thethi)\b/i.test(lower) || /(தேதி)/.test(raw);
  const asksDay =
    /\b(day|kilamai|kizhamai|vaaram)\b/i.test(lower) || /(கிழமை)/.test(raw);

  // If more than one or none are asked, let the LLM handle it (with strict brevity instruction)
  const hitCount = Number(asksTime) + Number(asksDate) + Number(asksDay);
  if (hitCount !== 1) return null;

  // Match optional city timezone
  let tz =
    clientContext?.timeZone?.trim() ||
    Intl.DateTimeFormat().resolvedOptions().timeZone ||
    'UTC';
  let matchedCityLabel = '';
  for (const [key, info] of Object.entries(CITY_TIMEZONES)) {
    const regex = new RegExp(`\\b${key.replace(/\s+/g, '\\s+')}\\b`, 'i');
    if (regex.test(lower)) {
      tz = info.tz;
      matchedCityLabel = info.label.split(',')[0];
      break;
    }
  }

  const now = new Date();
  const isTamilScript = /[\u0B80-\u0BFF]/.test(raw);
  const locale = isTamilScript ? 'ta-IN' : 'en-US';

  try {
    if (asksTime) {
      const timeStr = new Intl.DateTimeFormat(locale, {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
        timeZone: tz,
      }).format(now);
      return matchedCityLabel ? `${matchedCityLabel}: ${timeStr}` : timeStr;
    }
    if (asksDate) {
      const dateStr = new Intl.DateTimeFormat(locale, {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
        timeZone: tz,
      }).format(now);
      return matchedCityLabel ? `${matchedCityLabel}: ${dateStr}` : dateStr;
    }
    if (asksDay) {
      const dayStr = new Intl.DateTimeFormat(locale, {
        weekday: 'long',
        timeZone: tz,
      }).format(now);
      return matchedCityLabel ? `${matchedCityLabel}: ${dayStr}` : dayStr;
    }
  } catch {
    return null;
  }
  return null;
}

export function buildRealtimeClockBlock(
  clientContext?: ClientTimeContext,
  latestUserText?: string,
): string {
  const now = new Date();
  const userTz =
    clientContext?.timeZone?.trim() ||
    Intl.DateTimeFormat().resolvedOptions().timeZone ||
    'UTC';
  const userLocal = clientContext?.localDateTime?.trim() || formatInTz(now, userTz);

  const lines: string[] = [
    `LIVE REAL-TIME CLOCK (exact current timestamp):`,
    `- User's local time (${userTz}): **${userLocal}**`,
    `- Exact UTC time: **${formatInTz(now, 'UTC')}**`,
  ];

  const lower = (latestUserText || '').toLowerCase();
  const matched = new Set<string>();
  for (const [key, info] of Object.entries(CITY_TIMEZONES)) {
    const regex = new RegExp(`\\b${key.replace(/\s+/g, '\\s+')}\\b`, 'i');
    if (regex.test(lower) && !matched.has(info.tz)) {
      matched.add(info.tz);
      lines.push(`- ${info.label}: **${formatInTz(now, info.tz)}**`);
    }
  }

  const worldLine = CORE_WORLD_CLOCKS.filter((c) => !matched.has(c.tz))
    .map((c) => `${c.label}: ${formatInTz(now, c.tz)}`)
    .join(' | ');
  lines.push(`- World clocks: ${worldLine}`);
  lines.push(
    'STRICT BREVITY RULE FOR TIME/DATE/DAY: If the user asks ONLY for the time, return ONLY the time (e.g., "7:52 AM"). If they ask ONLY for the date, return ONLY the date (e.g., "December 23, 2026"). If they ask ONLY for the day, return ONLY the day (e.g., "Wednesday"). Do NOT add greetings, timezone explanations, or extra sentences. NEVER say you do not have access to the clock or live internet.',
  );

  return lines.join('\n');
}

const WEATHER_CODE_LABELS: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Foggy',
  48: 'Depositing rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  61: 'Slight rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  71: 'Slight snow',
  73: 'Moderate snow',
  75: 'Heavy snow',
  80: 'Rain showers',
  81: 'Moderate rain showers',
  82: 'Violent rain showers',
  95: 'Thunderstorm',
};

const WEATHER_STOP_WORDS = new Set([
  'today', 'todays', "today's", 'tomorrow', 'tonight', 'now', 'right', 'the',
  'a', 'an', 'my', 'our', 'your', 'this', 'that', 'here', 'there', 'outside',
  'current', 'currently', 'live', 'local', 'latest', 'what', 'whats', "what's",
  'how', 'hows', "how's", 'is', 'are', 'it', 'tell', 'me', 'give', 'check',
  'show', 'please', 'hey', 'hi', 'hello', 'loga', 'about', 'for', 'in', 'at',
  'of', 'and', 'or', 'some', 'any', 'good', 'bad', 'like', 'enna', 'epdi',
  'inga', 'intha', 'innaiku', 'inikki', 'iruku', 'weather', 'temp', 'temperature',
]);

function extractWeatherCity(text: string): string | null {
  const cleanCandidate = (raw: string): string | null => {
    const words = raw
      .replace(/[^a-zA-Z\s-]/g, ' ')
      .trim()
      .split(/\s+/)
      .filter((w) => w.length > 0 && !WEATHER_STOP_WORDS.has(w.toLowerCase()));
    const joined = words.join(' ').trim();
    return joined.length >= 2 ? joined : null;
  };

  const m = text.match(
    /(?:weather|temperature|temp|climate|forecast|rain)\s+(?:in|at|for|of)\s+([a-zA-Z][a-zA-Z\s]{1,30}?)(?:\?|$|\.|,|today|now|tonight|right now)/i,
  );
  if (m && m[1]) {
    const city = cleanCandidate(m[1]);
    if (city) return city;
  }

  const m2 = text.match(
    /([a-zA-Z][a-zA-Z\s]{1,25}?)\s+(?:weather|temperature|temp|forecast)\b/i,
  );
  if (m2 && m2[1]) {
    const city = cleanCandidate(m2[1]);
    if (city) return city;
  }
  return null;
}

async function fetchWeatherByCoords(
  lat: number,
  lon: number,
  labelOverride?: string,
  timeZoneHint?: string,
): Promise<string | null> {
  try {
    let placeLabel = labelOverride || '';
    if (!placeLabel) {
      try {
        const revRes = await fetch(
          `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`,
          { signal: AbortSignal.timeout(2500) },
        );
        if (revRes.ok) {
          const rev = (await revRes.json()) as {
            city?: string;
            locality?: string;
            principalSubdivision?: string;
            countryName?: string;
          };
          const cityPart = rev.city || rev.locality || rev.principalSubdivision || '';
          placeLabel = [cityPart, rev.countryName].filter(Boolean).join(', ');
        }
      } catch {
        // Fallback label handled below
      }
    }

    const wxRes = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=1&timezone=${encodeURIComponent(timeZoneHint || 'auto')}`,
      { signal: AbortSignal.timeout(3500) },
    );
    if (!wxRes.ok) return null;
    const wx = (await wxRes.json()) as {
      timezone?: string;
      current?: {
        temperature_2m?: number;
        apparent_temperature?: number;
        relative_humidity_2m?: number;
        wind_speed_10m?: number;
        weather_code?: number;
      };
      daily?: {
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        precipitation_probability_max?: number[];
      };
    };
    const cur = wx.current;
    if (!cur) return null;
    const desc = WEATHER_CODE_LABELS[cur.weather_code ?? -1] || 'Current conditions';
    const resolvedTz = wx.timezone || timeZoneHint;
    const localTime = resolvedTz ? formatInTz(new Date(), resolvedTz) : undefined;
    const high = wx.daily?.temperature_2m_max?.[0];
    const low = wx.daily?.temperature_2m_min?.[0];
    const rainChance = wx.daily?.precipitation_probability_max?.[0];
    return [
      `LIVE REAL-TIME WEATHER for ${placeLabel || 'your current location'}:`,
      `- Condition: ${desc}`,
      `- Temperature: ${cur.temperature_2m}°C (feels like ${cur.apparent_temperature}°C)`,
      ...(high !== undefined && low !== undefined ? [`- Today's High / Low: ${high}°C / ${low}°C`] : []),
      ...(rainChance !== undefined ? [`- Rain chance: ${rainChance}%`] : []),
      `- Humidity: ${cur.relative_humidity_2m}%`,
      `- Wind speed: ${cur.wind_speed_10m} km/h`,
      ...(localTime ? [`- Local time there: ${localTime}`] : []),
    ].join('\n');
  } catch {
    return null;
  }
}

async function detectIpLocation(): Promise<{
  city?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
  timezone?: string;
} | null> {
  try {
    const res = await fetch('https://ipwho.is/', { signal: AbortSignal.timeout(3000) });
    if (!res.ok) return null;
    const d = (await res.json()) as {
      success?: boolean;
      city?: string;
      country?: string;
      latitude?: number;
      longitude?: number;
      timezone?: { id?: string };
    };
    if (d.success === false || typeof d.latitude !== 'number' || typeof d.longitude !== 'number') {
      return null;
    }
    return {
      city: d.city,
      country: d.country,
      latitude: d.latitude,
      longitude: d.longitude,
      timezone: d.timezone?.id,
    };
  } catch {
    return null;
  }
}

function cityFallbackFromTimezone(tz?: string): string {
  if (!tz) return 'Chennai';
  const parts = tz.split('/');
  const city = (parts[parts.length - 1] || '').replace(/_/g, ' ').trim();
  return city || 'Chennai';
}

async function fetchLiveWeather(city: string): Promise<string | null> {
  try {
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`,
      { signal: AbortSignal.timeout(3500) },
    );
    if (!geoRes.ok) return null;
    const geo = (await geoRes.json()) as {
      results?: Array<{
        name: string;
        country?: string;
        latitude: number;
        longitude: number;
        timezone?: string;
      }>;
    };
    const place = geo.results?.[0];
    if (!place) return null;
    const label = `${place.name}${place.country ? `, ${place.country}` : ''}`;
    return await fetchWeatherByCoords(place.latitude, place.longitude, label, place.timezone);
  } catch {
    return null;
  }
}

async function fetchLiveWebSnippets(query: string): Promise<string | null> {
  try {
    const res = await fetch(
      `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`,
      { signal: AbortSignal.timeout(3500) },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      Heading?: string;
      AbstractText?: string;
      AbstractURL?: string;
      Answer?: string;
      RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
    };
    const lines: string[] = [];
    if (data.Answer) lines.push(`- Direct Answer: ${data.Answer}`);
    if (data.AbstractText) {
      lines.push(`- ${data.Heading ? `${data.Heading}: ` : ''}${data.AbstractText}${data.AbstractURL ? ` (${data.AbstractURL})` : ''}`);
    }
    const topics = (data.RelatedTopics ?? []).filter((t) => t.Text).slice(0, 4);
    for (const t of topics) {
      lines.push(`- ${t.Text}${t.FirstURL ? ` (${t.FirstURL})` : ''}`);
    }
    if (lines.length === 0) return null;
    return `LIVE WEB LOOKUP RESULTS for "${query}":\n${lines.join('\n')}`;
  } catch {
    return null;
  }
}

export async function gatherLiveContext(
  latestUserText: string,
  webSearch?: boolean,
  clientContext?: ClientTimeContext,
): Promise<string> {
  const clean = (latestUserText || '').trim();
  if (!clean) return '';

  const tasks: Array<Promise<string | null>> = [];

  if (/(weather|temperature|temp|climate|forecast|rain|வானிலை|மழை|வெயில்)/i.test(clean)) {
    const explicitCity = extractWeatherCity(clean);
    if (explicitCity) {
      tasks.push(fetchLiveWeather(explicitCity));
    } else if (
      typeof clientContext?.latitude === 'number' &&
      typeof clientContext?.longitude === 'number'
    ) {
      tasks.push(
        fetchWeatherByCoords(
          clientContext.latitude,
          clientContext.longitude,
          undefined,
          clientContext.timeZone,
        ),
      );
    } else {
      tasks.push(
        (async () => {
          const ipLoc = await detectIpLocation();
          if (ipLoc && typeof ipLoc.latitude === 'number' && typeof ipLoc.longitude === 'number') {
            const label = [ipLoc.city, ipLoc.country].filter(Boolean).join(', ');
            const wx = await fetchWeatherByCoords(
              ipLoc.latitude,
              ipLoc.longitude,
              label || undefined,
              ipLoc.timezone || clientContext?.timeZone,
            );
            if (wx) return wx;
          }
          return await fetchLiveWeather(cityFallbackFromTimezone(clientContext?.timeZone));
        })(),
      );
    }
  }

  const wantsLiveWeb =
    Boolean(webSearch) ||
    /\b(latest|breaking|live score|news today|current price|stock price|exchange rate|today's)\b/i.test(
      clean,
    );
  if (wantsLiveWeb) {
    tasks.push(fetchLiveWebSnippets(clean));
  }

  if (tasks.length === 0) return '';
  const results = await Promise.all(tasks);
  return results.filter((r): r is string => Boolean(r)).join('\n\n');
}
