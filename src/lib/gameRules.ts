import { FINISHED_STEP, IN_BASE, SHARED_STEPS, START_INDEX, TRACK_LENGTH } from "./boardLayout";
import type { GameState, GameStatePlayer } from "./types";

interface GameRules {
  roll_to_leave_home: number[];
  exact_roll_to_finish: boolean;
  move_direction: number;
}

function readRules(state: GameState): GameRules {
  const raw = (state.rules ?? {}) as Record<string, unknown>;
  const rollToLeave = Array.isArray(raw["roll_to_leave_home"])
    ? (raw["roll_to_leave_home"] as unknown[]).filter((v): v is number => typeof v === "number")
    : [];
  return {
    roll_to_leave_home: rollToLeave.length > 0 ? rollToLeave : [6],
    exact_roll_to_finish: raw["exact_roll_to_finish"] !== false,
    move_direction: typeof raw["move_direction"] === "number" ? raw["move_direction"] : 1,
  };
}

export function stepToTrackIndex(playerIndex: number, step: number): number | null {
  if (step > SHARED_STEPS - 1 || step === IN_BASE) return null;
  const start = START_INDEX[playerIndex];
  if (start === undefined) return null;
  return (start + step) % TRACK_LENGTH;
}

function effectTurns(playerIndex: number, state: GameState, key: string): number {
  const effects = state.player_effects?.[String(playerIndex)] ?? {};
  const value = effects[key];
  return typeof value === "number" ? value : 0;
}

interface MoveTarget {
  target: number;
  bounced: boolean;
}

/**
 * Mirrors the backend's core move-target logic (base exit, exact finish,
 * direction, Reverse Gear and Bouncing Wall) so the UI can highlight movable
 * pieces. The server remains authoritative for every move.
 */
function computeMoveTarget(
  state: GameState,
  player: GameStatePlayer,
  playerIndex: number,
  step: number,
  die: number,
  rules: GameRules,
): MoveTarget | null {
  const reverseGear = effectTurns(playerIndex, state, "reverse_gear_turns") > 0;
  let direction = rules.move_direction;
  if (reverseGear) direction = -direction;
  const reverseDirectionPending = (player.pending_effects ?? []).some(
    (effect) =>
      effect &&
      effect["type"] === "reverse_direction" &&
      Number(effect["turns"] ?? 1) > 0,
  );
  if (reverseDirectionPending) direction = -direction;

  const bouncingWall = effectTurns(playerIndex, state, "bouncing_wall_turns") > 0;

  if (step === IN_BASE) {
    return rules.roll_to_leave_home.includes(die) ? { target: 0, bounced: false } : null;
  }
  if (step === FINISHED_STEP) return null;

  const raw = step + die * direction;
  let target: number | null = null;
  if (raw >= 0) {
    if (raw > FINISHED_STEP) {
      target = rules.exact_roll_to_finish ? null : FINISHED_STEP;
    } else {
      target = raw;
    }
  }

  if (target === 0 && step > 0 && direction < 0 && reverseGear) {
    target = null;
  }

  if (
    target === null &&
    bouncingWall &&
    rules.exact_roll_to_finish &&
    step !== IN_BASE &&
    step !== FINISHED_STEP &&
    step + die * direction > FINISHED_STEP
  ) {
    return { target: 0, bounced: true };
  }

  if (target === null) return null;
  return { target, bounced: false };
}

function isBlockedByRoadblock(
  playerIndex: number,
  fromStep: number,
  move: MoveTarget,
  roadblocks: Set<number>,
): boolean {
  if (roadblocks.size === 0 || move.bounced) return false;
  if (fromStep === IN_BASE || fromStep === move.target) return false;

  const direction = move.target > fromStep ? 1 : -1;
  for (let step = fromStep + direction; step !== move.target + direction; step += direction) {
    if (step === move.target) continue; // landing on a roadblock destroys it
    const track = stepToTrackIndex(playerIndex, step);
    if (track !== null && roadblocks.has(track)) return true;
  }
  return false;
}

/** Piece indices of `playerIndex` that can legally move with `die`. */
export function legalPieces(state: GameState, playerIndex: number, die: number): number[] {
  const player = state.players.find((p) => p.index === playerIndex);
  if (!player) return [];
  const rules = readRules(state);

  const riders = new Set<string>();
  for (const entry of state.parasites ?? []) {
    if (Array.isArray(entry) && entry.length >= 2) {
      riders.add(`${String(entry[0])}:${String(entry[1])}`);
    }
  }

  const roadblocks = new Set<number>();
  const rawRoadblocks = state.global_effects?.["roadblocks"];
  if (Array.isArray(rawRoadblocks)) {
    for (const square of rawRoadblocks) {
      if (typeof square === "number") roadblocks.add(square);
    }
  }

  const result: number[] = [];
  (player.pieces ?? []).forEach((step, pieceIndex) => {
    if (riders.has(`${playerIndex}:${pieceIndex}`)) return;
    const move = computeMoveTarget(state, player, playerIndex, step, die, rules);
    if (!move) return;
    if (isBlockedByRoadblock(playerIndex, step, move, roadblocks)) return;
    result.push(pieceIndex);
  });
  return result;
}
