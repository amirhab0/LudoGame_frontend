import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

/** Catches unexpected render errors and shows a Persian recovery screen. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Keep the details in the console for debugging; never show raw English
    // stack traces to players.
    console.error("Unhandled UI error:", error, info);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="app-page error-page">
        <section className="card error-card" role="alert">
          <h1>مشکلی پیش آمد</h1>
          <p>متأسفانه خطایی در نمایش صفحه رخ داد. می‌توانی صفحه را دوباره بارگذاری کنی.</p>
          <div className="form-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => window.location.reload()}
            >
              بارگذاری دوباره
            </button>
            <a className="btn btn-secondary" href="/menu">
              بازگشت به منو
            </a>
          </div>
        </section>
      </div>
    );
  }
}
