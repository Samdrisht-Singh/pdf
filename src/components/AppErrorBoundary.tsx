import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class AppErrorBoundary extends React.Component<
  {children: React.ReactNode},
  State
> {
  state: State = {hasError: false, message: ''};

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[AppErrorBoundary]', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-[#ECEEF2] dark:bg-[#0F141E] p-6 text-[#141B29] dark:text-[#F1F5F9]">
          <div className="max-w-md w-full rounded-2xl border border-[#DDE2EA] dark:border-[#283347] bg-white dark:bg-[#18202F] p-6 shadow-lg space-y-4">
            <h1 className="text-lg font-semibold">Something interrupted FolioForge</h1>
            <p className="text-sm text-[#5A6578] dark:text-slate-300">
              Your saved documents and working copies in local storage are safe. Reload to continue where you left off.
            </p>
            {this.state.message && (
              <p className="rounded-lg bg-[#F8FAFC] dark:bg-[#0F141E] border border-[#E2E8F0] dark:border-[#243044] px-3 py-2 text-xs font-mono text-[#64748B] break-words">
                {this.state.message}
              </p>
            )}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-[44px] flex-1 rounded-lg bg-[#D93025] hover:bg-[#B91C1C] text-white text-sm font-semibold px-4 cursor-pointer"
              >
                Reload App
              </button>
              <button
                type="button"
                onClick={() => this.setState({hasError: false, message: ''})}
                className="min-h-[44px] rounded-lg border border-[#DDE2EA] dark:border-[#283347] text-sm font-medium px-4 cursor-pointer"
              >
                Try Recover
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
