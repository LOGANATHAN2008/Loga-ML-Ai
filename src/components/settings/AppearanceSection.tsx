import React from 'react';
import { Check, Flame, Moon, Sun } from 'lucide-react';
import { AppSettings, FontSizeOption, ThemeMode } from '../../types/ember';
import { SwitchToggle } from '../SwitchToggle';

interface AppearanceSectionProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>, toast?: string) => void;
}

const THEMES: Array<{
  id: ThemeMode;
  label: string;
  desc: string;
  swatch: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'light',
    label: 'White & Blue',
    desc: 'Crisp pure white with vibrant blue accents (Default)',
    swatch: 'linear-gradient(135deg, #FFFFFF 0%, #DBEAFE 52%, #2563EB 100%)',
    icon: Sun,
  },
  {
    id: 'dark',
    label: 'Midnight Blue',
    desc: 'Deep cosmic navy with sky-blue highlights',
    swatch: 'linear-gradient(135deg, #1E3A8A 0%, #0B1328 55%, #050B18 100%)',
    icon: Moon,
  },
  {
    id: 'ember',
    label: 'Molten Ember',
    desc: 'Warm molten orange-to-obsidian',
    swatch: 'linear-gradient(135deg, #F07A00 0%, #7A0600 55%, #050000 100%)',
    icon: Flame,
  },
];

const FONT_SIZES: Array<{ id: FontSizeOption; label: string; sample: string }> = [
  { id: 'small', label: 'Small', sample: '13.5px' },
  { id: 'medium', label: 'Medium', sample: '15px' },
  { id: 'large', label: 'Large', sample: '17px' },
];

export const AppearanceSection: React.FC<AppearanceSectionProps> = ({
  settings,
  onUpdateSettings,
}) => {
  return (
    <div className="space-y-5">
      {/* Theme */}
      <div className="rounded-[20px] border border-white/[0.08] bg-white/[0.03] p-4">
        <p className="text-[13.5px] font-medium text-[#F7EFEA]">Theme</p>
        <p className="mt-0.5 text-[12px] text-[#F7EFEA]/50">
          Updates the backdrop gradient, frosted glass surfaces, and typography across Loga ML Ai.
        </p>

        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {THEMES.map((t) => {
            const active = settings.theme === t.id;
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={active}
                onClick={() => onUpdateSettings({ theme: t.id }, `Theme: ${t.label}`)}
                className={`relative flex flex-col rounded-[18px] border p-3 text-left transition-all ${
                  active
                    ? 'border-[var(--ember-orange)] bg-[color-mix(in_srgb,var(--ember-orange)_12%,transparent)] ring-1 ring-[var(--ember-orange)]/45'
                    : 'border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.07]'
                }`}
              >
                <div
                  className="mb-2.5 flex h-12 w-full items-center justify-between rounded-[12px] px-2.5 ring-1 ring-white/[0.15]"
                  style={{ background: t.swatch }}
                >
                  <Icon
                    className={`h-4 w-4 ${t.id === 'light' ? 'text-[#0B1736]' : 'text-white'}`}
                  />
                  {active && (
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--ember-orange)] text-white shadow-sm">
                      <Check className="h-3 w-3" />
                    </span>
                  )}
                </div>
                <span className="text-[13px] font-medium text-[#F7EFEA]">{t.label}</span>
                <span className="mt-0.5 text-[11px] leading-snug text-[#F7EFEA]/55">
                  {t.desc}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Font Size */}
      <div className="rounded-[20px] border border-white/[0.08] bg-white/[0.03] p-4">
        <p className="text-[13.5px] font-medium text-[#F7EFEA]">Font size</p>
        <p className="mt-0.5 text-[12px] text-[#F7EFEA]/50">
          Scales interface text, chat bubbles, and Markdown responses.
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {FONT_SIZES.map((f) => {
            const active = settings.fontSize === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={active}
                onClick={() => onUpdateSettings({ fontSize: f.id }, `Font size: ${f.label}`)}
                className={`min-h-[44px] rounded-[14px] px-3 py-2 text-center transition-colors ${
                  active
                    ? 'ember-on-accent bg-[var(--ember-orange)] text-white font-medium shadow-sm'
                    : 'bg-white/[0.06] text-[#F7EFEA] ring-1 ring-white/[0.08] hover:bg-white/[0.12]'
                }`}
              >
                <span
                  className={`block text-[13px] font-medium ${
                    active ? 'text-white' : 'text-[#F7EFEA]'
                  }`}
                >
                  {f.label}
                </span>
                <span
                  className={`block text-[10.5px] ${
                    active ? 'text-white/85' : 'text-[#F7EFEA]/55'
                  }`}
                >
                  {f.sample}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Winter Snow Cap */}
      <div className="flex items-center justify-between gap-4 rounded-[20px] border border-white/[0.08] bg-white/[0.03] p-4">
        <div>
          <p className="text-[13.5px] font-medium text-[#F7EFEA]">Winter snow cap</p>
          <p className="mt-0.5 text-[12px] text-[#F7EFEA]/50">
            Shows a frosted snow ridge, corner frost, and gentle flakes on the prompt box.
          </p>
        </div>
        <SwitchToggle
          checked={settings.winterSnow !== false}
          ariaLabel="Winter snow cap"
          onChange={(checked) =>
            onUpdateSettings(
              { winterSnow: checked },
              checked ? 'Winter snow enabled' : 'Winter snow hidden',
            )
          }
        />
      </div>

      {/* Reduce Motion */}
      <div className="flex items-center justify-between gap-4 rounded-[20px] border border-white/[0.08] bg-white/[0.03] p-4">
        <div>
          <p className="text-[13.5px] font-medium text-[#F7EFEA]">Reduce motion</p>
          <p className="mt-0.5 text-[12px] text-[#F7EFEA]/50">
            Disables drifting grain, shimmer effects, orb swirl, and spring transitions.
          </p>
        </div>
        <SwitchToggle
          checked={settings.reduceMotion}
          ariaLabel="Reduce motion"
          onChange={(checked) => onUpdateSettings({ reduceMotion: checked })}
        />
      </div>
    </div>
  );
};
