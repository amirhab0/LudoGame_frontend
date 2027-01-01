import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { refreshSession, restoreSession } from "../lib/api";
import { clearSession, getSessionState, useSession } from "../lib/session";
import { LogoMark } from "./Logo";
import { SplashScreen } from "./SplashScreen";

export function FullScreenLoader({ label = "در حال بارگذاری…" }: { label?: string }) {
  return (
    <div className="full-loader">
      <LogoMark size={72} />
      <div className="splash-dots" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </div>
      <p>{label}</p>
    </div>
  );
}

/**
 * Runs the saved-session check once at boot and shows the branded splash
 * (checking / offline-retry) before any route renders.
 */
export function BootGate({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<"checking" | "ready" | "offline">(() =>
    getSessionState().status === "loading" ? "checking" : "ready",
  );
  const started = useRef(false);

  const check = useCallback(async () => {
    setPhase("checking");
    const outcome = await restoreSession();
    setPhase(outcome === "offline" ? "offline" : "ready");
  }, []);

  useEffect(() => {
    if (getSessionState().status !== "loading") {
      setPhase("ready");
      return;
    }
    if (started.current) return;
    started.current = true;
    void check();
  }, [check]);

  if (phase === "checking") return <SplashScreen mode="checking" />;
  if (phase === "offline") {
    return (
      <SplashScreen
        mode="offline"
        onRetry={() => {
          void check();
        }}
        onGoLogin={() => {
          clearSession();
          setPhase("ready");
        }}
      />
    );
  }
  return <>{children}</>;
}

/** Proactively rotates the access token before it expires while signed in. */
export function SessionKeeper() {
  const { status, accessExpiresAt } = useSession();
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    if (status !== "authenticated" || !accessExpiresAt) return;
    const expiresMs = Date.parse(accessExpiresAt);
    if (!Number.isFinite(expiresMs)) return;
    const delay = Math.max(5_000, Math.min(expiresMs - Date.now() - 60_000, 2_000_000_000));
    let cancelled = false;
    let retryTimer: number | undefined;

    const timer = window.setTimeout(() => {
      void (async () => {
        if (cancelled) return;
        const outcome = await refreshSession();
        if (cancelled) return;
        if (outcome === "invalid") {
          clearSession();
        } else if (outcome === "network") {
          retryTimer = window.setTimeout(() => setRetryTick((tick) => tick + 1), 60_000);
        }
      })();
    }, delay);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
    };
  }, [status, accessExpiresAt, retryTick]);

  return null;
}

export function RequireAuth() {
  const { status } = useSession();
  const location = useLocation();
  if (status === "loading") return <FullScreenLoader label="در حال بررسی نشست…" />;
  if (status !== "authenticated") {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return <Outlet />;
}

export function GuestOnly() {
  const { status } = useSession();
  if (status === "loading") return <FullScreenLoader label="در حال بررسی نشست…" />;
  if (status === "authenticated") return <Navigate to="/menu" replace />;
  return <Outlet />;
}
