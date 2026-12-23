import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Laptop,
  LogOut,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { ActiveSession, TwoFactorConfig } from '../../types/ember';
import { HoldButton } from '../HoldButton';
import {
  buildOtpAuthUri,
  generateBase32Secret,
  verifyTotpCode,
} from '../../lib/totp';

interface SecuritySectionProps {
  accountEmail: string;
  sessions: ActiveSession[];
  twoFactor: TwoFactorConfig;
  onRevokeSession: (id: string) => Promise<void> | void;
  onSignOutAllDevices: () => Promise<void> | void;
  onSaveTwoFactor: (next: TwoFactorConfig) => Promise<void> | void;
  onShowSaved: (msg?: string) => void;
}

export const SecuritySection: React.FC<SecuritySectionProps> = ({
  accountEmail,
  sessions,
  twoFactor,
  onRevokeSession,
  onSignOutAllDevices,
  onSaveTwoFactor,
  onShowSaved,
}) => {
  const [setupSecret, setSetupSecret] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [otpInput, setOtpInput] = useState<string>('');
  const [disableOtpInput, setDisableOtpInput] = useState<string>('');
  const [showDisablePrompt, setShowDisablePrompt] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  useEffect(() => {
    if (!setupSecret) {
      setQrDataUrl('');
      return;
    }
    const uri = buildOtpAuthUri(accountEmail, setupSecret);
    QRCode.toDataURL(uri, {
      width: 180,
      margin: 2,
      color: { dark: '#050000', light: '#FFF8F2' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [setupSecret, accountEmail]);

  const handleStart2FaSetup = () => {
    setOtpError(null);
    setOtpInput('');
    setSetupSecret(generateBase32Secret(16));
  };

  const handleConfirmEnable2Fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpError(null);
    const valid = await verifyTotpCode(setupSecret, otpInput);
    if (!valid) {
      setOtpError('Invalid 6-digit code. Check the code in your authenticator app and try again.');
      return;
    }
    await onSaveTwoFactor({
      enabled: true,
      secretBase32: setupSecret,
      verifiedAt: Date.now(),
    });
    setSetupSecret('');
    setOtpInput('');
    onShowSaved('Two-step verification enabled');
  };

  const handleDisable2Fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpError(null);
    const valid = await verifyTotpCode(twoFactor.secretBase32, disableOtpInput);
    if (!valid) {
      setOtpError('Enter the current 6-digit code from your authenticator app to disable 2FA.');
      return;
    }
    await onSaveTwoFactor({ enabled: false, secretBase32: '' });
    setDisableOtpInput('');
    setShowDisablePrompt(false);
    onShowSaved('Two-step verification disabled');
  };

  const handleCopySecret = async () => {
    if (!setupSecret) return;
    try {
      await navigator.clipboard.writeText(setupSecret);
      setCopiedSecret(true);
      window.setTimeout(() => setCopiedSecret(false), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-5">
      {/* Two-Step Verification (TOTP Authenticator App) */}
      <div className="rounded-[20px] border border-white/[0.08] bg-white/[0.03] p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#F07A00]" />
            <div>
              <p className="text-[13.5px] font-medium text-[#F7EFEA]">
                Two-step verification (Authenticator app)
              </p>
              <p className="mt-0.5 text-[12px] text-[#F7EFEA]/50">
                RFC 6238 6-digit TOTP verification for Google Authenticator, 1Password, or Authy.
              </p>
            </div>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
              twoFactor.enabled
                ? 'bg-[#F07A00]/20 text-[#F07A00]'
                : 'bg-white/[0.08] text-[#F7EFEA]/55'
            }`}
          >
            {twoFactor.enabled ? 'Enabled' : 'Off'}
          </span>
        </div>

        {!twoFactor.enabled && !setupSecret && (
          <button
            type="button"
            onClick={handleStart2FaSetup}
            className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#F07A00] px-4 text-[12.5px] font-medium text-[#050000] hover:brightness-110"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Set up authenticator</span>
          </button>
        )}

        {!twoFactor.enabled && setupSecret && (
          <form onSubmit={(e) => void handleConfirmEnable2Fa(e)} className="mt-4 space-y-3 border-t border-white/[0.08] pt-3.5">
            <div className="flex flex-col items-start gap-4 sm:flex-row">
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt="Authenticator QR Code"
                  className="h-[140px] w-[140px] shrink-0 rounded-[14px] border border-white/[0.15] bg-[#FFF8F2] p-1"
                />
              )}
              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-[12.5px] text-[#F7EFEA]/85">
                  1. Scan the QR code with your authenticator app, or enter this manual setup key:
                </p>
                <div className="flex items-center gap-2 rounded-[12px] border border-white/[0.1] bg-black/50 px-3 py-2">
                  <code className="flex-1 truncate text-[12.5px] font-medium tracking-wider text-[#F07A00]">
                    {setupSecret}
                  </code>
                  <button
                    type="button"
                    aria-label="Copy secret key"
                    onClick={() => void handleCopySecret()}
                    className="inline-flex items-center gap-1 text-[11px] text-[#F7EFEA]/75 hover:text-[#F7EFEA]"
                  >
                    {copiedSecret ? <Check className="h-3.5 w-3.5 text-[#F07A00]" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedSecret ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <p className="text-[12px] text-[#F7EFEA]/60">
                  2. Enter the 6-digit code shown in your app to verify &amp; enable:
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpInput}
                    onChange={(e) => {
                      setOtpInput(e.target.value);
                      setOtpError(null);
                    }}
                    placeholder="6-digit code"
                    aria-label="Authenticator 6-digit code"
                    className="min-h-[42px] w-[150px] rounded-[12px] border border-white/[0.12] bg-black/55 px-3 text-center text-[14px] tracking-[0.2em] text-[#F7EFEA] tabular-nums focus:border-[#F07A00]/65 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="min-h-[42px] rounded-full bg-[#F07A00] px-4 text-[12.5px] font-medium text-[#050000]"
                  >
                    Verify &amp; Enable
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSetupSecret('');
                      setOtpError(null);
                    }}
                    className="min-h-[42px] rounded-full bg-white/[0.08] px-3 text-[12px] text-[#F7EFEA]/80"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>

            {otpError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[12px] border border-[#FF6B4A]/30 bg-[#3B0802]/75 px-3 py-2 text-[12px] text-[#FFB59E]"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF8559]" />
                <span>{otpError}</span>
              </div>
            )}
          </form>
        )}

        {twoFactor.enabled && (
          <div className="mt-3 space-y-2.5 border-t border-white/[0.06] pt-3">
            <p className="inline-flex items-center gap-1.5 text-[12px] text-[#F7EFEA]/75">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#F07A00]" />
              <span>
                Authenticator active{' '}
                {twoFactor.verifiedAt
                  ? `(verified ${new Date(twoFactor.verifiedAt).toLocaleDateString()})`
                  : ''}
              </span>
            </p>

            {!showDisablePrompt ? (
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setShowDisablePrompt(true);
                    setOtpError(null);
                  }}
                  className="inline-flex min-h-[36px] items-center rounded-full border border-[#FF6B4A]/25 bg-[#3D0803]/60 px-3.5 text-[12px] font-medium text-[#FF9B82] hover:bg-[#570B04]"
                >
                  Disable two-step verification
                </button>
              </div>
            ) : (
              <form onSubmit={(e) => void handleDisable2Fa(e)} className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={disableOtpInput}
                    onChange={(e) => {
                      setDisableOtpInput(e.target.value);
                      setOtpError(null);
                    }}
                    placeholder="Enter 6-digit code"
                    aria-label="Enter 6-digit code to disable 2FA"
                    className="min-h-[40px] w-[160px] rounded-[12px] border border-white/[0.12] bg-black/55 px-3 text-center text-[13px] tracking-[0.18em] text-[#F7EFEA] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="min-h-[40px] rounded-full bg-[#D93A00] px-4 text-[12px] font-medium text-white"
                  >
                    Confirm disable
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDisablePrompt(false);
                      setOtpError(null);
                    }}
                    className="min-h-[40px] rounded-full bg-white/[0.08] px-3 text-[12px] text-[#F7EFEA]/80"
                  >
                    Cancel
                  </button>
                </div>
                {otpError && (
                  <p role="alert" className="text-[12px] text-[#FF8C73]">
                    {otpError}
                  </p>
                )}
              </form>
            )}
          </div>
        )}
      </div>

      {/* Active Sessions */}
      <div className="rounded-[20px] border border-white/[0.08] bg-white/[0.03] p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[13.5px] font-medium text-[#F7EFEA]">
              Active sessions ({sessions.length})
            </p>
            <p className="text-[11.5px] text-[#F7EFEA]/50">
              Tracked across tabs and browser instances in this profile.
            </p>
          </div>
        </div>

        <div className="mt-3 space-y-2">
          {sessions.length === 0 ? (
            <p className="text-[12px] text-[#F7EFEA]/50">No active sessions recorded.</p>
          ) : (
            sessions.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-2 rounded-[14px] border border-white/[0.08] bg-black/35 px-3 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Laptop className="h-4 w-4 shrink-0 text-[#F07A00]" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-[12.5px] font-medium text-[#F7EFEA]">
                        {s.browserLabel}
                      </span>
                      {s.isCurrent && (
                        <span className="rounded-full bg-[#F07A00]/20 px-2 py-0.5 text-[10px] font-medium text-[#F07A00]">
                          Current
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#F7EFEA]/45">
                      {s.deviceLabel} · Active {new Date(s.lastActiveAt).toLocaleTimeString()}
                    </p>
                  </div>
                </div>

                {!s.isCurrent && (
                  <button
                    type="button"
                    aria-label={`Revoke ${s.browserLabel}`}
                    onClick={() => {
                      void onRevokeSession(s.id);
                      onShowSaved('Session revoked');
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[#FF8C73] hover:bg-[#3B0802]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        <div className="mt-3">
          <HoldButton
            fullWidth
            doneLabel="Signed out"
            backgroundColor="#27272a"
            fillColor="#dc3745"
            textColor="#FF8C73"
            fillTextColor="#ffffff"
            borderColor="rgba(255, 94, 58, 0.28)"
            size="md"
            radius={14}
            fillDirection="right"
            holdTime={2000}
            releaseTime={200}
            pressScale={0.97}
            wave
            waveAmplitude={6}
            glow
            resetAfter={1200}
            icon={<LogOut className="h-4 w-4 shrink-0" />}
            ariaLabel="Hold to sign out of all devices"
            onHold={() => void onSignOutAllDevices()}
          >
            Hold to sign out all devices
          </HoldButton>
        </div>
      </div>
    </div>
  );
};
