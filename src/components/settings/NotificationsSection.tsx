import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Code2,
  RefreshCw,
  Send,
  Volume2,
} from 'lucide-react';
import { AppSettings, ResponseNotifyMode } from '../../types/ember';
import {
  BrowserNotifyStatus,
  getBrowserNotificationStatus,
  getNotificationStatusAsync,
  openNativeNotificationSettings,
  playNotificationChime,
  requestBrowserNotificationPermission,
  showOsNotification,
} from '../../lib/notifications';
import { isNativeApp } from '../../lib/apiConfig';
import { SwitchToggle } from '../SwitchToggle';

interface NotificationsSectionProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>, toast?: string) => void;
  onShowSaved: (msg?: string) => void;
}

export const NotificationsSection: React.FC<NotificationsSectionProps> = ({
  settings,
  onUpdateSettings,
  onShowSaved,
}) => {
  const nativeApp = isNativeApp();
  const [permission, setPermission] = useState<BrowserNotifyStatus>(() =>
    getBrowserNotificationStatus(),
  );
  const [inlineError, setInlineError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getNotificationStatusAsync().then((status) => {
      if (active) setPermission(status);
    });
    return () => {
      active = false;
    };
  }, []);

  const responseMode: ResponseNotifyMode =
    settings.notifyResponses ?? (settings.notifyLongReply ? 'smart' : 'off');

  const handleToggleBrowserPush = async (next: boolean) => {
    setInlineError(null);
    if (!next) {
      onUpdateSettings({ notifyBrowserPush: false }, nativeApp ? 'Device alerts off' : 'Browser popups off');
      return;
    }
    const result = await requestBrowserNotificationPermission();
    setPermission(result);
    if (result === 'granted') {
      onUpdateSettings(
        { notifyBrowserPush: true },
        nativeApp ? 'Android notifications enabled' : 'Browser notifications enabled',
      );
      return;
    }
    if (result === 'insecure-context') {
      setInlineError(
        'Browser OS popups require HTTPS or localhost. In-app ChatGPT-style toast & bell notifications still work everywhere!',
      );
    } else if (result === 'denied') {
      setInlineError(
        nativeApp
          ? 'Notifications are blocked in Android App Settings. Tap "Open App Settings" below to enable them.'
          : 'Notifications are blocked in browser site settings. In-app notifications remain active.',
      );
    } else if (result === 'unsupported') {
      setInlineError(
        'Device notifications are unavailable in this environment. In-app bell alerts stay enabled.',
      );
    }
    onUpdateSettings({ notifyBrowserPush: false });
  };

  const handleSendTest = async () => {
    setInlineError(null);
    if (settings.notifySound) playNotificationChime();
    const res = await showOsNotification({
      title: 'Loga ML Ai — Response ready',
      body: 'ChatGPT-style notifications are working smoothly on your device.',
      tag: 'loga-test-notification',
    });
    if (res.shown) {
      const viaLabel =
        res.via === 'native' ? 'Android' : res.via === 'sw' ? 'Service Worker' : 'Browser';
      onShowSaved(`Test alert sent (${viaLabel})`);
    } else if (nativeApp && permission !== 'granted') {
      setInlineError(
        'Enable device notifications first to see Android notification bar alerts.',
      );
    } else {
      onShowSaved('In-app notification ready (enable notifications for OS popups)');
    }
  };

  const statusBadge =
    permission === 'granted'
      ? { label: 'Allowed', cls: 'bg-emerald-500/15 text-emerald-600' }
      : permission === 'denied'
        ? { label: 'Blocked', cls: 'bg-rose-500/15 text-rose-500' }
        : permission === 'insecure-context'
          ? { label: 'Needs HTTPS', cls: 'bg-amber-500/15 text-amber-700' }
          : permission === 'unsupported'
            ? { label: 'In-App Only', cls: 'bg-[var(--ember-pill-bg)] text-[var(--ember-text-muted)]' }
            : { label: 'Not requested', cls: 'bg-[var(--ember-pill-bg)] text-[var(--ember-text)]' };

  return (
    <div className="space-y-4">
      {/* Response Notifications Mode */}
      <div className="rounded-[20px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] p-4">
        <div className="flex items-start gap-2.5">
          <Bell className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ember-orange)]" />
          <div>
            <p className="text-[13.5px] font-semibold text-[var(--ember-text)]">
              Responses
            </p>
            <p className="mt-0.5 text-[12px] text-[var(--ember-text-muted)]">
              Get notified like ChatGPT when Loga ML Ai finishes generating a reply.
            </p>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          {(
            [
              { id: 'off', label: 'Off', desc: 'Silent' },
              { id: 'smart', label: 'Smart', desc: 'Long / bg replies' },
              { id: 'always', label: 'Always', desc: 'Every reply' },
            ] as const
          ).map((mode) => {
            const active = responseMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  onUpdateSettings(
                    {
                      notifyResponses: mode.id,
                      notifyLongReply: mode.id !== 'off',
                    },
                    `Responses: ${mode.label}`,
                  )
                }
                className={`rounded-[14px] border px-2.5 py-2 text-center transition-all ${
                  active
                    ? 'border-[var(--ember-orange)] bg-[color-mix(in_srgb,var(--ember-orange)_12%,transparent)] ring-1 ring-[var(--ember-orange)]/35'
                    : 'border-[var(--ember-glass-border)] bg-[var(--ember-canvas-bg)] hover:border-[var(--ember-orange)]/40'
                }`}
              >
                <span className="block text-[12.5px] font-semibold text-[var(--ember-text)]">
                  {mode.label}
                </span>
                <span className="block text-[10.5px] text-[var(--ember-text-muted)]">
                  {mode.desc}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Code Agent & Sound Toggles */}
      <div className="divide-y divide-[var(--ember-glass-border)] rounded-[20px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)]">
        <div className="flex items-center justify-between gap-4 p-4">
          <div className="flex items-start gap-2.5">
            <Code2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ember-orange)]" />
            <div>
              <p className="text-[13.5px] font-semibold text-[var(--ember-text)]">
                Loga ML Code task alerts
              </p>
              <p className="mt-0.5 text-[12px] text-[var(--ember-text-muted)]">
                Notify when the Code Agent finishes editing files or running tests.
              </p>
            </div>
          </div>
          <SwitchToggle
            checked={settings.notifyCodeTasks !== false}
            ariaLabel="Code task notifications"
            onChange={(checked) => onUpdateSettings({ notifyCodeTasks: checked })}
          />
        </div>

        <div className="flex items-center justify-between gap-4 p-4">
          <div className="flex items-start gap-2.5">
            <Volume2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ember-orange)]" />
            <div>
              <p className="text-[13.5px] font-semibold text-[var(--ember-text)]">
                Notification sound chime
              </p>
              <p className="mt-0.5 text-[12px] text-[var(--ember-text-muted)]">
                Play a subtle two-tone chime when an alert arrives.
              </p>
            </div>
          </div>
          <SwitchToggle
            checked={Boolean(settings.notifySound)}
            ariaLabel="Notification sound"
            onChange={(checked) => {
              onUpdateSettings({ notifySound: checked });
              if (checked) playNotificationChime();
            }}
          />
        </div>
      </div>

      {/* Device / Browser OS Push Permission */}
      <div className="rounded-[20px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[13.5px] font-semibold text-[var(--ember-text)]">
              {nativeApp ? 'Device notifications' : 'Browser push popups'}
            </p>
            <p className="text-[11.5px] text-[var(--ember-text-muted)]">
              {nativeApp
                ? 'Show real Android notification bar alerts for replies and tasks.'
                : 'Show native OS alerts via Service Worker when tab is in background.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusBadge.cls}`}>
              {statusBadge.label}
            </span>
            <SwitchToggle
              checked={permission === 'granted' && settings.notifyBrowserPush !== false}
              ariaLabel={nativeApp ? 'Toggle device notifications' : 'Toggle browser push popups'}
              onChange={(checked) => void handleToggleBrowserPush(checked)}
            />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {permission === 'default' && (
            <button
              type="button"
              onClick={() => void handleToggleBrowserPush(true)}
              className="ember-on-accent inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[var(--ember-orange)] px-4 text-[12.5px] font-semibold text-white"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{nativeApp ? 'Enable notifications' : 'Enable OS popups'}</span>
            </button>
          )}

          {nativeApp && permission === 'denied' && (
            <button
              type="button"
              onClick={() => void openNativeNotificationSettings()}
              className="ember-on-accent inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[var(--ember-orange)] px-4 text-[12.5px] font-semibold text-white"
            >
              <Bell className="h-3.5 w-3.5" />
              <span>Open App Settings</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleSendTest()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[var(--ember-pill-bg)] px-4 text-[12.5px] font-semibold text-[var(--ember-text)] hover:brightness-95"
          >
            <Send className="h-3.5 w-3.5 text-[var(--ember-orange)]" />
            <span>Send test notification</span>
          </button>

          <button
            type="button"
            onClick={() => {
              void getNotificationStatusAsync().then((p) => {
                setPermission(p);
                if (p === 'granted') setInlineError(null);
              });
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[var(--ember-pill-bg)] px-3.5 text-[12px] font-medium text-[var(--ember-text-muted)] hover:text-[var(--ember-text)]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Check status</span>
          </button>
        </div>

        {inlineError && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-[14px] border border-amber-500/35 bg-amber-500/10 px-3 py-2.5 text-[12px] text-[var(--ember-text)]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>{inlineError}</span>
          </div>
        )}
      </div>
    </div>
  );
};
