import React, { useEffect, useState } from 'react';

interface UserAvatarProps {
  src?: string;
  name?: string;
  className?: string;
  fallbackTextClassName?: string;
  /** Optional fallback image path (e.g. brand mark) instead of initial letter */
  fallbackMarkSrc?: string;
}

/**
 * Renders a user profile photo (including Google OAuth photoURLs) with
 * `referrerPolicy="no-referrer"` to avoid Google CDN 403 blocks and
 * gracefully falls back to a clean initial badge or mark if loading fails.
 */
export const UserAvatar: React.FC<UserAvatarProps> = ({
  src,
  name = 'Loga ML Ai',
  className = 'h-8 w-8',
  fallbackTextClassName = 'text-[12px]',
  fallbackMarkSrc,
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const initial = (name.trim().charAt(0) || 'L').toUpperCase();

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${className} shrink-0 rounded-full border border-white/[0.2] object-cover`}
      />
    );
  }

  if (fallbackMarkSrc) {
    return (
      <div
        className={`${className} flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white p-1.5 ring-1 ring-blue-500/20 shadow-[0_6px_18px_rgba(37,99,235,0.22)]`}
      >
        <img
          src={fallbackMarkSrc}
          alt={name}
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      aria-label={name}
      className={`${className} flex shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--ember-orange)_18%,transparent)] font-bold text-[var(--ember-orange)] ring-1 ring-[var(--ember-orange)]/35 ${fallbackTextClassName}`}
    >
      {initial}
    </div>
  );
};

export default UserAvatar;
