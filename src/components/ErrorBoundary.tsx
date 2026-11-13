import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public override state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'حدث خطأ غير متوقع في التطبيق.',
    };
  }

  public override componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.warn('ErrorBoundary caught error:', error, errorInfo);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleGoHome = () => {
    window.location.href = '/';
  };

  public override render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-[100dvh] bg-paper text-ink flex items-center justify-center p-4"
        >
          <div className="max-w-md w-full bg-surface rounded-[14px] border border-sand p-6 sm:p-8 text-center space-y-4">
            <div className="w-14 h-14 rounded-[14px] bg-danger-light text-danger flex items-center justify-center mx-auto">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <h1 className="text-[20px] font-bold text-ink">
              عذراً، حدث خطأ غير متوقع
            </h1>
            <p className="text-[15px] text-ink-muted">
              واجه التطبيق مشكلة مؤقتة أثناء عرض الصفحة. يمكنك إعادة المحاولة أو العودة للرئيسية.
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <button
                type="button"
                onClick={this.handleReload}
                className="flex-1 min-h-11 px-4 py-2.5 rounded-[8px] bg-brand hover:bg-brand-deep text-white text-[15px] font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>إعادة المحاولة</span>
              </button>
              <button
                type="button"
                onClick={this.handleGoHome}
                className="flex-1 min-h-11 px-4 py-2.5 rounded-[8px] bg-paper hover:bg-sand/40 text-ink border border-sand text-[15px] font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>العودة للرئيسية</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
