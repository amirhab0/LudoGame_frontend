import { useSyncExternalStore } from "react";
import type { Player, TokenResponse } from "./types";

export type SessionStatus = "loading" | "guest" | "authenticated";

export interface SessionState {
  status: SessionStatus;
  player: Player | null;
  accessToken: string | null;
  accessExpiresAt: string | null;
  refreshToken: string | null;
  refreshExpiresAt: string | null;
}

interface StoredSession {
  refresh_token: string;
  refresh_expires_at?: string | null;
  player?: Player | null;
}

/**
 * Only the refresh token + basic profile are persisted (never the password).
 * The access token is kept in memory only.
 */
const STORAGE_KEY = "ludo.session.v1";

function readStored(): StoredSession | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession> | null;
    if (!parsed || typeof parsed.refresh_token !== "string" || parsed.refresh_token.length === 0) {
      return null;
    }
    return {
      refresh_token: parsed.refresh_token,
      refresh_expires_at: typeof parsed.refresh_expires_at === "string" ? parsed.refresh_expires_at : null,
      player: parsed.player && typeof parsed.player === "object" ? (parsed.player as Player) : null,
    };
  } catch {
    return null;
  }
}

function persist(state: SessionState): void {
  try {
    if (!state.refreshToken) {
      window.localStorage.removeItem(STORAGE_KEY);
      return;
    }
    const stored: StoredSession = {
      refresh_token: state.refreshToken,
      refresh_expires_at: state.refreshExpiresAt,
      player: state.player,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  } catch {
    /* storage unavailable — keep the in-memory session */
  }
}

const stored = readStored();

let state: SessionState = {
  status: stored ? "loading" : "guest",
  player: stored?.player ?? null,
  accessToken: null,
  accessExpiresAt: null,
  refreshToken: stored?.refresh_token ?? null,
  refreshExpiresAt: stored?.refresh_expires_at ?? null,
};

const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

function commit(next: SessionState): void {
  state = next;
  persist(state);
  notify();
}

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getSessionState(): SessionState {
  return state;
}

export function useSession(): SessionState {
  return useSyncExternalStore(subscribeSession, getSessionState, getSessionState);
}

export function getAccessToken(): string | null {
  return state.accessToken;
}

export function getRefreshToken(): string | null {
  return state.refreshToken;
}

export function getRefreshExpiresAt(): string | null {
  return state.refreshExpiresAt;
}

export function establishSession(token: TokenResponse): void {
  commit({
    status: "authenticated",
    player: token.player ?? state.player,
    accessToken: token.access_token,
    accessExpiresAt: token.expires_at ?? null,
    refreshToken: token.refresh_token,
    refreshExpiresAt: token.refresh_expires_at ?? null,
  });
}

/** Used after /auth/refresh rotation; persists the new refresh token immediately. */
export function applyRefreshedTokens(token: TokenResponse): void {
  establishSession(token);
}

export function updatePlayer(player: Player): void {
  commit({ ...state, player });
}

/** Initial state had a stored refresh token but no saved player/token. */
export function setGuestStatus(): void {
  if (state.status === "guest" && state.refreshToken === null && state.player === null) return;
  commit({
    ...state,
    status: "guest",
    player: null,
    accessToken: null,
    accessExpiresAt: null,
    refreshToken: null,
    refreshExpiresAt: null,
  });
}

export function clearSession(): void {
  commit({
    status: "guest",
    player: null,
    accessToken: null,
    accessExpiresAt: null,
    refreshToken: null,
    refreshExpiresAt: null,
  });
}
