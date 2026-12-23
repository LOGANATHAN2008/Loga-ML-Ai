import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { isNativeApp } from './apiConfig';

export type NativeLaunchAction =
  | { type: 'notification'; threadId?: string; actionView?: string }
  | { type: 'share'; shareId: string; url?: string };

interface NativeLaunchPluginInterface {
  consumePendingLaunch(): Promise<{ action: NativeLaunchAction | null }>;
  addListener(
    eventName: 'launchAction',
    listenerFunc: (action: NativeLaunchAction) => void,
  ): Promise<PluginListenerHandle>;
}

const NativeLaunch = registerPlugin<NativeLaunchPluginInterface>('NativeLaunch');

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
