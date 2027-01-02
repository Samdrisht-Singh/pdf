import {Database, HardDrive, KeyRound, ShieldCheck, X} from 'lucide-react';
import React, {useEffect} from 'react';
import {useLicense} from '../context/LicenseContext';
import {useAnimatedPresence} from '../hooks/useAnimatedPresence';

export const PrivacyTrustModal: React.FC = () => {
  const {privacyModalOpen, closePrivacyModal} = useLicense();
  const modalPresence = useAnimatedPresence(privacyModalOpen, {
    exitDurationMs: 145,
    enterDurationMs: 190,
  });

  useEffect(() => {
    if (!privacyModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePrivacyModal();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [privacyModalOpen, closePrivacyModal]);

  if (!modalPresence.isMounted) return null;

  return (
    <div
      className={`fixed inset-0 z-[130] bg-[#0F172A]/65 backdrop-blur-xs flex items-center justify-center p-4 ${
        modalPresence.isExiting
          ? 'ff-modal-backdrop-exit pointer-events-none'
          : 'ff-modal-backdrop-enter'
      }`}
      onClick={closePrivacyModal}
      role="dialog"
      aria-modal="true"
      aria-label="Privacy and Local Data Policy"
    >
      <div
        onAnimationEnd={modalPresence.handleAnimationEnd}
        className={`w-full max-w-lg rounded-2xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F8FAFC] dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F8FAFC] shadow-2xl overflow-hidden ${
          modalPresence.isExiting ? 'ff-modal-exit' : 'ff-modal-enter'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#0F172A] text-[#F8FAFC] px-5 py-4 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#2997FF]" />
            <h2 className="text-sm font-semibold">Privacy, Local Storage & Terms</h2>
          </div>
          <button
            type="button"
            onClick={closePrivacyModal}
            aria-label="Close privacy dialog"
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5 text-xs text-[#334155] dark:text-slate-300 leading-relaxed">
          <div className="flex items-start gap-3 rounded-lg bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 p-3">
            <Database className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                Your PDFs and notes never leave your device
              </div>
              <p className="mt-0.5">
                All opened PDFs, highlights, stylus ink, annotations, notebooks, and
                backups are stored strictly inside your browser&apos;s local IndexedDB.
                FolioForge has no document server and never uploads your files.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-lg bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 p-3">
            <KeyRound className="w-4 h-4 text-[#2997FF] shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                License verification only sends the key you enter
              </div>
              <p className="mt-0.5">
                When you choose to activate a Gumroad license key, only that key and
                product ID are sent to <span className="font-mono">api.gumroad.com</span>{' '}
                to verify purchase status. Once activated, it is cached locally for
                offline use and silently re-checked only when online after 7 days.
                Offline VIP gift keys are checked locally via SHA-256 with zero network
                calls.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-lg bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 p-3">
            <HardDrive className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                Zero lock-in guarantee
              </div>
              <p className="mt-0.5">
                Local backups, Working Copy snapshots, and Safety Vault folder
                mirroring remain free forever. Even if a Pro license is deactivated,
                your existing PDFs, notes, and saved notebooks stay readable and safe.
              </p>
            </div>
          </div>

          <p className="text-[11px] text-[#64748B] dark:text-slate-400">
            License terms: One-time FolioForge Pro unlock grants personal use across your
            own browsers/devices. Refunds or chargebacks disable future Pro unlocks for
            that license key on the next online check.
          </p>
        </div>

        <div className="px-5 py-3 bg-white dark:bg-slate-950 border-t border-[#E2E8F0] dark:border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={closePrivacyModal}
            className="px-4 py-1.5 rounded-lg bg-[#0F172A] dark:bg-[#2997FF] text-white text-xs font-semibold cursor-pointer hover:opacity-90"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};
