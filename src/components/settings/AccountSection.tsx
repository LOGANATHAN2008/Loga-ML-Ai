import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Cloud,
  KeyRound,
  LogOut,
  RefreshCw,
  Trash2,
  User,
} from 'lucide-react';
import { AccountProfile, TwoFactorConfig } from '../../types/ember';
import { CloudSyncStatus } from '../../lib/cloudSync';
import { generateSaltHex, hashPasswordLocal, verifyTotpCode } from '../../lib/totp';
import { HoldButton } from '../HoldButton';
import { UserAvatar } from '../UserAvatar';

interface AccountSectionProps {
  profile: AccountProfile;
  twoFactor: TwoFactorConfig;
  syncStatus?: CloudSyncStatus;
  onSyncNow?: () => Promise<void> | void;
  onUpdateProfile: (next: AccountProfile) => Promise<void> | void;
  onLogout: () => void;
  onDeleteAccount: () => Promise<void> | void;
  onShowSaved: (msg?: string) => void;
}

const WORK_PRESETS = ['Software Engineer', 'Designer', 'Founder', 'Student', 'Researcher'];

function resizeImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(reader.result ?? '');
    };
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
}

export const AccountSection: React.FC<AccountSectionProps> = ({
  profile,
  twoFactor,
  syncStatus,
  onSyncNow,
  onUpdateProfile,
  onLogout,
  onDeleteAccount,
  onShowSaved,
}) => {
  const [fullName, setFullName] = useState(profile.fullName);
  const [callMe, setCallMe] = useState(profile.callMe);
  const [workType, setWorkType] = useState(profile.workType);
  const [email, setEmail] = useState(profile.email);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSaved, setPasswordSaved] = useState(false);

  // Delete account confirmation state
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setFullName(profile.fullName);
    setCallMe(profile.callMe);
    setWorkType(profile.workType);
    setEmail(profile.email);
  }, [profile]);

  const commitProfilePatch = async (patch: Partial<AccountProfile>, toastText = 'Saved') => {
    const next: AccountProfile = {
      ...profile,
      fullName,
      callMe,
      workType,
      email,
      ...patch,
      updatedAt: Date.now(),
    };
    await onUpdateProfile(next);
    onShowSaved(toastText);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError(null);
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      setPhotoError('Please choose a PNG, JPG, or WebP photo.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setPhotoError('Photo must be 4 MB or smaller.');
      return;
    }
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      await commitProfilePatch({ avatarDataUrl: dataUrl }, 'Photo updated');
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Could not process image.');
    }
  };

  const handleEmailSave = async (val: string) => {
    const clean = val.trim();
    if (clean && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setEmailError('Enter a valid email address (e.g. name@example.com).');
      return;
    }
    setEmailError(null);
    await commitProfilePatch({ email: clean });
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSaved(false);

    if (profile.passwordHash) {
      if (!currentPassword) {
        setPasswordError('Enter your current password first.');
        return;
      }
      const attempt = await hashPasswordLocal(currentPassword, profile.passwordSalt);
      if (attempt !== profile.passwordHash) {
        setPasswordError('Current password does not match.');
        return;
      }
    }

    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }

    if (twoFactor.enabled && twoFactor.secretBase32) {
      const okTotp = await verifyTotpCode(twoFactor.secretBase32, totpCode);
      if (!okTotp) {
        setPasswordError('Enter the 6-digit code from your authenticator app.');
        return;
      }
    }

    const salt = generateSaltHex(16);
    const hash = await hashPasswordLocal(newPassword, salt);
    await commitProfilePatch({ passwordSalt: salt, passwordHash: hash }, 'Password updated');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setTotpCode('');
    setPasswordSaved(true);
  };

  const handleConfirmDeleteAccount = async () => {
    setDeleteError(null);
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      setDeleteError('Type DELETE in all caps to confirm account deletion.');
      return;
    }
    await onDeleteAccount();
  };

  return (
    <div className="space-y-5">
      {/* Photo Upload */}
      <div className="rounded-[20px] border border-white/[0.08] bg-white/[0.03] p-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/[0.14] bg-[#240602]">
            {profile.avatarDataUrl ? (
              <UserAvatar
                src={profile.avatarDataUrl}
                name={fullName || callMe || 'Profile photo'}
                className="h-16 w-16"
                fallbackTextClassName="text-[20px]"
              />
            ) : (
              <User className="h-7 w-7 text-[#F07A00]" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-medium text-[#F7EFEA]">Profile photo</p>
            <p className="text-[12px] text-[#F7EFEA]/50">
              Stored locally in your browser. Used in greetings and sidebar.
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handlePhotoUpload(e)}
                className="hidden"
                aria-label="Upload profile photo"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#F07A00] px-3.5 text-[12px] font-medium text-[#050000] hover:brightness-110"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>Upload photo</span>
              </button>
              {profile.avatarDataUrl && (
                <button
                  type="button"
                  onClick={() => void commitProfilePatch({ avatarDataUrl: '' }, 'Photo removed')}
                  className="inline-flex min-h-[36px] items-center rounded-full bg-white/[0.08] px-3.5 text-[12px] font-medium text-[#F7EFEA]/80 hover:bg-white/[0.14]"
                >
                  Remove photo
                </button>
              )}
            </div>
            {photoError && (
              <p role="alert" className="mt-2 text-[12px] text-[#FF8C73]">
                {photoError}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Identity & Context Fields */}
      <div className="space-y-4 rounded-[20px] border border-white/[0.08] bg-white/[0.03] p-4">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="ember-full-name" className="block text-[12.5px] font-medium text-[#F7EFEA]/85">
              Full name
            </label>
            <input
              id="ember-full-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              onBlur={() => {
                if (fullName !== profile.fullName) {
                  void commitProfilePatch({ fullName: fullName.trim() });
                }
              }}
              placeholder="e.g. Aarav Kumar"
              className="mt-1.5 min-h-[42px] w-full rounded-[14px] border border-white/[0.1] bg-black/50 px-3 text-[13.5px] text-[#F7EFEA] placeholder:text-[#F7EFEA]/35 focus:border-[#F07A00]/65 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="ember-call-me" className="block text-[12.5px] font-medium text-[#F7EFEA]/85">
              What Loga ML Ai should call me
            </label>
            <input
              id="ember-call-me"
              type="text"
              value={callMe}
              onChange={(e) => setCallMe(e.target.value)}
              onBlur={() => {
                if (callMe !== profile.callMe) {
                  void commitProfilePatch({ callMe: callMe.trim() });
                }
              }}
              placeholder="e.g. Logan"
              className="mt-1.5 min-h-[42px] w-full rounded-[14px] border border-white/[0.1] bg-black/50 px-3 text-[13.5px] text-[#F7EFEA] placeholder:text-[#F7EFEA]/35 focus:border-[#F07A00]/65 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="ember-email" className="block text-[12.5px] font-medium text-[#F7EFEA]/85">
            Email
          </label>
          <input
            id="ember-email"
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (emailError) setEmailError(null);
            }}
            onBlur={() => void handleEmailSave(email)}
            placeholder="you@example.com"
            className="mt-1.5 min-h-[42px] w-full rounded-[14px] border border-white/[0.1] bg-black/50 px-3 text-[13.5px] text-[#F7EFEA] placeholder:text-[#F7EFEA]/35 focus:border-[#F07A00]/65 focus:outline-none"
          />
          {emailError && (
            <p role="alert" className="mt-1.5 text-[12px] text-[#FF8C73]">
              {emailError}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="ember-work-type" className="block text-[12.5px] font-medium text-[#F7EFEA]/85">
            Work type
          </label>
          <input
            id="ember-work-type"
            type="text"
            value={workType}
            onChange={(e) => setWorkType(e.target.value)}
            onBlur={() => {
              if (workType !== profile.workType) {
                void commitProfilePatch({ workType: workType.trim() });
              }
            }}
            placeholder="Select below or enter your field"
            className="mt-1.5 min-h-[42px] w-full rounded-[14px] border border-white/[0.1] bg-black/50 px-3 text-[13.5px] text-[#F7EFEA] placeholder:text-[#F7EFEA]/35 focus:border-[#F07A00]/65 focus:outline-none"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {WORK_PRESETS.map((preset) => {
              const active = workType === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setWorkType(preset);
                    void commitProfilePatch({ workType: preset });
                  }}
                  className={`rounded-full px-3 py-1 text-[11.5px] font-medium transition-colors ${
                    active
                      ? 'bg-[#F07A00] text-[#050000]'
                      : 'bg-white/[0.06] text-[#F7EFEA]/75 ring-1 ring-white/[0.08] hover:bg-white/[0.12]'
                  }`}
                >
                  {preset}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[11.5px] text-[#F7EFEA]/45">
            Preferred name and work type are sent with each prompt so Loga ML Ai tailors replies directly to you.
          </p>
        </div>
      </div>

      {/* Change Password */}
      <form
        onSubmit={(e) => void handlePasswordSubmit(e)}
        className="space-y-3 rounded-[20px] border border-white/[0.08] bg-white/[0.03] p-4"
      >
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[13.5px] font-medium text-[#F7EFEA]">
              {profile.passwordHash ? 'Change password' : 'Set local profile password'}
            </p>
            <p className="text-[11.5px] text-[#F7EFEA]/45">
              Hashed locally with SHA-256 via Web Crypto API.
            </p>
          </div>
          <KeyRound className="h-4 w-4 text-[#F07A00]" />
        </div>

        {profile.passwordHash && (
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Current password"
            aria-label="Current password"
            className="min-h-[42px] w-full rounded-[14px] border border-white/[0.1] bg-black/50 px-3 text-[13px] text-[#F7EFEA] placeholder:text-[#F7EFEA]/35 focus:border-[#F07A00]/65 focus:outline-none"
          />
        )}

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New password (8+ chars)"
            aria-label="New password"
            className="min-h-[42px] w-full rounded-[14px] border border-white/[0.1] bg-black/50 px-3 text-[13px] text-[#F7EFEA] placeholder:text-[#F7EFEA]/35 focus:border-[#F07A00]/65 focus:outline-none"
          />
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Confirm new password"
            aria-label="Confirm new password"
            className="min-h-[42px] w-full rounded-[14px] border border-white/[0.1] bg-black/50 px-3 text-[13px] text-[#F7EFEA] placeholder:text-[#F7EFEA]/35 focus:border-[#F07A00]/65 focus:outline-none"
          />
        </div>

        {twoFactor.enabled && (
          <input
            type="text"
            inputMode="numeric"
            value={totpCode}
            onChange={(e) => setTotpCode(e.target.value)}
            placeholder="6-digit authenticator code (2FA active)"
            aria-label="6-digit authenticator code"
            className="min-h-[42px] w-full rounded-[14px] border border-white/[0.1] bg-black/50 px-3 text-[13px] text-[#F7EFEA] placeholder:text-[#F7EFEA]/35 focus:border-[#F07A00]/65 focus:outline-none"
          />
        )}

        {passwordError && (
          <p role="alert" className="text-[12px] text-[#FF8C73]">
            {passwordError}
          </p>
        )}
        {passwordSaved && (
          <p className="inline-flex items-center gap-1.5 text-[12px] text-[#F07A00]">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Password updated securely.</span>
          </p>
        )}

        <button
          type="submit"
          className="inline-flex min-h-[40px] items-center rounded-full bg-white/[0.1] px-4 text-[12.5px] font-medium text-[#F7EFEA] hover:bg-white/[0.16]"
        >
          {profile.passwordHash ? 'Update password' : 'Set password'}
        </button>
      </form>

      {/* Cloud Chat Sync */}
      {onSyncNow && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] p-4">
          <div className="flex items-start gap-2.5 min-w-0">
            <Cloud className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ember-orange)]" />
            <div className="min-w-0">
              <p className="text-[13.5px] font-semibold text-[var(--ember-text)]">
                Cloud Chat Sync
              </p>
              <p className="mt-0.5 text-[12px] text-[var(--ember-text-muted)]">
                {syncStatus?.state === 'syncing'
                  ? 'Syncing chats between web and app…'
                  : syncStatus?.state === 'synced'
                    ? `Synced${syncStatus.lastSyncedAt ? ` · ${new Date(syncStatus.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}`
                    : syncStatus?.message || 'Keep chat history synced across website & Android app.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={syncStatus?.state === 'syncing'}
            onClick={() => void onSyncNow()}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full bg-[var(--ember-pill-bg)] px-4 text-[12.5px] font-semibold text-[var(--ember-text)] hover:brightness-95 disabled:opacity-55"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[var(--ember-orange)] ${syncStatus?.state === 'syncing' ? 'animate-spin' : ''}`} />
            <span>{syncStatus?.state === 'syncing' ? 'Syncing…' : 'Sync now'}</span>
          </button>
        </div>
      )}

      {/* Log Out & Delete Account */}
      <div className="space-y-3 rounded-[20px] border border-white/[0.08] bg-white/[0.03] p-4">
        <HoldButton
          fullWidth
          size="md"
          radius={14}
          fillDirection="right"
          backgroundColor="#27272a"
          borderColor="rgba(255,255,255,0.12)"
          fillColor="#dc3745"
          textColor="#f5f5f5"
          fillTextColor="#ffffff"
          holdTime={2000}
          releaseTime={200}
          pressScale={0.97}
          wave
          waveAmplitude={6}
          glow
          resetAfter={1200}
          doneLabel="Logged out"
          icon={<LogOut className="h-4 w-4 shrink-0 text-[#F07A00]" />}
          ariaLabel="Hold to log out"
          onHold={onLogout}
        >
          Hold to log out
        </HoldButton>

        {!confirmDeleteOpen ? (
          <button
            type="button"
            onClick={() => {
              setConfirmDeleteOpen(true);
              setDeleteConfirmText('');
              setDeleteError(null);
            }}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[14px] border border-rose-500/30 bg-rose-500/10 px-4 text-[13px] font-medium text-rose-500 hover:bg-rose-500/20"
          >
            <Trash2 className="h-4 w-4" />
            <span>Delete account</span>
          </button>
        ) : (
          <div className="rounded-[16px] border border-rose-500/35 bg-rose-500/10 p-3.5 space-y-2.5">
            <div className="flex items-start gap-2 text-[12px] text-[var(--ember-text)]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
              <span>
                This permanently removes your profile, chats, memories, usage history, and API keys from this browser. Type <strong>DELETE</strong> to confirm.
              </span>
            </div>
            <input
              type="text"
              value={deleteConfirmText}
              onChange={(e) => {
                setDeleteConfirmText(e.target.value);
                setDeleteError(null);
              }}
              placeholder="Type DELETE"
              aria-label="Confirm DELETE account"
              className="min-h-[40px] w-full rounded-[12px] border border-white/[0.15] bg-black/60 px-3 text-[13px] text-[#F7EFEA] placeholder:text-[#F7EFEA]/35 focus:outline-none"
            />
            {deleteError && (
              <p role="alert" className="text-[12px] text-[#FF8C73]">
                {deleteError}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void handleConfirmDeleteAccount()}
                className="min-h-[40px] flex-1 rounded-full bg-[#D93A00] px-4 text-[12.5px] font-medium text-white hover:bg-[#F07A00]"
              >
                Confirm delete account
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="min-h-[40px] rounded-full bg-white/[0.08] px-4 text-[12.5px] font-medium text-[#F7EFEA]/85 hover:bg-white/[0.14]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
