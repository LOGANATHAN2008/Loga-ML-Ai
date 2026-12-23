import React from 'react';
import {
  BadgeCheck,
  Code2,
  Cpu,
  Download,
  Globe,
  GraduationCap,
  Mail,
  MapPin,
  Mic,
  Puzzle,
  Sparkles,
} from 'lucide-react';

const FOCUS_AREAS = [
  'Artificial Intelligence',
  'Data Science',
  'Modern Web Apps',
  'Software Development',
  'Full-Stack Engineering',
  'UI / UX Design',
];

const APP_HIGHLIGHTS = [
  {
    icon: Sparkles,
    title: 'Real-Time AI & Code Agent',
    desc: 'Fast multi-model chat, file/PDF understanding, and Loga ML Code workspace.',
  },
  {
    icon: Mic,
    title: 'Human-Like Voice & Wake Word',
    desc: '12 expressive personas with Tamil/English auto-detection and "Hey Loga".',
  },
  {
    icon: Puzzle,
    title: 'Live Plugins & Android App',
    desc: 'Weather, web reader, currency, Wikipedia, calculator, and native notifications.',
  },
];

const GitHubIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.18-3.37-1.18-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.9 1.53 2.35 1.09 2.92.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.99 1.03-2.69-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.03a9.56 9.56 0 0 1 5 0c1.91-1.3 2.75-1.03 2.75-1.03.55 1.38.2 2.4.1 2.65.64.7 1.03 1.6 1.03 2.69 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2Z" />
  </svg>
);

interface AboutSectionProps {
  onCheckForUpdates?: () => Promise<void> | void;
}

export const AboutSection: React.FC<AboutSectionProps> = ({ onCheckForUpdates }) => {
  const appVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.4';

  return (
    <div className="space-y-4 pb-2">
      {/* Founder Hero Card */}
      <div className="overflow-hidden rounded-[24px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)]">
        <div className="relative h-20 bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#0EA5E9]">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(255,255,255,0.28),transparent_62%)]" />
        </div>

        <div className="px-4 pb-5 sm:px-5">
          <div className="-mt-11 flex flex-col items-start gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="relative h-[88px] w-[88px] shrink-0 overflow-hidden rounded-[22px] border-[3px] border-[var(--ember-surface-bg)] bg-white shadow-[0_10px_28px_rgba(15,45,115,0.22)]">
              <img
                src="/founder-loganathan.jpg"
                alt="Loganathan M — Loga ML Founder"
                className="h-full w-full object-cover object-top"
                loading="eager"
              />
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--ember-pill-bg)] px-3 py-1 text-[11.5px] font-semibold text-[var(--ember-orange)]">
              <BadgeCheck className="h-3.5 w-3.5" />
              <span>Loga ML Founder</span>
            </span>
          </div>

          <div className="mt-3">
            <h4 className="text-[20px] font-bold tracking-[-0.025em] text-[var(--ember-text)]">
              Loganathan M
            </h4>
            <p className="mt-0.5 text-[12.5px] font-medium text-[var(--ember-text-muted)]">
              Founder &amp; Creator of Loga ML Ai · Full-Stack Developer
            </p>
          </div>

          <p className="mt-3 text-[13.5px] leading-[1.65] text-[var(--ember-text)]">
            Hi, I&apos;m Loganathan from Vellore, currently pursuing my BCA at Dayananda Sagar
            University (DSU), Bangalore. I am an enthusiastic and dedicated learner with a strong
            passion for Artificial Intelligence, Data Science, and building modern web applications.
            I specialize in software and web development, creating user-friendly digital solutions
            that blend functionality and style. I enjoy working on innovative projects and aim to
            become a well-rounded full-stack developer.
          </p>

          {/* Location & Education Pills */}
          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="flex items-center gap-2.5 rounded-[14px] border border-[var(--ember-glass-border)] bg-[var(--ember-canvas-bg)] px-3 py-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--ember-pill-bg)] text-[var(--ember-orange)]">
                <MapPin className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <span className="block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ember-text-muted)]">
                  From
                </span>
                <span className="block truncate text-[12.5px] font-semibold text-[var(--ember-text)]">
                  Vellore &amp; Bangalore, India
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 rounded-[14px] border border-[var(--ember-glass-border)] bg-[var(--ember-canvas-bg)] px-3 py-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--ember-pill-bg)] text-[var(--ember-orange)]">
                <GraduationCap className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <span className="block text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ember-text-muted)]">
                  Education
                </span>
                <span className="block truncate text-[12.5px] font-semibold text-[var(--ember-text)]">
                  BCA · DSU, Bangalore
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Focus & Skills */}
      <div className="rounded-[20px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] p-4">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-[var(--ember-orange)]" />
          <p className="text-[13.5px] font-semibold text-[var(--ember-text)]">
            Focus Areas &amp; Skills
          </p>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {FOCUS_AREAS.map((area) => (
            <span
              key={area}
              className="rounded-full border border-[var(--ember-glass-border)] bg-[var(--ember-pill-bg)] px-3 py-1 text-[12px] font-medium text-[var(--ember-text)]"
            >
              {area}
            </span>
          ))}
        </div>
      </div>

      {/* About Loga ML Ai */}
      <div className="rounded-[20px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[11px] border border-[var(--ember-glass-border)] bg-white p-1">
              <img
                src="/loga-ml-mark.png"
                alt="Loga ML Ai logo"
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <p className="text-[13.5px] font-semibold text-[var(--ember-text)]">
                Loga ML Ai
              </p>
              <p className="text-[11.5px] text-[var(--ember-text-muted)]">
                Version {appVersion} · Web &amp; Android
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--ember-pill-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ember-orange)]">
            <Code2 className="h-3 w-3" />
            <span>Made in India</span>
          </span>
        </div>

        {onCheckForUpdates && (
          <button
            type="button"
            onClick={() => void onCheckForUpdates()}
            className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[14px] border border-[var(--ember-glass-border)] bg-[var(--ember-pill-bg)] px-4 text-[13px] font-semibold text-[var(--ember-text)] hover:brightness-95"
          >
            <Download className="h-4 w-4 text-[var(--ember-orange)]" />
            <span>Check for updates</span>
          </button>
        )}

        <div className="space-y-2">
          {APP_HIGHLIGHTS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="flex items-start gap-2.5 rounded-[14px] border border-[var(--ember-glass-border)] bg-[var(--ember-canvas-bg)] p-3"
              >
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] bg-[var(--ember-pill-bg)] text-[var(--ember-orange)]">
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-[12.5px] font-semibold text-[var(--ember-text)]">
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-[var(--ember-text-muted)]">
                    {item.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Connect & Links */}
      <div className="rounded-[20px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] p-4">
        <p className="text-[13.5px] font-semibold text-[var(--ember-text)]">Connect</p>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <a
            href="mailto:support.loga@gmail.com"
            className="flex min-h-[42px] items-center justify-center gap-2 rounded-[14px] border border-[var(--ember-glass-border)] bg-[var(--ember-canvas-bg)] px-3 text-[12.5px] font-semibold text-[var(--ember-text)] hover:border-[var(--ember-orange)]/45"
          >
            <Mail className="h-4 w-4 text-[var(--ember-orange)]" />
            <span>Email</span>
          </a>

          <a
            href="https://ai.loganathanm.in"
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[42px] items-center justify-center gap-2 rounded-[14px] border border-[var(--ember-glass-border)] bg-[var(--ember-canvas-bg)] px-3 text-[12.5px] font-semibold text-[var(--ember-text)] hover:border-[var(--ember-orange)]/45"
          >
            <Globe className="h-4 w-4 text-[var(--ember-orange)]" />
            <span>Website</span>
          </a>

          <a
            href="https://github.com/LOGANATHAN2008/Loga-ML-Ai"
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[42px] items-center justify-center gap-2 rounded-[14px] border border-[var(--ember-glass-border)] bg-[var(--ember-canvas-bg)] px-3 text-[12.5px] font-semibold text-[var(--ember-text)] hover:border-[var(--ember-orange)]/45"
          >
            <GitHubIcon className="h-4 w-4 text-[var(--ember-orange)]" />
            <span>GitHub</span>
          </a>
        </div>

        <p className="mt-3.5 text-center text-[11.5px] text-[var(--ember-text-muted)]">
          © {new Date().getFullYear()} Loganathan M · Loga ML Ai. All rights reserved.
        </p>
      </div>
    </div>
  );
};
