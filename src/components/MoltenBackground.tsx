import React from 'react';
import { motion } from 'framer-motion';
import { ThemeMode } from '../types/ember';

export type ScreenMode = 'home' | 'voice' | 'chat' | 'code';

interface MoltenBackgroundProps {
  mode?: ScreenMode;
  theme?: ThemeMode;
}

const EASE_EMBER: [number, number, number, number] = [0.22, 1, 0.36, 1];
const GRAIN_URL = 'url("/grain.svg")';

export const MoltenBackground: React.FC<MoltenBackgroundProps> = ({
  mode = 'home',
  theme = 'light',
}) => {
  const isChat = mode === 'chat' || mode === 'code';
  const isVoice = mode === 'voice';

  if (theme === 'light') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden select-none"
        style={{ backgroundColor: '#F6FAFF' }}
      >
        <div
          className="absolute inset-0 transition-opacity duration-700"
          style={{
            background: isChat
              ? 'linear-gradient(180deg, #FFFFFF 0%, #F7FAFF 52%, #EDF4FF 100%)'
              : 'linear-gradient(180deg, #FFFFFF 0%, #F2F7FF 38%, #E5F0FF 72%, #D6E7FF 100%)',
          }}
        />
        <motion.div
          className="absolute -top-[18%] left-1/2 -translate-x-1/2 w-[138%] h-[58%] rounded-full"
          initial={false}
          animate={{
            opacity: isChat ? 0.42 : isVoice ? 0.85 : 0.72,
            y: isVoice ? -12 : 0,
          }}
          transition={{ duration: 0.7, ease: EASE_EMBER }}
          style={{
            background:
              'radial-gradient(ellipse at 50% 26%, rgba(56, 189, 248, 0.22) 0%, rgba(37, 99, 235, 0.12) 38%, rgba(37, 99, 235, 0.03) 66%, transparent 86%)',
          }}
        />
        <motion.div
          className="absolute -bottom-[22%] -right-[16%] w-[95%] h-[64%] rounded-full"
          initial={false}
          animate={{ opacity: isChat ? 0.35 : isVoice ? 0.68 : 0.56 }}
          transition={{ duration: 0.7, ease: EASE_EMBER }}
          style={{
            background:
              'radial-gradient(ellipse at 50% 50%, rgba(37, 99, 235, 0.16) 0%, rgba(14, 165, 233, 0.08) 42%, transparent 74%)',
          }}
        />
        <div
          className="ember-grain absolute inset-0"
          style={{
            backgroundImage: GRAIN_URL,
            backgroundRepeat: 'repeat',
            backgroundSize: '160px 160px',
            opacity: 0.015,
          }}
        />
      </div>
    );
  }

  if (theme === 'dark') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden select-none"
        style={{ backgroundColor: '#050B18' }}
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, #0B1736 0%, #071026 38%, #050B18 74%, #030712 100%)',
          }}
        />
        <div
          className="absolute -top-[18%] left-1/2 -translate-x-1/2 w-[135%] h-[52%] rounded-full"
          style={{
            background:
              'radial-gradient(ellipse at 50% 25%, rgba(56, 189, 248, 0.16) 0%, rgba(37, 99, 235, 0.08) 44%, transparent 76%)',
          }}
        />
        <div
          className="ember-grain absolute inset-0"
          style={{
            backgroundImage: GRAIN_URL,
            backgroundRepeat: 'repeat',
            backgroundSize: '160px 160px',
            opacity: 0.02,
          }}
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      style={{ backgroundColor: '#050000' }}
    >
      {/* Multi-stop molten gradient */}
      <motion.div
        className="absolute inset-0"
        initial={false}
        animate={{
          opacity: isChat ? 0.85 : isVoice ? 0.96 : 1,
          scale: isVoice ? 1.03 : 1,
        }}
        transition={{ duration: 0.9, ease: EASE_EMBER }}
        style={{
          background:
            'linear-gradient(180deg, #EB7302 0%, #DF5C00 14%, #CA4200 28%, #A42300 42%, #760C00 56%, #4B0400 70%, #240200 84%, #050000 98%)',
        }}
      />

      {/* Warm upper atmospheric dome */}
      <motion.div
        className="absolute -top-[18%] left-1/2 -translate-x-1/2 w-[150%] h-[58%] rounded-full"
        initial={false}
        animate={{
          opacity: isChat ? 0.45 : isVoice ? 0.72 : 0.88,
          y: isVoice ? -18 : 0,
        }}
        transition={{ duration: 0.9, ease: EASE_EMBER }}
        style={{
          background:
            'radial-gradient(ellipse at 50% 26%, rgba(247, 142, 24, 0.52) 0%, rgba(240, 122, 0, 0.34) 30%, rgba(201, 56, 0, 0.14) 58%, rgba(122, 6, 0, 0) 80%)',
          filter: 'blur(44px)',
        }}
      />

      {/* Side rim ember glow preserved in Voice and Chat */}
      <motion.div
        className="absolute inset-0"
        initial={false}
        animate={{
          opacity: isChat ? 0.85 : isVoice ? 0.92 : 0.2,
        }}
        transition={{ duration: 0.9, ease: EASE_EMBER }}
        style={{
          background:
            'radial-gradient(ellipse 84% 78% at 50% 54%, rgba(5, 0, 0, 0) 48%, rgba(154, 24, 0, 0.42) 76%, rgba(224, 82, 4, 0.52) 94%, rgba(240, 122, 0, 0.35) 100%)',
        }}
      />

      {/* Drifting bottom obsidian plumes */}
      <motion.div
        initial={false}
        animate={{ opacity: isChat ? 0.35 : isVoice ? 0.5 : 0.92 }}
        transition={{ duration: 0.9, ease: EASE_EMBER }}
        className="absolute inset-0"
      >
        <div
          className="ember-plume-1 absolute -bottom-[20%] -left-[24%] w-[108%] h-[74%] rounded-full"
          style={{
            background:
              'radial-gradient(ellipse at 50% 48%, rgba(5, 0, 0, 0.96) 0%, rgba(5, 0, 0, 0.78) 38%, rgba(18, 2, 0, 0.38) 60%, rgba(5, 0, 0, 0) 78%)',
            filter: 'blur(48px)',
          }}
        />
        <div
          className="ember-plume-2 absolute -bottom-[16%] -right-[26%] w-[112%] h-[78%] rounded-full"
          style={{
            background:
              'radial-gradient(ellipse at 50% 46%, rgba(5, 0, 0, 0.98) 0%, rgba(12, 1, 0, 0.8) 42%, rgba(28, 3, 0, 0.35) 64%, rgba(5, 0, 0, 0) 80%)',
            filter: 'blur(52px)',
          }}
        />
      </motion.div>

      {/* Voice Mode central obsidian oval channel */}
      <motion.div
        className="absolute left-1/2 -translate-x-1/2 top-[26%] bottom-[4%] w-[86%] max-w-[680px] rounded-full"
        initial={false}
        animate={{
          opacity: isVoice ? 0.94 : 0,
          scale: isVoice ? 1 : 0.86,
        }}
        transition={{ duration: 0.85, ease: EASE_EMBER }}
        style={{
          background:
            'radial-gradient(ellipse at 50% 54%, #050000 0%, rgba(5, 0, 0, 0.94) 44%, rgba(12, 1, 0, 0.65) 68%, rgba(5, 0, 0, 0) 88%)',
          filter: 'blur(36px)',
        }}
      />

      {/* Chat Mode upward-expanding center obsidian channel */}
      <motion.div
        className="absolute inset-0 origin-bottom"
        initial={false}
        animate={{
          opacity: isChat ? 1 : 0,
          y: isChat ? '0%' : '26%',
        }}
        transition={{ duration: 0.85, ease: EASE_EMBER }}
        style={{
          background:
            'radial-gradient(ellipse 92% 94% at 50% 56%, #050000 0%, rgba(5, 0, 0, 0.96) 56%, rgba(14, 2, 0, 0.82) 78%, rgba(34, 4, 0, 0.42) 100%)',
        }}
      />

      {/* Soft fine 6% film grain dither */}
      <div
        className="ember-grain absolute -inset-6 mix-blend-soft-light"
        style={{
          backgroundImage: GRAIN_URL,
          backgroundRepeat: 'repeat',
          backgroundSize: '160px 160px',
        }}
      />
    </div>
  );
};
