import {Check, Copy, FolderOpen} from 'lucide-react';
import React, {useMemo, useState} from 'react';
import {
  detectOsKey,
  FONT_FOLDER_LOCATIONS,
} from '../engines/systemFontsEngine';

interface LaptopFontFolderGuideProps {
  compact?: boolean;
}

export const LaptopFontFolderGuide: React.FC<LaptopFontFolderGuideProps> = ({
  compact = false,
}) => {
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const osKey = useMemo(() => detectOsKey(), []);

  const orderedLocations = useMemo(() => {
    const primary = FONT_FOLDER_LOCATIONS.filter((loc) => loc.osKey === osKey);
    const others = FONT_FOLDER_LOCATIONS.filter((loc) => loc.osKey !== osKey);
    return compact ? primary : [...primary, ...others];
  }, [osKey, compact]);

  const handleCopy = async (path: string) => {
    try {
      await navigator.clipboard.writeText(path);
      setCopiedPath(path);
      window.setTimeout(() => {
        setCopiedPath((prev) => (prev === path ? null : prev));
      }, 1600);
    } catch {
      // Fallback textarea copy for restricted iframe contexts
      try {
        const ta = document.createElement('textarea');
        ta.value = path;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        setCopiedPath(path);
        window.setTimeout(() => {
          setCopiedPath((prev) => (prev === path ? null : prev));
        }, 1600);
      } catch {
        // ignore
      }
    }
  };

  return (
    <div
      data-testid="laptop-font-folder-guide"
      className="rounded-xl border border-[#E2E8F0] dark:border-[#283347] bg-[#F8FAFC] dark:bg-[#0F141E]/80 p-2.5 space-y-2 text-left"
    >
      <div className="flex items-start gap-2">
        <FolderOpen className="w-3.5 h-3.5 text-[#D93025] shrink-0 mt-0.5" />
        <div className="min-w-0">
          <div className="text-[11px] font-semibold text-[#141B29] dark:text-slate-100">
            Where are fonts stored on my laptop?
          </div>
          <p className="text-[10px] text-[#5A6578] dark:text-slate-400 leading-snug">
            Proprietary Microsoft fonts can&apos;t be pre-bundled, so use{' '}
            <span className="font-semibold text-[#141B29] dark:text-slate-200">
              Load Laptop Fonts
            </span>{' '}
            (Chrome/Edge) or{' '}
            <span className="font-semibold text-[#141B29] dark:text-slate-200">
              Import
            </span>{' '}
            a font file from these folders:
          </p>
        </div>
      </div>

      <div className="space-y-1.5">
        {orderedLocations.map((loc) => {
          const isCopied = copiedPath === loc.path;
          return (
            <div
              key={`${loc.osKey}-${loc.path}`}
              className="rounded-lg border border-[#E2E8F0] dark:border-[#283347] bg-white dark:bg-[#151C28] px-2 py-1.5 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-[10px] font-medium text-[#475569] dark:text-slate-300 truncate">
                  {loc.label}
                </div>
                <code className="block text-[10.5px] font-mono text-[#141B29] dark:text-slate-100 truncate select-all">
                  {loc.path}
                </code>
                {!compact && (
                  <div className="text-[9.5px] text-[#64748B] dark:text-slate-400 leading-snug">
                    {loc.note}
                  </div>
                )}
              </div>
              <button
                type="button"
                data-copy-font-path={loc.path}
                onClick={() => void handleCopy(loc.path)}
                title={`Copy ${loc.path}`}
                aria-label={`Copy path ${loc.path}`}
                className={`shrink-0 inline-flex items-center gap-1 rounded-md border px-2 text-[10px] font-medium cursor-pointer transition-colors min-h-[32px] xl:min-h-6 ${
                  isCopied
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-[#CBD5E1] dark:border-[#334155] text-[#334155] dark:text-slate-200 hover:border-[#D93025] hover:text-[#D93025]'
                }`}
              >
                {isCopied ? (
                  <>
                    <Check className="w-3 h-3" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>

      {!compact && (
        <p className="text-[9.5px] text-[#64748B] dark:text-slate-400 leading-snug">
          Note: Laptop fonts render natively on screen. To embed a font permanently inside exported PDFs on other devices, import its <code className="font-mono">.ttf</code> / <code className="font-mono">.otf</code> / <code className="font-mono">.woff2</code> file.
        </p>
      )}
    </div>
  );
};
