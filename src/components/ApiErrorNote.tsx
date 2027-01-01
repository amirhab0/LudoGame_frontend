import { useEffect, useState } from "react";
import { rateLimitMessage } from "../lib/errors";
import type { ApiError } from "../lib/types";
import { Banner } from "./Banner";

export function remainingCooldown(error: ApiError | null | undefined, now: number): number {
  if (!error || error.status !== 429 || !error.retryAfterSeconds || !error.receivedAt) return 0;
  const elapsedSeconds = (now - error.receivedAt) / 1000;
  return Math.max(0, Math.ceil(error.retryAfterSeconds - elapsedSeconds));
}

/** Live seconds remaining for a 429 Retry-After countdown (0 when not rate-limited). */
export function useCooldown(error: ApiError | null | undefined): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setNow(Date.now());
    if (!error || error.status !== 429 || !error.retryAfterSeconds) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [error]);

  return remainingCooldown(error, now);
}

export function ApiErrorNote({ error }: { error: ApiError | null | undefined }) {
  const cooldown = useCooldown(error);
  if (!error) return null;

  let message = error.message;
  if (error.status === 429 && error.retryAfterSeconds) {
    message = cooldown > 0 ? rateLimitMessage(cooldown) : "اکنون می‌توانید دوباره تلاش کنید.";
  }
  return <Banner variant="error">{message}</Banner>;
}
