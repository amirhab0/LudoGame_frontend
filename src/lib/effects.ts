import { toPersianDigits } from "./persian";
import type { GameState } from "./types";

export interface EffectChip {
  key: string;
  label: string;
  tone: "global" | "player" | "danger" | "link";
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function pendingLabel(type: string): string | null {
  switch (type) {
    case "extra_dice":
      return "تاس اضافه";
    case "reverse_direction":
      return "تغییر جهت";
    case "blockade":
      return "محاصره";
    case "safe_passage":
      return "عبور امن";
    case "parasite_ready":
      return "انگل آماده";
    case "toll_penalty":
      return "جریمه عوارض";
    default:
      return null;
  }
}

const PLAYER_EFFECT_LABELS: Array<[string, string]> = [
  ["reverse_gear_turns", "دنده‌عقب"],
  ["friction_zero_turns", "زمین لیز"],
  ["reverse_dice_turns", "تاس معکوس"],
  ["cursed_six_turns", "انفجار ۶"],
  ["bouncing_wall_turns", "پرتگاه"],
];

/** Build the active-effects status chips from GameState (global + per player). */
export function buildEffectChips(
  state: GameState,
  playerName: (playerIndex: number) => string,
): EffectChip[] {
  const chips: EffectChip[] = [];
  const ge = state.global_effects ?? {};
  const players = [...state.players].sort((a, b) => a.index - b.index);

  // Global: roadblocks
  const rawRoadblocks = ge["roadblocks"];
  const roadblocks = Array.isArray(rawRoadblocks)
    ? rawRoadblocks.filter((value): value is number => typeof value === "number")
    : [];
  if (roadblocks.length > 0) {
    chips.push({
      key: "roadblocks",
      label: `دیوار بتنی: ${roadblocks.map((sq) => toPersianDigits(sq)).join("، ")}`,
      tone: "danger",
    });
  }

  // Global: black hole
  const blackHole = asNumber(ge["black_hole_square"]);
  if (blackHole !== null) {
    chips.push({
      key: "black_hole",
      label: `سیاه‌چاله: خانه ${toPersianDigits(blackHole)}`,
      tone: "danger",
    });
  }

  // Global: shared roll
  if (ge["shared_roll_active"] === true) {
    const value = ge["shared_roll_value"];
    let valueText = "در انتظار";
    if (typeof value === "number") valueText = toPersianDigits(value);
    else if (Array.isArray(value) && value.length > 0) {
      valueText = value.map((v) => toPersianDigits(Number(v))).join("، ");
    }
    const remaining = asNumber(ge["shared_roll_remaining"]) ?? 0;
    chips.push({
      key: "shared_roll",
      label: `تاس مشترک: ${valueText}${remaining > 0 ? ` (${toPersianDigits(remaining)} نوبت)` : ""}`,
      tone: "global",
    });
  }

  // Global: dice lock
  const lockNumber = asNumber(ge["dice_lock_number"]);
  const lockTurns = asNumber(ge["dice_lock_turns"]) ?? 0;
  if (lockNumber !== null && lockTurns > 0) {
    chips.push({
      key: "dice_lock",
      label: `قفل تاس: ${toPersianDigits(lockNumber)} (${toPersianDigits(lockTurns)} نوبت)`,
      tone: "danger",
    });
  }

  // Global: sudden death
  const suddenDeath = asNumber(ge["sudden_death_turns_left"]);
  if (suddenDeath !== null && suddenDeath > 0) {
    chips.push({
      key: "sudden_death",
      label: `آخرین بازمانده: ${toPersianDigits(suddenDeath)} نوبت`,
      tone: "danger",
    });
  }

  // Per-player timed effects and pending effects
  for (const player of players) {
    const name = playerName(player.index);
    const effects = state.player_effects?.[String(player.index)] ?? {};
    for (const [key, label] of PLAYER_EFFECT_LABELS) {
      const turns = asNumber(effects[key]) ?? 0;
      if (turns > 0) {
        chips.push({
          key: `pe-${player.index}-${key}`,
          label: `${label} ${name}: ${toPersianDigits(turns)} نوبت`,
          tone: "player",
        });
      }
    }
    const seenPending = new Set<string>();
    for (const raw of player.pending_effects ?? []) {
      if (!raw || typeof raw !== "object") continue;
      const type = String((raw as Record<string, unknown>)["type"] ?? "");
      const label = pendingLabel(type);
      if (!label || seenPending.has(type)) continue;
      const turnsRaw = (raw as Record<string, unknown>)["turns"];
      if (typeof turnsRaw === "number" && turnsRaw <= 0) continue;
      seenPending.add(type);
      chips.push({
        key: `pending-${player.index}-${type}`,
        label: `${label} ${name}`,
        tone: "player",
      });
    }
  }

  // Toll booths
  for (const [key, rawValue] of Object.entries(state.toll_booths ?? {})) {
    const owner = Number(key);
    const charges = asNumber(rawValue) ?? 0;
    if (!Number.isFinite(owner) || charges <= 0) continue;
    chips.push({
      key: `toll-${owner}`,
      label: `عوارض ${playerName(owner)}: ${toPersianDigits(charges)} بار`,
      tone: "global",
    });
  }

  // Tethers
  (state.tethers ?? []).forEach((entry, index) => {
    if (!Array.isArray(entry) || entry.length < 4) return;
    const p1 = Number(entry[0]);
    const p2 = Number(entry[2]);
    if (!Number.isFinite(p1) || !Number.isFinite(p2)) return;
    chips.push({
      key: `tether-${index}`,
      label: `زنجیر: ${playerName(p1)} ↔ ${playerName(p2)}`,
      tone: "link",
    });
  });

  // Parasites
  (state.parasites ?? []).forEach((entry, index) => {
    if (!Array.isArray(entry) || entry.length < 4) return;
    const rider = Number(entry[0]);
    const host = Number(entry[2]);
    if (!Number.isFinite(rider) || !Number.isFinite(host)) return;
    chips.push({
      key: `parasite-${index}`,
      label: `انگل: ${playerName(rider)} سوار بر ${playerName(host)}`,
      tone: "link",
    });
  });

  return chips;
}
