import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Sparkie ErrorBoundary caught error:', error, errorInfo);
  }

  handleReload = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="flex flex-col items-center justify-center w-full h-full p-8 text-center"
          style={{ background: 'var(--bg-canvas, #FFF5F8)', color: 'var(--text-main, #3D2530)' }}
        >
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center mb-4 shadow-sm"
            style={{ background: 'var(--accent-soft, #FFE8F0)', color: 'var(--accent, #E57399)' }}
          >
            <AlertTriangle size={24} />
          </div>
          <h2 className="text-base font-bold mb-1">
            {this.props.fallbackTitle || 'Something went softly sideways'}
          </h2>
          <p className="text-xs opacity-75 max-w-md mb-4" style={{ color: 'var(--text-muted, #8E6A7A)' }}>
            {this.state.error?.message || 'An unexpected error occurred while rendering the workspace.'}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={this.handleReset}
              className="px-3.5 py-1.5 rounded-xl text-xs font-semibold border hover:bg-black/5 transition-colors"
              style={{ borderColor: 'var(--border-subtle, #F5D3DE)' }}
            >
              Try Recovering
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="px-4 py-1.5 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 shadow-sm hover:opacity-90"
              style={{ background: 'var(--accent, #E57399)' }}
            >
              <RefreshCw size={13} />
              <span>Reload Workspace</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
