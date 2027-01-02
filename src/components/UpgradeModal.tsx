import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import React, {useEffect, useState} from 'react';
import {
  CHECKOUT_URL,
  PRO_FEATURE_LIST,
  PRO_FEATURES,
  isGumroadConfigured,
  isSafeCheckoutUrl,
} from '../config/license';
import {useLicense} from '../context/LicenseContext';
import {useAnimatedPresence} from '../hooks/useAnimatedPresence';

export const UpgradeModal: React.FC = () => {
  const {
    isPro,
    isDevBypass,
    licenseInfo,
    upgradeModalOpen,
    upgradeFeatureName,
    upgradeFeatureKey,
    closeUpgradeModal,
    openPrivacyModal,
    activateKey,
    deactivateKey,
  } = useLicense();

  const [tab, setTab] = useState<'unlock' | 'key'>('unlock');
  const [keyInput, setKeyInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);

  useEffect(() => {
    if (upgradeModalOpen) {
      setError(null);
      setSuccessMsg(null);
      setConfirmDeactivate(false);
      setTab(isPro ? 'key' : 'unlock');
    }
  }, [upgradeModalOpen, isPro]);

  useEffect(() => {
    if (!upgradeModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeUpgradeModal();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [upgradeModalOpen, closeUpgradeModal]);

  const modalPresence = useAnimatedPresence(upgradeModalOpen, {
    exitDurationMs: 150,
    enterDurationMs: 200,
  });

  if (!modalPresence.isMounted) return null;

  const focusedFeature = upgradeFeatureKey ? PRO_FEATURES[upgradeFeatureKey] : null;
  const checkoutReady = isSafeCheckoutUrl(CHECKOUT_URL) && !CHECKOUT_URL.includes('YOUR_PRODUCT_SLUG');

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      const res = await activateKey(keyInput);
      if (res.ok) {
        setKeyInput('');
        setSuccessMsg(
          res.license?.provider === 'gift'
            ? 'VIP gift key verified offline. FolioForge Pro is unlocked on this device.'
            : 'License verified and cached locally. FolioForge Pro now works offline!'
        );
      } else {
        setError(res.error ?? 'Could not activate that license key.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDeactivate = async () => {
    setBusy(true);
    try {
      await deactivateKey();
      setConfirmDeactivate(false);
      setSuccessMsg(
        'License removed from this browser. Your PDFs, notes, and backups remain completely safe.'
      );
      setError(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className={`fixed inset-0 z-[120] bg-[#0F172A]/65 backdrop-blur-xs flex items-center justify-center p-4 ${
        modalPresence.isExiting ? 'ff-modal-backdrop-exit' : 'ff-modal-backdrop-enter'
      }`}
      onClick={closeUpgradeModal}
      role="dialog"
      aria-modal="true"
      aria-label="FolioForge Pro"
    >
      <div
        onAnimationEnd={modalPresence.handleAnimationEnd}
        className={`w-full max-w-xl rounded-2xl border border-[#CBD5E1] dark:border-slate-700/80 bg-[#F8FAFC] dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F8FAFC] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] ${
          modalPresence.isExiting ? 'ff-modal-exit' : 'ff-modal-enter'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="relative bg-[#0F172A] text-[#F8FAFC] px-6 py-5 border-b border-slate-800">
          <button
            type="button"
            onClick={closeUpgradeModal}
            aria-label="Close upgrade dialog"
            className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#2997FF]/20 border border-[#2997FF]/40 text-[#2997FF] flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold tracking-tight">
                  FolioForge Pro
                </h2>
                {isPro && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[10px] font-semibold">
                    {isDevBypass ? 'DEV BYPASS' : 'ACTIVE'}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                {upgradeFeatureName
                  ? `Unlock “${upgradeFeatureName}” and all 6 Pro power suites.`
                  : 'One-time unlock. Works completely offline after activation.'}
              </p>
            </div>
          </div>

          {/* Tabs */}
          <div className="mt-4 inline-flex rounded-lg bg-slate-900 p-1 border border-slate-800">
            <button
              type="button"
              onClick={() => setTab('unlock')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                tab === 'unlock'
                  ? 'bg-[#2997FF] text-white shadow-xs'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Unlock Pro</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('key')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                tab === 'key'
                  ? 'bg-[#2997FF] text-white shadow-xs'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Enter License Key</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4">
          {tab === 'unlock' && (
            <>
              {focusedFeature && (
                <div className="rounded-xl border border-[#2997FF]/35 bg-[#2997FF]/8 dark:bg-[#2997FF]/12 p-3.5">
                  <div className="text-[11px] font-semibold text-[#1D78D8] dark:text-[#60B0FF] uppercase tracking-wider">
                    Selected Feature
                  </div>
                  <div className="text-sm font-semibold mt-0.5">
                    {focusedFeature.label}
                  </div>
                  <p className="text-xs text-[#334155] dark:text-slate-300 mt-1">
                    {focusedFeature.summary}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {PRO_FEATURE_LIST.map((feat) => {
                  const highlighted = feat.key === upgradeFeatureKey;
                  return (
                    <div
                      key={feat.key}
                      className={`rounded-lg border p-3 space-y-1 ${
                        highlighted
                          ? 'border-[#2997FF] bg-white dark:bg-slate-900 shadow-xs'
                          : 'border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-slate-900/60'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#2997FF] shrink-0 mt-0.5" />
                        <span className="text-xs font-semibold leading-snug">
                          {feat.shortLabel}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#475569] dark:text-slate-400 pl-5 leading-snug">
                        {feat.summary}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-xl bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold">
                    One-time purchase · Zero subscriptions
                  </div>
                  <p className="text-[11px] text-[#475569] dark:text-slate-400 mt-0.5">
                    All PDFs, notes & Safety Vault backups stay free and local forever.
                  </p>
                </div>
                {checkoutReady ? (
                  <a
                    href={CHECKOUT_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#2997FF] hover:bg-[#1E82E6] text-white text-xs font-semibold shadow-sm whitespace-nowrap transition-colors"
                  >
                    <span>Get License Key</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => setTab('key')}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#2997FF] hover:bg-[#1E82E6] text-white text-xs font-semibold shadow-sm whitespace-nowrap cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Enter License Key</span>
                  </button>
                )}
              </div>

              {!checkoutReady && (
                <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-lg px-3 py-2">
                  Checkout link placeholder active. Set <code className="font-mono">CHECKOUT_URL</code> and <code className="font-mono">GUMROAD_PRODUCT_ID</code> in <code className="font-mono">src/config/license.ts</code> before publishing.
                </p>
              )}

              <button
                type="button"
                onClick={() => setTab('key')}
                className="w-full text-center text-xs text-[#1D78D8] dark:text-[#60B0FF] hover:underline cursor-pointer"
              >
                Already have a Gumroad or VIP gift key? Enter it here →
              </button>
            </>
          )}

          {tab === 'key' && (
            <div className="space-y-4">
              {isPro && (licenseInfo?.status === 'active' || isDevBypass) && (
                <div className="rounded-xl border border-emerald-300 dark:border-emerald-700/70 bg-emerald-50 dark:bg-emerald-950/35 p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <div className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                        {isDevBypass
                          ? 'Developer Bypass Active (VITE_DEV_PRO=true)'
                          : 'FolioForge Pro is Active on This Device'}
                      </div>
                    </div>
                  </div>
                  {licenseInfo && (
                    <div className="text-[11.5px] text-emerald-900/85 dark:text-emerald-100/80 space-y-0.5 pl-6">
                      <div>
                        Key:{' '}
                        <span className="font-mono">{licenseInfo.keyDisplay}</span>{' '}
                        ({licenseInfo.provider === 'gift' ? 'Offline VIP Gift' : 'Gumroad'})
                      </div>
                      {licenseInfo.email && <div>Email: {licenseInfo.email}</div>}
                      <div>
                        Activated:{' '}
                        {new Date(licenseInfo.activatedAt).toLocaleDateString()}
                      </div>
                    </div>
                  )}

                  {licenseInfo && !isDevBypass && (
                    <div className="pl-6 pt-1">
                      {!confirmDeactivate ? (
                        <button
                          type="button"
                          onClick={() => setConfirmDeactivate(true)}
                          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-rose-700 dark:text-rose-300 hover:underline cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Deactivate license on this browser</span>
                        </button>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <span className="text-[11px] text-rose-800 dark:text-rose-200">
                            Remove cached key? Your PDFs & notes stay untouched.
                          </span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDeactivate()}
                            className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeactivate(false)}
                            className="px-2.5 py-1 rounded border border-[#CBD5E1] dark:border-slate-600 text-[11px] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {licenseInfo?.status === 'refunded' && (
                <div
                  data-testid="upgrade-refunded-banner"
                  className="rounded-xl border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/35 p-4 space-y-1.5"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
                    <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>License Expired or Refunded</span>
                  </div>
                  <p className="text-[11.5px] leading-snug text-amber-900/85 dark:text-amber-100/80 pl-6">
                    Cached key <span className="font-mono">{licenseInfo.keyDisplay}</span> is no longer active. All of your PDFs, notes, and backups remain completely safe and editable—enter an active key below to re-enable Pro tools.
                  </p>
                </div>
              )}

              <form onSubmit={(e) => void handleActivate(e)} className="space-y-3">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#0F172A] dark:text-slate-200">
                    Gumroad License Key or Offline VIP Key
                  </span>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={keyInput}
                      onChange={(e) => setKeyInput(e.target.value)}
                      placeholder="XXXXXXXX-XXXXXXXX-XXXX or FF-VIP-XXXX-XXXX"
                      autoComplete="off"
                      spellCheck={false}
                      className="w-full rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2.5 text-xs font-mono text-[#0F172A] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2997FF]"
                    />
                  </div>
                </label>

                {error && (
                  <div className="flex items-start gap-2 rounded-lg border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/35 px-3 py-2.5 text-xs text-rose-800 dark:text-rose-200">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                {successMsg && (
                  <div className="flex items-start gap-2 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/35 px-3 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{successMsg}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy || !keyInput.trim()}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#2997FF] hover:bg-[#1E82E6] disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {busy ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Verifying key…</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>{isPro ? 'Replace / Re-verify Key' : 'Activate License Key'}</span>
                    </>
                  )}
                </button>
              </form>

              <p className="text-[11px] text-[#64748B] dark:text-slate-400 leading-relaxed">
                Gumroad keys require one brief online check and then work completely offline
                (silently re-checked only when online after 7 days). Offline{' '}
                <span className="font-mono">FF-VIP-</span> keys verify immediately on-device
                with zero internet.
                {!isGumroadConfigured() && (
                  <span className="block mt-1 text-amber-700 dark:text-amber-300">
                    Setup note: Gumroad Product ID is still using its placeholder value.
                  </span>
                )}
              </p>
            </div>
          )}
        </div>

        {/* Footer / Trust bar */}
        <div className="px-6 py-3 bg-white dark:bg-slate-950 border-t border-[#E2E8F0] dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#475569] dark:text-slate-400">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>PDFs & notes stay 100% local in your browser</span>
          </div>
          <button
            type="button"
            onClick={openPrivacyModal}
            className="text-[#1D78D8] dark:text-[#60B0FF] hover:underline cursor-pointer font-medium"
          >
            Privacy & Terms
          </button>
        </div>
      </div>
    </div>
  );
};
