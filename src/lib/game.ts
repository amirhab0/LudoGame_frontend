import type { GameState, Lobby } from "./types";

/** GET /games/{id} returns a Lobby while waiting, otherwise a GameState. */
export function isLobbyResponse(data: Lobby | GameState): data is Lobby {
  return typeof data === "object" && data !== null && !("current_player" in data);
}

/** Recommended player colors by 0-based player index (FRONTEND_AGENT_GUIDE §1). */
export const PLAYER_COLOR_NAMES = ["سبز", "قرمز", "آبی", "زرد"] as const;

export function playerColorName(index: number): string {
  return PLAYER_COLOR_NAMES[((index % 4) + 4) % 4] ?? "بازیکن";
}
