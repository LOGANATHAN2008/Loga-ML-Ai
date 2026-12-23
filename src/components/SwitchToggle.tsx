import React from 'react';
import { motion } from 'framer-motion';

interface SwitchToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  ariaLabel: string;
}

export const SwitchToggle: React.FC<SwitchToggleProps> = ({
  checked,
  onChange,
  disabled = false,
  ariaLabel,
}) => {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => {
        if (!disabled) onChange(!checked);
      }}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-[var(--ember-orange)] ${
        checked
          ? 'bg-[var(--ember-orange)] shadow-[0_0_14px_color-mix(in_srgb,var(--ember-orange)_45%,transparent)]'
          : 'bg-[var(--ember-pill-bg)] ring-1 ring-[var(--ember-glass-border)]'
      } ${disabled ? 'cursor-not-allowed opacity-45' : 'cursor-pointer'}`}
    >
      <motion.span
        layout
        transition={{ type: 'spring', stiffness: 480, damping: 32 }}
        className="block h-6 w-6 rounded-full bg-white shadow-md"
        style={{ marginLeft: checked ? 'auto' : '0px' }}
      />
    </button>
  );
};
