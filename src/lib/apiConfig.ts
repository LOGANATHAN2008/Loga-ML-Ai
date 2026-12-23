const ENV_API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || '';

export const DEFAULT_PRODUCTION_API_URL = 'https://ai.loganathanm.in';

export function isNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
  }).Capacitor;
  return Boolean(cap?.isNativePlatform?.()) || window.location.protocol === 'capacitor:';
}

export function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    try {
      const override = window.localStorage.getItem('loga_api_base_url')?.trim();
      if (override && /^https?:\/\//i.test(override)) {
        return override.replace(/\/+$/, '');
      }
    } catch {
      // Ignore storage errors
    }
  }
  if (ENV_API_BASE) {
    return ENV_API_BASE.replace(/\/+$/, '');
  }
  if (isNativeApp()) {
    return DEFAULT_PRODUCTION_API_URL;
  }
  return '';
}

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const clean = path.startsWith('/') ? path : `/${path}`;
  return `${getApiBaseUrl()}${clean}`;
}
