import {Lock, Sparkles} from 'lucide-react';
import React from 'react';
import {PRO_FEATURES, type ProFeatureKey} from '../config/license';
import {useLicense} from '../context/LicenseContext';

interface ProBadgeProps {
  compact?: boolean;
  variant?: 'lock' | 'sparkle';
  className?: string;
}

export const ProBadge: React.FC<ProBadgeProps> = ({
  compact = false,
  variant = 'lock',
  className = '',
}) => {
  const Icon = variant === 'sparkle' ? Sparkles : Lock;
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded bg-[#2997FF]/12 text-[#1D78D8] dark:bg-[#2997FF]/20 dark:text-[#60B0FF] border border-[#2997FF]/25 font-semibold uppercase tracking-wide shrink-0 ${
        compact ? 'px-1 py-[1px] text-[8.5px]' : 'px-1.5 py-[1px] text-[9.5px]'
      } ${className}`}
    >
      <Icon className={compact ? 'w-2.5 h-2.5' : 'w-2.5 h-2.5'} />
      <span>PRO</span>
    </span>
  );
};

interface ProFeatureGateCardProps {
  featureKey: ProFeatureKey;
  title?: string;
  description?: string;
  preserveNote?: string;
  className?: string;
}

/**
 * Calm non-destructive lock card used inside full-panel Pro studios.
 * Never deletes or hides existing saved user data.
 */
export const ProFeatureGateCard: React.FC<ProFeatureGateCardProps> = ({
  featureKey,
  title,
  description,
  preserveNote = 'All your PDFs, annotations, and saved notes stay 100% readable and safe on this device.',
  className = '',
}) => {
  const {openUpgradeModal} = useLicense();
  const meta = PRO_FEATURES[featureKey];

  return (
    <div className={`flex-1 flex items-center justify-center p-6 bg-[#F8FAFC] dark:bg-[#0F172A] ${className}`}>
      <div className="max-w-md w-full rounded-xl border border-[#CBD5E1] dark:border-[#1E293B] bg-white dark:bg-[#0F172A] shadow-lg p-6 text-center space-y-4">
        <div className="mx-auto w-11 h-11 rounded-xl bg-[#2997FF]/12 dark:bg-[#2997FF]/20 text-[#2997FF] flex items-center justify-center">
          <Sparkles className="w-5 h-5" />
        </div>
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5">
            <ProBadge variant="sparkle" />
          </div>
          <h2 className="text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
            {title ?? meta.label}
          </h2>
          <p className="text-xs text-[#475569] dark:text-slate-300 leading-relaxed">
            {description ?? meta.summary}
          </p>
        </div>
        <ul className="text-left space-y-1.5 rounded-lg bg-[#F8FAFC] dark:bg-slate-900/70 border border-[#E2E8F0] dark:border-slate-800 p-3 text-[11.5px] text-[#334155] dark:text-slate-200">
          {meta.highlights.map((item) => (
            <li key={item} className="flex items-start gap-2">
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#2997FF] shrink-0" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => openUpgradeModal(featureKey)}
          className="w-full py-2.5 px-4 rounded-lg bg-[#2997FF] hover:bg-[#1E82E6] text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
        >
          Unlock FolioForge Pro
        </button>
        <p className="text-[10.5px] text-[#64748B] dark:text-slate-400">
          {preserveNote}
        </p>
      </div>
    </div>
  );
};
