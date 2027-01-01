import { API_BASE_URL } from "./config";
import { mapHttpError, networkError, rateLimitMessage } from "./errors";
import {
  applyRefreshedTokens,
  clearSession,
  getAccessToken,
  getRefreshExpiresAt,
  getRefreshToken,
  setGuestStatus,
  updatePlayer,
} from "./session";
import type {
  ApiResult,
  ChangePasswordResponse,
  Channel,
  DeleteGameResponse,
  DirectChatResponse,
  DirectMessageResponse,
  FeedbackCategory,
  FeedbackResponse,
  ForgotPasswordResponse,
  GameChatMessageResponse,
  GameChatResponse,
  FriendRequestBodyResponse,
  FriendRequestsResponse,
  ForfeitGameResponse,
  FriendsListResponse,
  GameState,
  GamesListResponse,
  JoinLobbyResponse,
  LeaveLobbyResponse,
  Lobby,
  ModerationActionResult,
  ModerationListResponse,
  NotificationReadResponse,
  NotificationsResponse,
  Player,
  PublicLobbyListResponse,
  PublicPlayer,
  RegisterResponse,
  ReportResponse,
  RollResponse,
  StartLobbyResponse,
  StateResponse,
  StatusResponse,
  TokenResponse,
  VerifyContactResponse,
  VerifyRequestResponse,
  WsTicketResponse,
} from "./types";

export interface RequestOptions {
  body?: unknown;
  auth?: boolean;
  retried?: boolean;
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 20_000;

/**
 * Generic JSON request helper (single API client for every screen).
 * - Injects `Authorization: Bearer <access_token>` for authenticated endpoints.
 * - On 401 (authenticated), performs a single-flight refresh and retries once.
 * - On 429, honors the Retry-After header and returns a Persian message + countdown data.
 * - All errors are normalized to Persian user-facing messages.
 */
export async function apiRequest<T>(
  method: string,
  path: string,
  options: RequestOptions = {},
): Promise<ApiResult<T>> {
  const { body, auth = true, retried = false, timeoutMs = DEFAULT_TIMEOUT_MS } = options;

  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (auth) {
    const token = getAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (err) {
    window.clearTimeout(timeout);
    const aborted = err instanceof DOMException && err.name === "AbortError";
    return { ok: false, error: networkError(aborted) };
  }
  window.clearTimeout(timeout);

  if (response.status === 401 && auth) {
    if (!retried && getRefreshToken()) {
      const outcome = await refreshSession();
      if (outcome === "ok") {
        return apiRequest<T>(method, path, { ...options, retried: true });
      }
      if (outcome === "invalid") {
        clearSession();
        return {
          ok: false,
          error: { status: 401, message: "نشست شما منقضی شد. لطفاً دوباره وارد شوید." },
        };
      }
      return { ok: false, error: networkError(false) };
    }
    clearSession();
    return {
      ok: false,
      error: { status: 401, message: "نشست شما منقضی شد. لطفاً دوباره وارد شوید." },
    };
  }

  if (response.status === 429) {
    const header = response.headers.get("Retry-After");
    const parsed = header ? Number.parseInt(header, 10) : Number.NaN;
    const retryAfterSeconds = Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
    return {
      ok: false,
      error: {
        status: 429,
        message: rateLimitMessage(retryAfterSeconds),
        retryAfterSeconds,
        receivedAt: Date.now(),
      },
    };
  }

  if (!response.ok) {
    let parsedBody: unknown = null;
    try {
      parsedBody = await response.json();
    } catch {
      /* response body was not JSON */
    }
    return { ok: false, error: mapHttpError(response.status, parsedBody) };
  }

  if (response.status === 204) {
    return { ok: true, data: undefined as T };
  }

  const text = await response.text();
  let data: unknown = null;
  if (text.length > 0) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  return { ok: true, data: data as T };
}

// ── Session refresh (single-flight, rotating refresh token) ────────────────

export type RefreshOutcome = "ok" | "invalid" | "network";

let refreshPromise: Promise<RefreshOutcome> | null = null;

/** Single-flight refresh; concurrent callers share the same request. */
export function refreshSession(): Promise<RefreshOutcome> {
  if (!refreshPromise) {
    refreshPromise = performRefresh().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

async function performRefresh(): Promise<RefreshOutcome> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return "invalid";

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15_000);
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
      signal: controller.signal,
    });
  } catch {
    window.clearTimeout(timeout);
    return "network";
  }
  window.clearTimeout(timeout);

  if (response.ok) {
    try {
      const data = (await response.json()) as TokenResponse;
      if (
        data &&
        typeof data.access_token === "string" &&
        data.access_token.length > 0 &&
        typeof data.refresh_token === "string" &&
        data.refresh_token.length > 0
      ) {
        applyRefreshedTokens(data);
        return "ok";
      }
    } catch {
      /* malformed refresh response */
    }
    return "network";
  }

  if ([400, 401, 403, 422].includes(response.status)) {
    clearSession();
    return "invalid";
  }
  return "network";
}

/** Validate a saved session at boot: rotate refresh token, then confirm via /auth/me. */
export async function restoreSession(): Promise<"authenticated" | "guest" | "offline"> {
  const refreshExpiresAt = getRefreshExpiresAt();
  if (refreshExpiresAt) {
    const expiry = Date.parse(refreshExpiresAt);
    if (Number.isFinite(expiry) && expiry <= Date.now()) {
      clearSession();
      return "guest";
    }
  }
  if (!getRefreshToken()) {
    setGuestStatus();
    return "guest";
  }

  const outcome = await refreshSession();
  if (outcome === "invalid") {
    clearSession();
    return "guest";
  }
  if (outcome === "network") {
    return "offline";
  }

  const me = await apiRequest<Player>("GET", "/auth/me");
  if (me.ok) {
    updatePlayer(me.data);
    return "authenticated";
  }
  if (me.error.status === 401) {
    return "guest";
  }
  // Access token works; /auth/me just failed transiently — keep the refreshed player.
  return "authenticated";
}

// ── Auth endpoints ──────────────────────────────────────────────────────────

export interface RegisterPayload {
  username: string;
  display_name?: string;
  email?: string;
  phone?: string;
  password: string;
}

export const authApi = {
  login(identifier: string, password: string) {
    return apiRequest<TokenResponse>("POST", "/auth/login", {
      body: { identifier, password },
      auth: false,
    });
  },

  register(payload: RegisterPayload) {
    return apiRequest<RegisterResponse>("POST", "/auth/register", {
      body: payload,
      auth: false,
    });
  },

  forgotPassword(identifier: string) {
    return apiRequest<ForgotPasswordResponse>("POST", "/auth/password/forgot", {
      body: { identifier },
      auth: false,
    });
  },

  resetPassword(identifier: string, code: string, newPassword: string) {
    return apiRequest<StatusResponse>("POST", "/auth/password/reset", {
      body: { identifier, code, new_password: newPassword },
      auth: false,
    });
  },

  me() {
    return apiRequest<Player>("GET", "/auth/me");
  },

  updateProfile(payload: { username?: string; display_name?: string }) {
    return apiRequest<Player>("PATCH", "/auth/me", { body: payload });
  },

  changePassword(currentPassword: string, newPassword: string) {
    return apiRequest<ChangePasswordResponse>("POST", "/auth/change-password", {
      body: { current_password: currentPassword, new_password: newPassword },
    });
  },

  requestVerification(channel: Channel) {
    return apiRequest<VerifyRequestResponse>("POST", "/auth/verification/request", {
      body: { channel },
    });
  },

  verifyContact(channel: Channel, code: string) {
    return apiRequest<VerifyContactResponse>("POST", "/auth/verification/verify", {
      body: { channel, code },
    });
  },

  requestContactChange(channel: Channel, value: string) {
    return apiRequest<VerifyRequestResponse>("POST", "/auth/contact/change/request", {
      body: { channel, value },
    });
  },

  verifyContactChange(channel: Channel, code: string) {
    return apiRequest<Player>("POST", "/auth/contact/change/verify", {
      body: { channel, code },
    });
  },

  logout() {
    return apiRequest<StatusResponse>("POST", "/auth/logout");
  },

  deleteAccount(password: string) {
    return apiRequest<StatusResponse>("DELETE", "/auth/me", { body: { password } });
  },

  exportAccount() {
    return apiRequest<Record<string, unknown>>("GET", "/auth/export");
  },
};

// ── Chat / direct messages / reports (Milestone 6) ─────────────────────────

export const chatApi = {
  getGameChat(gameId: string, limit = 50) {
    return apiRequest<GameChatResponse>(
      "GET",
      `/games/${gamePath(gameId)}/chat?limit=${limit}`,
    );
  },

  sendGameChat(gameId: string, playerId: string, message: string) {
    return apiRequest<GameChatMessageResponse>("POST", `/games/${gamePath(gameId)}/chat`, {
      body: { player_id: playerId, message },
    });
  },

  deleteGameChat(gameId: string, messageId: number) {
    return apiRequest<StatusResponse>(
      "DELETE",
      `/games/${gamePath(gameId)}/chat/${messageId}`,
    );
  },

  getDirectMessages(playerId: string, otherId: string, limit = 50) {
    return apiRequest<DirectChatResponse>(
      "GET",
      `/players/${playerPath(playerId)}/messages/${playerPath(otherId)}?limit=${limit}`,
    );
  },

  sendDirectMessage(playerId: string, otherId: string, message: string) {
    return apiRequest<DirectMessageResponse>(
      "POST",
      `/players/${playerPath(playerId)}/messages/${playerPath(otherId)}`,
      {
        body: { sender_id: playerId, receiver_id: otherId, message },
      },
    );
  },

  deleteDirectMessage(playerId: string, otherId: string, messageId: number) {
    return apiRequest<StatusResponse>(
      "DELETE",
      `/players/${playerPath(playerId)}/messages/${playerPath(otherId)}/${messageId}`,
    );
  },

  reportMessage(messageType: "game_chat" | "direct_message", messageId: number, reason: string) {
    return apiRequest<ReportResponse>("POST", "/reports", {
      body: { message_type: messageType, message_id: messageId, reason },
    });
  },
};

// ── Admin notifications ─────────────────────────────────────────────────────

export const notificationsApi = {
  list(limit = 100) {
    return apiRequest<NotificationsResponse>("GET", `/notifications?limit=${limit}`);
  },

  markRead(notificationId: number) {
    return apiRequest<NotificationReadResponse>(
      "POST",
      `/notifications/${notificationId}/read`,
    );
  },
};

// ── User feedback (bug reports / ideas) ────────────────────────────────────

export const feedbackApi = {
  submit(category: FeedbackCategory, message: string) {
    return apiRequest<FeedbackResponse>("POST", "/feedback", {
      body: { category, message },
    });
  },
};

// ── Players / friends / moderation endpoints ────────────────────────────────

function playerPath(playerId: string): string {
  return encodeURIComponent(playerId);
}

// ── Game / lobby endpoints (Milestone 3) ────────────────────────────────────

function gamePath(gameId: string): string {
  return encodeURIComponent(gameId);
}

export const gamesApi = {
  listMyGames(limit = 50) {
    return apiRequest<GamesListResponse>("GET", `/games?limit=${limit}`);
  },

  listPublicLobbies(limit = 50) {
    return apiRequest<PublicLobbyListResponse>("GET", `/games/lobby?limit=${limit}`);
  },

  createOpenGame(maxPlayers: number, isPublic: boolean) {
    return apiRequest<Lobby>("POST", "/games/open", {
      body: { max_players: maxPlayers, is_public: isPublic },
    });
  },

  joinGame(code: string) {
    return apiRequest<JoinLobbyResponse>("POST", "/games/join", { body: { code } });
  },

  /** Find a waiting public lobby with the requested size, or create a new one. */
  quickMatch(maxPlayers: number) {
    return apiRequest<JoinLobbyResponse>("POST", "/games/random", {
      body: { max_players: maxPlayers },
    });
  },

  /** Forfeit an active game (removes the player from it completely). */
  forfeitGame(gameId: string) {
    return apiRequest<ForfeitGameResponse>("POST", `/games/${gamePath(gameId)}/forfeit`);
  },

  rollDice(gameId: string) {
    return apiRequest<RollResponse>("POST", `/games/${gamePath(gameId)}/roll`);
  },

  movePiece(gameId: string, pieceIndex: number, die: number) {
    return apiRequest<StateResponse>("POST", `/games/${gamePath(gameId)}/move`, {
      body: { piece_index: pieceIndex, die },
    });
  },

  playCard(
    gameId: string,
    payload: {
      player_id: string;
      card_id: string;
      target_player_id?: string;
      target_square?: number;
    },
  ) {
    return apiRequest<StateResponse>("POST", `/games/${gamePath(gameId)}/play-card`, {
      body: payload,
    });
  },

  rerollCards(gameId: string, playerId: string) {
    return apiRequest<StateResponse>("POST", `/games/${gamePath(gameId)}/reroll-cards`, {
      body: { player_id: playerId },
    });
  },

  passTurn(gameId: string) {
    return apiRequest<StateResponse>("POST", `/games/${gamePath(gameId)}/pass`);
  },

  /** Delete/leave a finished game (waiting lobbies are left via leaveLobby). */
  deleteGame(gameId: string) {
    return apiRequest<DeleteGameResponse>("DELETE", `/games/${gamePath(gameId)}`);
  },

  startGame(gameId: string) {
    return apiRequest<StartLobbyResponse>("POST", `/games/${gamePath(gameId)}/start`);
  },

  /** Returns a Lobby while waiting; a GameState once the game started/finished. */
  getGame(gameId: string) {
    return apiRequest<Lobby | GameState>("GET", `/games/${gamePath(gameId)}`);
  },

  leaveLobby(gameId: string) {
    return apiRequest<LeaveLobbyResponse>("DELETE", `/games/${gamePath(gameId)}`);
  },

  wsTicket() {
    return apiRequest<WsTicketResponse>("POST", "/auth/ws-ticket");
  },
};

export const socialApi = {
  lookupByUsername(username: string) {
    return apiRequest<PublicPlayer>("GET", `/players/by-username/${encodeURIComponent(username)}`);
  },

  lookupById(playerId: string) {
    return apiRequest<PublicPlayer>("GET", `/players/${playerPath(playerId)}`);
  },

  friends(playerId: string) {
    return apiRequest<FriendsListResponse>("GET", `/players/${playerPath(playerId)}/friends`);
  },

  friendRequests(playerId: string) {
    return apiRequest<FriendRequestsResponse>("GET", `/players/${playerPath(playerId)}/friends/requests`);
  },

  sendFriendRequest(playerId: string, friendId: string) {
    return apiRequest<FriendRequestBodyResponse>(
      "POST",
      `/players/${playerPath(playerId)}/friends/${playerPath(friendId)}`,
    );
  },

  acceptFriend(playerId: string, friendId: string) {
    return apiRequest<StatusResponse>(
      "POST",
      `/players/${playerPath(playerId)}/friends/${playerPath(friendId)}/accept`,
    );
  },

  rejectFriend(playerId: string, friendId: string) {
    return apiRequest<StatusResponse>(
      "POST",
      `/players/${playerPath(playerId)}/friends/${playerPath(friendId)}/reject`,
    );
  },

  removeFriend(playerId: string, friendId: string) {
    return apiRequest<StatusResponse>(
      "DELETE",
      `/players/${playerPath(playerId)}/friends/${playerPath(friendId)}`,
    );
  },

  blocks(playerId: string) {
    return apiRequest<ModerationListResponse>("GET", `/players/${playerPath(playerId)}/blocks`);
  },

  block(playerId: string, targetId: string) {
    return apiRequest<ModerationActionResult>(
      "POST",
      `/players/${playerPath(playerId)}/blocks/${playerPath(targetId)}`,
    );
  },

  unblock(playerId: string, targetId: string) {
    return apiRequest<ModerationActionResult>(
      "DELETE",
      `/players/${playerPath(playerId)}/blocks/${playerPath(targetId)}`,
    );
  },

  mutes(playerId: string) {
    return apiRequest<ModerationListResponse>("GET", `/players/${playerPath(playerId)}/mutes`);
  },

  mute(playerId: string, targetId: string) {
    return apiRequest<ModerationActionResult>(
      "POST",
      `/players/${playerPath(playerId)}/mutes/${playerPath(targetId)}`,
    );
  },

  unmute(playerId: string, targetId: string) {
    return apiRequest<ModerationActionResult>(
      "DELETE",
      `/players/${playerPath(playerId)}/mutes/${playerPath(targetId)}`,
    );
  },
};
