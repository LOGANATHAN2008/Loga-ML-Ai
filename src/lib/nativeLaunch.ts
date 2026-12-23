import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { isNativeApp } from './apiConfig';

export type NativeLaunchAction =
  | { type: 'notification'; threadId?: string; actionView?: string }
  | { type: 'share'; shareId: string; url?: string };

interface NativeLaunchPluginInterface {
  getAppInfo(): Promise<{ packageName: string; isAdminApp: boolean }>;
  openUserApp(options?: { url?: string }): Promise<void>;
  consumePendingLaunch(): Promise<{ action: NativeLaunchAction | null }>;
  addListener(
    eventName: 'launchAction',
    listenerFunc: (action: NativeLaunchAction) => void,
  ): Promise<PluginListenerHandle>;
}

const NativeLaunch = registerPlugin<NativeLaunchPluginInterface>('NativeLaunch');

export async function getNativeAppInfo(): Promise<{
  packageName: string;
  isAdminApp: boolean;
}> {
  if (!isNativeApp()) {
    return { packageName: 'web', isAdminApp: false };
  }
  try {
    const info = await NativeLaunch.getAppInfo();
    return {
      packageName: info?.packageName || 'in.loganathanm.ai',
      isAdminApp: Boolean(info?.isAdminApp),
    };
  } catch {
    return { packageName: 'in.loganathanm.ai', isAdminApp: false };
  }
}

export async function openUserApp(url = 'https://ai.loganathanm.in'): Promise<void> {
  if (isNativeApp()) {
    try {
      await NativeLaunch.openUserApp({ url });
      return;
    } catch {
      // Fallback below
    }
  }
  try {
    window.open(url, '_blank', 'noopener,noreferrer');
  } catch {
    window.location.href = url;
  }
}

export async function consumePendingNativeLaunch(): Promise<NativeLaunchAction | null> {
  if (!isNativeApp()) return null;
  try {
    const res = await NativeLaunch.consumePendingLaunch();
    return res?.action ?? null;
  } catch {
    return null;
  }
}

export function subscribeNativeLaunch(
  onAction: (action: NativeLaunchAction) => void,
): () => void {
  if (!isNativeApp()) return () => {};
  let handle: PluginListenerHandle | null = null;
  let active = true;
  void NativeLaunch.addListener('launchAction', (action) => {
    if (active && action) onAction(action);
  })
    .then((h) => {
      if (!active) void h.remove();
      else handle = h;
    })
    .catch(() => {});

  return () => {
    active = false;
    if (handle) void handle.remove();
  };
}
