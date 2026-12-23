import { registerPlugin } from '@capacitor/core';
import { NotificationCategory, NotificationItem, ScreenView } from '../types/ember';
import { isNativeApp } from './apiConfig';

interface NativeNotificationPluginInterface {
  getPermissionStatus(): Promise<{ status: BrowserNotifyStatus }>;
  requestPermission(): Promise<{ status: BrowserNotifyStatus }>;
  openSettings(): Promise<void>;
  show(options: {
    title: string;
    body: string;
    tag?: string;
    threadId?: string;
    actionView?: string;
  }): Promise<{ shown: boolean; via?: 'native'; reason?: string }>;
}

const NativeNotification =
  registerPlugin<NativeNotificationPluginInterface>('NativeNotification');

let cachedNativeNotifyStatus: BrowserNotifyStatus = 'default';

const STORAGE_PREFIX = 'loga_notifications_v1';
const MAX_NOTIFICATIONS = 40;

let activeScope = 'anon';
let swRegPromise: Promise<ServiceWorkerRegistration | null> | null = null;

function storageKey(): string {
  return `${STORAGE_PREFIX}_${activeScope}`;
}

export function setNotificationScope(uid: string): void {
  const clean = (uid || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  activeScope = clean || 'anon';
}

export function loadNotifications(): NotificationItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(storageKey());
    if (!raw) return [];
    const parsed = JSON.parse(raw) as NotificationItem[];
    return Array.isArray(parsed) ? parsed.slice(0, MAX_NOTIFICATIONS) : [];
  } catch {
    return [];
  }
}

export function saveNotifications(items: NotificationItem[]): NotificationItem[] {
  const clipped = items.slice(0, MAX_NOTIFICATIONS);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(storageKey(), JSON.stringify(clipped));
    } catch {
      // Ignore quota errors
    }
  }
  return clipped;
}

export function isSecureNotificationContext(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.isSecureContext);
}

export type BrowserNotifyStatus =
  | 'granted'
  | 'denied'
  | 'default'
  | 'insecure-context'
  | 'unsupported';

export function getBrowserNotificationStatus(): BrowserNotifyStatus {
  if (typeof window === 'undefined') return 'unsupported';
  if (isNativeApp()) return cachedNativeNotifyStatus;
  if (typeof Notification === 'undefined') return 'unsupported';
  if (!window.isSecureContext && Notification.permission !== 'granted') {
    return 'insecure-context';
  }
  return Notification.permission;
}

export async function getNotificationStatusAsync(): Promise<BrowserNotifyStatus> {
  if (isNativeApp()) {
    try {
      const res = await NativeNotification.getPermissionStatus();
      cachedNativeNotifyStatus = res.status || 'default';
      return cachedNativeNotifyStatus;
    } catch {
      return cachedNativeNotifyStatus;
    }
  }
  return getBrowserNotificationStatus();
}

export async function openNativeNotificationSettings(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await NativeNotification.openSettings();
  } catch {
    // Ignore errors
  }
}

export async function ensureNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (isNativeApp()) return null;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  if (!window.isSecureContext) {
    return null;
  }
  if (!swRegPromise) {
    swRegPromise = navigator.serviceWorker
      .register('/sw.js')
      .then(() => navigator.serviceWorker.ready)
      .catch(() => null);
  }
  return swRegPromise;
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotifyStatus> {
  if (isNativeApp()) {
    try {
      const res = await NativeNotification.requestPermission();
      cachedNativeNotifyStatus = res.status || 'denied';
      return cachedNativeNotifyStatus;
    } catch {
      return 'denied';
    }
  }
  const status = getBrowserNotificationStatus();
  if (status === 'unsupported' || status === 'insecure-context') {
    return status;
  }
  try {
    const result = await Notification.requestPermission();
    if (result === 'granted') {
      void ensureNotificationServiceWorker();
    }
    return result;
  } catch {
    return getBrowserNotificationStatus();
  }
}

export function playNotificationChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, start: number, duration: number, peak: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    };

    playTone(587.33, now, 0.14, 0.07); // D5
    playTone(880.0, now + 0.09, 0.22, 0.08); // A5
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Ignore restricted audio contexts
  }
}

export function playWakeChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const tone = (freq: number, start: number, dur: number, peak: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    };

    tone(523.25, now, 0.11, 0.08); // C5
    tone(783.99, now + 0.075, 0.16, 0.09); // G5
    window.setTimeout(() => ctx.close().catch(() => {}), 450);
  } catch {
    // Ignore audio context restriction
  }
}

export async function showOsNotification(opts: {
  title: string;
  body: string;
  tag?: string;
  notificationId?: string;
  threadId?: string;
  actionView?: ScreenView;
  onClick?: () => void;
}): Promise<{ shown: boolean; via?: 'native' | 'sw' | 'window'; reason?: string }> {
  if (isNativeApp()) {
    try {
      const res = await NativeNotification.show({
        title: opts.title,
        body: opts.body,
        tag: opts.tag || opts.notificationId || `loga-${Date.now()}`,
        threadId: opts.threadId,
        actionView: opts.actionView,
      });
      return res;
    } catch (err) {
      return {
        shown: false,
        reason: err instanceof Error ? err.message : 'Native Android notification failed.',
      };
    }
  }
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return { shown: false, reason: 'Browser Notification API unavailable' };
  }
  if (Notification.permission !== 'granted') {
    return { shown: false, reason: `Permission is ${Notification.permission}` };
  }

  // Wait up to 1200ms for Service Worker so real notifications never stall
  const swReg = await Promise.race([
    ensureNotificationServiceWorker(),
    new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1200)),
  ]);
  if (swReg && typeof swReg.showNotification === 'function') {
    try {
      await swReg.showNotification(opts.title, {
        body: opts.body,
        icon: '/loga-ml-mark.png',
        badge: '/loga-ml-mark.png',
        tag: opts.tag || opts.notificationId || `loga-${Date.now()}`,
        renotify: true,
        data: {
          notificationId: opts.notificationId,
          threadId: opts.threadId,
          actionView: opts.actionView,
        },
      } as NotificationOptions);
      return { shown: true, via: 'sw' };
    } catch {
      // Fall through to window.Notification
    }
  }

  try {
    const n = new Notification(opts.title, {
      body: opts.body,
      icon: '/loga-ml-mark.png',
      tag: opts.tag || opts.notificationId,
    });
    n.onclick = () => {
      try {
        window.focus();
      } catch {
        // Ignore focus errors
      }
      n.close();
      opts.onClick?.();
    };
    return { shown: true, via: 'window' };
  } catch (err) {
    return {
      shown: false,
      reason:
        err instanceof Error
          ? err.message
          : 'OS popup requires HTTPS or Service Worker support in this browser.',
    };
  }
}

export function createNotificationItem(input: {
  title: string;
  body: string;
  category: NotificationCategory;
  threadId?: string;
  actionView?: ScreenView;
}): NotificationItem {
  return {
    id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: input.title,
    body: input.body,
    category: input.category,
    threadId: input.threadId,
    actionView: input.actionView,
    createdAt: Date.now(),
    read: false,
  };
}
