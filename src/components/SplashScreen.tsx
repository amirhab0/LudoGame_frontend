import { LogoMark } from "./Logo";

export function SplashScreen({
  mode,
  onRetry,
  onGoLogin,
}: {
  mode: "checking" | "offline";
  onRetry?: () => void;
  onGoLogin?: () => void;
}) {
  return (
    <div className="splash">
      <div className="splash-glow splash-glow-a" aria-hidden="true" />
      <div className="splash-glow splash-glow-b" aria-hidden="true" />
      <div className="splash-content">
        <LogoMark size={104} />
        <h1 className="splash-word">لودو</h1>
        {mode === "checking" ? (
          <>
            <p className="splash-status">در حال بررسی نشست…</p>
            <div className="splash-dots" aria-hidden="true">
              <span />
              <span />
              <span />
              <span />
            </div>
            <p className="splash-tag">منچ آنلاین برای دورهمی‌ها</p>
          </>
        ) : (
          <div className="splash-offline card">
            <p>خطا در ارتباط با سرور. دوباره تلاش کنید.</p>
            <div className="row gap-10">
              <button type="button" className="btn btn-primary" onClick={onRetry}>
                تلاش دوباره
              </button>
              <button type="button" className="btn btn-secondary" onClick={onGoLogin}>
                رفتن به صفحه ورود
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
