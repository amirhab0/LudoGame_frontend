const envBase = (import.meta.env.VITE_API_BASE_URL ?? "").trim();
const base = envBase.length > 0 ? envBase : "https://ludo.amirhab.ir";

/** Single source of truth for the backend URL (no trailing slash). */
export const API_BASE_URL = base.replace(/\/+$/, "");

/** WebSocket origin derived from the same host (https -> wss, http -> ws). */
export const WS_BASE_URL = API_BASE_URL.replace(/^http/i, "ws");
