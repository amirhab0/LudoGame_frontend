export const IN_BASE = -1;
export const TRACK_LENGTH = 52;
export const SHARED_STEPS = 51;
export const FINISHED_STEP = 56;

/** Where each player enters the shared track. */
export const START_INDEX: Record<number, number> = { 0: 0, 1: 13, 2: 26, 3: 39 };
export const START_PLAYER_BY_TRACK: Record<number, number> = { 0: 0, 13: 1, 26: 2, 39: 3 };
export const SAFE_TRACK_SQUARES = new Set<number>([0, 8, 13, 21, 26, 34, 39, 47]);

/** Recommended colors by player index (0 سبز، 1 قرمز، 2 آبی، 3 زرد). */
export const PLAYER_COLOR_HEX = ["#22c55e", "#ef4444", "#3b82f6", "#f59e0b"] as const;

/** 52 shared track cells in clockwise order, as 15×15 grid [row, col]. */
export const TRACK_CELLS: ReadonlyArray<readonly [number, number]> = [
  [6, 1],
  [6, 2],
  [6, 3],
  [6, 4],
  [6, 5],
  [5, 6],
  [4, 6],
  [3, 6],
  [2, 6],
  [1, 6],
  [0, 6],
  [0, 7],
  [0, 8],
  [1, 8],
  [2, 8],
  [3, 8],
  [4, 8],
  [5, 8],
  [6, 9],
  [6, 10],
  [6, 11],
  [6, 12],
  [6, 13],
  [6, 14],
  [7, 14],
  [8, 14],
  [8, 13],
  [8, 12],
  [8, 11],
  [8, 10],
  [8, 9],
  [9, 8],
  [10, 8],
  [11, 8],
  [12, 8],
  [13, 8],
  [14, 8],
  [14, 7],
  [14, 6],
  [13, 6],
  [12, 6],
  [11, 6],
  [10, 6],
  [9, 6],
  [8, 5],
  [8, 4],
  [8, 3],
  [8, 2],
  [8, 1],
  [8, 0],
  [7, 0],
  [6, 0],
];

const TRACK_INDEX_BY_CELL = new Map<string, number>(
  TRACK_CELLS.map(([row, col], index) => [`${row},${col}`, index]),
);

/** 5 home-column cells for each player, ordered from entry (step 51) to finish (step 55). */
export const HOME_COLUMN_CELLS: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [
    [7, 1],
    [7, 2],
    [7, 3],
    [7, 4],
    [7, 5],
  ],
  [
    [1, 7],
    [2, 7],
    [3, 7],
    [4, 7],
    [5, 7],
  ],
  [
    [7, 13],
    [7, 12],
    [7, 11],
    [7, 10],
    [7, 9],
  ],
  [
    [13, 7],
    [12, 7],
    [11, 7],
    [10, 7],
    [9, 7],
  ],
];

const HOME_CELL_PLAYER = new Map<string, number>();
HOME_COLUMN_CELLS.forEach((cells, playerIndex) => {
  cells.forEach(([row, col]) => HOME_CELL_PLAYER.set(`${row},${col}`, playerIndex));
});

export type BoardCellKind =
  | { kind: "void" }
  | { kind: "track"; trackIndex: number }
  | { kind: "safe"; trackIndex: number }
  | { kind: "start"; trackIndex: number; player: number }
  | { kind: "home"; player: number };

export function boardCellAt(row: number, col: number): BoardCellKind {
  // Center 3×3 is drawn as the central home overlay.
  if (row >= 6 && row <= 8 && col >= 6 && col <= 8) return { kind: "void" };

  const homePlayer = HOME_CELL_PLAYER.get(`${row},${col}`);
  if (homePlayer !== undefined) return { kind: "home", player: homePlayer };

  const trackIndex = TRACK_INDEX_BY_CELL.get(`${row},${col}`);
  if (trackIndex !== undefined) {
    const startPlayer = START_PLAYER_BY_TRACK[trackIndex];
    if (startPlayer !== undefined) return { kind: "start", trackIndex, player: startPlayer };
    if (SAFE_TRACK_SQUARES.has(trackIndex)) return { kind: "safe", trackIndex };
    return { kind: "track", trackIndex };
  }

  return { kind: "void" };
}

/** Base origins (6×6 corners) for players 0..3: top-left, top-right, bottom-right, bottom-left. */
const BASE_ORIGINS: Readonly<Record<number, readonly [number, number]>> = {
  0: [0, 0],
  1: [0, 9],
  2: [9, 9],
  3: [9, 0],
};

const BASE_LOCAL_SLOTS: ReadonlyArray<readonly [number, number]> = [
  [1.7, 1.7],
  [1.7, 4.3],
  [4.3, 1.7],
  [4.3, 4.3],
];

/** 4 slot centers (in cell coordinates, 0..15) inside each player's base. */
export const BASE_SLOTS: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [0, 1, 2, 3].map(
  (playerIndex) => {
    const [rowOffset, colOffset] = BASE_ORIGINS[playerIndex];
    return BASE_LOCAL_SLOTS.map(
      ([row, col]) => [rowOffset + row, colOffset + col] as const,
    );
  },
);

/** Finished pieces cluster near each player's side of the center home. */
const FINISHED_CLUSTER_CENTER: Readonly<Record<number, readonly [number, number]>> = {
  0: [7.5, 6.55],
  1: [6.55, 7.5],
  2: [7.5, 8.45],
  3: [8.45, 7.5],
};

export const FINISHED_SLOTS: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [0, 1, 2, 3].map(
  (playerIndex) => {
    const [row, col] = FINISHED_CLUSTER_CENTER[playerIndex];
    const d = 0.27;
    return [
      [row - d, col - d],
      [row - d, col + d],
      [row + d, col - d],
      [row + d, col + d],
    ] as const;
  },
);

export interface BoardPosition {
  /** Center coordinates in cell units (0..15). */
  row: number;
  col: number;
  finished: boolean;
}

export function pieceBoardPosition(
  playerIndex: number,
  pieceIndex: number,
  step: number,
): BoardPosition {
  const player = ((playerIndex % 4) + 4) % 4;
  const slot = pieceIndex % 4;

  if (step === IN_BASE) {
    const [row, col] = BASE_SLOTS[player][slot] ?? BASE_SLOTS[player][0];
    return { row, col, finished: false };
  }
  if (step === FINISHED_STEP) {
    const [row, col] = FINISHED_SLOTS[player][slot] ?? FINISHED_SLOTS[player][0];
    return { row, col, finished: true };
  }
  if (step >= 0 && step <= SHARED_STEPS - 1) {
    const trackIndex = (START_INDEX[player] + step) % TRACK_LENGTH;
    const [row, col] = TRACK_CELLS[trackIndex] ?? TRACK_CELLS[0];
    return { row: row + 0.5, col: col + 0.5, finished: false };
  }
  if (step >= SHARED_STEPS && step < FINISHED_STEP) {
    const homeIndex = Math.min(4, Math.max(0, step - SHARED_STEPS));
    const [row, col] = HOME_COLUMN_CELLS[player][homeIndex] ?? HOME_COLUMN_CELLS[player][4];
    return { row: row + 0.5, col: col + 0.5, finished: false };
  }
  return { row: 7.5, col: 7.5, finished: false };
}
