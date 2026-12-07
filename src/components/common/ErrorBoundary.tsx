import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    let readable = 'An unexpected application error occurred. Please reload to continue.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; code?: string };
      const code = String(parsed?.code ?? parsed?.error ?? '').toLowerCase();
      if (code.includes('permission-denied')) {
        readable = 'Your session does not have permission to access this data. Please sign in again.';
      } else if (code.includes('unavailable') || code.includes('network')) {
        readable = 'Unable to reach cloud services right now. Check your connection and reload.';
      }
    } catch {
      // Never render raw internal exception strings in the UI
    }
    return { hasError: true, message: readable };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('SpendSense AI ErrorBoundary caught an unexpected error:', error.name, info.componentStack ? '(component stack recorded)' : '');
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="min-h-screen bg-[#F6F8FB] dark:bg-[#0B1020] text-slate-900 dark:text-[#F8FAFC] flex items-center justify-center p-6"
        >
          <div className="max-w-md w-full bg-white dark:bg-[#151C2E] border border-slate-200 dark:border-white/[0.085] shadow-sm dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045)] rounded-2xl p-8 space-y-5">
            <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
              <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <h1 className="text-lg font-semibold text-slate-900 dark:text-white">
                Something went wrong
              </h1>
            </div>
            <p className="text-sm text-slate-600 dark:text-[#94A3B8] leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-sm font-medium transition-colors"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              Reload SpendSense AI
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
