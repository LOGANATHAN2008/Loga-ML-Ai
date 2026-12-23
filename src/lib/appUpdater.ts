import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { AppUpdateConfig } from '../types/ember';
import { apiUrl, isNativeApp } from './apiConfig';

export interface AppVersionInfo {
  versionName: string;
  versionCode: number;
}

export interface UpdateDownloadProgress {
  status: 'downloading' | 'installing' | 'permission_required' | 'already_downloading' | 'error';
  progress?: number;
  downloadedBytes?: number;
  totalBytes?: number;
  message?: string;
}

interface NativeUpdaterPluginInterface {
  getAppVersion(): Promise<AppVersionInfo>;
  downloadAndInstall(options: {
    url: string;
    versionName?: string;
  }): Promise<{ status: string; message?: string; progress?: number }>;
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (event: UpdateDownloadProgress) => void,
  ): Promise<PluginListenerHandle>;
}

const NativeUpdater = registerPlugin<NativeUpdaterPluginInterface>('NativeUpdater');

const DISMISS_PREFIX = 'loga_update_dismissed_v1_';

export async function getCurrentAppVersion(): Promise<AppVersionInfo> {
  const webVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.4';
  if (!isNativeApp()) {
    return { versionName: webVersion, versionCode: 5 };
  }
  try {
    const info = await NativeUpdater.getAppVersion();
    return {
      versionName: info.versionName || webVersion,
      versionCode: Number(info.versionCode) || 5,
    };
  } catch {
    return { versionName: webVersion, versionCode: 5 };
  }
}

export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function isUpdateNewer(update: AppUpdateConfig, current: AppVersionInfo): boolean {
  if (!update.enabled || !update.apkUrl) return false;
  if (update.versionCode && current.versionCode) {
    if (update.versionCode > current.versionCode) return true;
    if (update.versionCode < current.versionCode) return false;
  }
  return compareVersions(update.versionName, current.versionName) > 0;
}

export function isUpdateDismissedRecently(versionName: string): boolean {
  try {
    const raw = localStorage.getItem(`${DISMISS_PREFIX}${versionName}`);
    if (!raw) return false;
    const dismissedAt = Number(raw);
    return Number.isFinite(dismissedAt) && Date.now() - dismissedAt < 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

export function dismissUpdateForLater(versionName: string): void {
  try {
    localStorage.setItem(`${DISMISS_PREFIX}${versionName}`, String(Date.now()));
  } catch {
    // Ignore storage issues
  }
}

export async function fetchAvailableAppUpdate(options?: {
  ignoreDismiss?: boolean;
}): Promise<{ update: AppUpdateConfig | null; current: AppVersionInfo; hasUpdate: boolean }> {
  const current = await getCurrentAppVersion();
  try {
    const res = await fetch(apiUrl('/api/app-update'));
    if (!res.ok) return { update: null, current, hasUpdate: false };
    const data = (await res.json()) as { update?: AppUpdateConfig };
    const update = data.update ?? null;
    if (!update) return { update: null, current, hasUpdate: false };
    const newer = isUpdateNewer(update, current);
    if (!newer) return { update, current, hasUpdate: false };
    if (!options?.ignoreDismiss && !update.mandatory && isUpdateDismissedRecently(update.versionName)) {
      return { update, current, hasUpdate: false };
    }
    return { update, current, hasUpdate: true };
  } catch {
    return { update: null, current, hasUpdate: false };
  }
}

export async function startInAppUpdateDownload(
  update: AppUpdateConfig,
  onProgress: (evt: UpdateDownloadProgress) => void,
): Promise<UpdateDownloadProgress> {
  if (!isNativeApp()) {
    try {
      window.open(update.apkUrl, '_blank', 'noopener,noreferrer');
    } catch {
      window.location.href = update.apkUrl;
    }
    const res: UpdateDownloadProgress = { status: 'installing', progress: 100 };
    onProgress(res);
    return res;
  }

  let handle: PluginListenerHandle | null = null;
  try {
    handle = await NativeUpdater.addListener('downloadProgress', (evt) => {
      onProgress(evt);
    });
    const res = await NativeUpdater.downloadAndInstall({
      url: update.apkUrl,
      versionName: update.versionName,
    });
    const finalEvt: UpdateDownloadProgress = {
      status: (res.status as UpdateDownloadProgress['status']) || 'installing',
      progress: res.progress ?? 100,
      message: res.message,
    };
    onProgress(finalEvt);
    return finalEvt;
  } catch (err) {
    const errEvt: UpdateDownloadProgress = {
      status: 'error',
      message: err instanceof Error ? err.message : 'Download failed. Please try again.',
    };
    onProgress(errEvt);
    return errEvt;
  } finally {
    if (handle) {
      await handle.remove().catch(() => {});
    }
  }
}
