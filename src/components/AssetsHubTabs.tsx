import {GitBranch, Layers, Smile} from 'lucide-react';
import React from 'react';

export type AssetsHubTabId = 'stickers' | 'study-vault' | 'diagrams';

interface AssetsHubTabsProps {
  activeTab: AssetsHubTabId;
  onSelectTab: (tab: AssetsHubTabId) => void;
  vaultCount?: number;
}

const HUB_TABS: Array<{
  id: AssetsHubTabId;
  label: string;
  icon: typeof Smile;
  accentClass: string;
}> = [
  {
    id: 'stickers',
    label: 'Stickers',
    icon: Smile,
    accentClass:
      'bg-[#D93025] text-white shadow-xs',
  },
  {
    id: 'study-vault',
    label: 'Study Vault',
    icon: Layers,
    accentClass:
      'bg-[#0F766E] text-white shadow-xs',
  },
  {
    id: 'diagrams',
    label: 'Diagrams',
    icon: GitBranch,
    accentClass:
      'bg-[#2563EB] text-white shadow-xs',
  },
];

/**
 * Shared 3-tab navigation bar unifying Stickers & Tape, Study Asset Vault,
 * and Diagram Studio into one cohesive Assets Hub.
 */
export const AssetsHubTabs: React.FC<AssetsHubTabsProps> = ({
  activeTab,
  onSelectTab,
  vaultCount,
}) => {
  return (
    <div
      data-assets-hub-tabs="true"
      role="tablist"
      aria-label="Visual Assets Sections"
      className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] p-1 dark:border-[#2C3548] dark:bg-[#0D111A]"
    >
      {HUB_TABS.map((t) => {
        const Icon = t.icon;
        const active = activeTab === t.id;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active}
            data-assets-hub-tab={t.id}
            onClick={() => onSelectTab(t.id)}
            className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              active
                ? t.accentClass
                : 'text-[#475569] hover:bg-white hover:text-[#0F172A] dark:text-slate-300 dark:hover:bg-[#1E293B] dark:hover:text-white'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span>
              {t.id === 'study-vault' && typeof vaultCount === 'number'
                ? `${t.label} (${vaultCount})`
                : t.label}
            </span>
          </button>
        );
      })}
    </div>
  );
};
