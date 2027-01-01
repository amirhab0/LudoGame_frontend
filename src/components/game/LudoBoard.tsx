import {
  BASE_SLOTS,
  TRACK_CELLS,
  boardCellAt,
  pieceBoardPosition,
  type BoardPosition,
} from "../../lib/boardLayout";
import type { GameState } from "../../lib/types";

interface LudoBoardProps {
  state: GameState;
  myIndex: number | null;
  /** Piece indices of the local player that can move right now. */
  movablePieces: Set<number>;
  /** True when it is the local player's turn with usable dice. */
  canSelectPiece: boolean;
  onPieceClick: (pieceIndex: number) => void;
  playerLabel: (playerIndex: number) => string;
  /** True while a card that targets a shared-track square is being aimed. */
  pickingSquare?: boolean;
  selectedSquare?: number | null;
  onPickSquare?: (trackIndex: number) => void;
}

interface PositionedPiece extends BoardPosition {
  key: string;
  playerIndex: number;
  pieceIndex: number;
  selectable: boolean;
  stacked: boolean;
}

function pct(value: number): string {
  return `${(value / 15) * 100}%`;
}

function stackOffset(count: number, index: number): { dr: number; dc: number } {
  if (count <= 1) return { dr: 0, dc: 0 };
  if (count === 2) {
    return index === 0 ? { dr: -0.17, dc: -0.17 } : { dr: 0.17, dc: 0.17 };
  }
  if (count === 3) {
    const offsets = [
      { dr: -0.19, dc: 0 },
      { dr: 0.19, dc: -0.19 },
      { dr: 0.19, dc: 0.19 },
    ];
    return offsets[index] ?? { dr: 0, dc: 0 };
  }
  if (count === 4) {
    const offsets = [
      { dr: -0.17, dc: -0.17 },
      { dr: -0.17, dc: 0.17 },
      { dr: 0.17, dc: -0.17 },
      { dr: 0.17, dc: 0.17 },
    ];
    return offsets[index] ?? { dr: 0, dc: 0 };
  }
  const angle = (Math.PI * 2 * index) / count;
  const radius = Math.min(0.34, 0.16 + count * 0.025);
  return { dr: Math.sin(angle) * radius, dc: Math.cos(angle) * radius };
}

export function LudoBoard({
  state,
  myIndex,
  movablePieces,
  canSelectPiece,
  onPieceClick,
  playerLabel,
  pickingSquare = false,
  selectedSquare = null,
  onPickSquare,
}: LudoBoardProps) {
  const rawRoadblocks = state.global_effects?.["roadblocks"];
  const roadblockSquares = Array.isArray(rawRoadblocks)
    ? rawRoadblocks.filter(
        (value): value is number =>
          typeof value === "number" && value >= 0 && value < TRACK_CELLS.length,
      )
    : [];
  const rawBlackHole = state.global_effects?.["black_hole_square"];
  const blackHoleSquare =
    typeof rawBlackHole === "number" && rawBlackHole >= 0 && rawBlackHole < TRACK_CELLS.length
      ? rawBlackHole
      : null;

  // ── Build static grid cells (225 positions, void cells skipped visually) ──
  const cells = [];
  for (let row = 0; row < 15; row += 1) {
    for (let col = 0; col < 15; col += 1) {
      const cell = boardCellAt(row, col);
      let className = "cell";
      if (cell.kind === "void") {
        className += " cell-void";
      } else if (cell.kind === "track") {
        className += " cell-track";
      } else if (cell.kind === "safe") {
        className += " cell-safe";
      } else if (cell.kind === "start") {
        className += ` cell-start cell-start-${cell.player}`;
      } else {
        className += ` cell-home cell-home-${cell.player}`;
      }
      cells.push(<div key={`${row}-${col}`} className={className} />);
    }
  }

  // ── Collect and position every piece from the server state ────────────────
  const rawPieces: Array<{
    key: string;
    playerIndex: number;
    pieceIndex: number;
    position: BoardPosition;
  }> = [];

  const players = [...state.players].sort((a, b) => a.index - b.index);
  for (const player of players) {
    const pieces = player.pieces ?? [];
    pieces.forEach((step, pieceIndex) => {
      rawPieces.push({
        key: `${player.index}-${pieceIndex}`,
        playerIndex: player.index,
        pieceIndex,
        position: pieceBoardPosition(player.index, pieceIndex, step),
      });
    });
  }

  const groups = new Map<string, typeof rawPieces>();
  for (const piece of rawPieces) {
    if (piece.position.finished) continue;
    const groupKey = `${piece.position.row.toFixed(2)}:${piece.position.col.toFixed(2)}`;
    const group = groups.get(groupKey);
    if (group) group.push(piece);
    else groups.set(groupKey, [piece]);
  }

  const pieces: PositionedPiece[] = rawPieces.map((piece) => {
    const groupKey = `${piece.position.row.toFixed(2)}:${piece.position.col.toFixed(2)}`;
    const group = groups.get(groupKey) ?? [piece];
    const stackIndex = piece.position.finished ? 0 : group.indexOf(piece);
    const count = piece.position.finished ? 1 : group.length;
    const offset = stackOffset(count, Math.max(0, stackIndex));
    const selectable =
      canSelectPiece &&
      myIndex === piece.playerIndex &&
      movablePieces.has(piece.pieceIndex) &&
      !piece.position.finished;
    return {
      key: piece.key,
      playerIndex: piece.playerIndex,
      pieceIndex: piece.pieceIndex,
      row: piece.position.row + offset.dr,
      col: piece.position.col + offset.dc,
      finished: piece.position.finished,
      selectable,
      stacked: count > 1,
    };
  });

  return (
    <div className="board-frame">
      <div className="board-shell" dir="ltr">
        {[0, 1, 2, 3].map((playerIndex) => (
          <div
            key={playerIndex}
            className={`base-zone base-zone-${playerIndex}`}
            aria-hidden="true"
          />
        ))}

        {BASE_SLOTS.map((slots, playerIndex) =>
          slots.map(([row, col], slotIndex) => (
            <span
              key={`base-slot-${playerIndex}-${slotIndex}`}
              className={`base-slot base-slot-${playerIndex}`}
              style={{ left: pct(col), top: pct(row) }}
              aria-hidden="true"
            />
          )),
        )}

        <div className="board-grid" aria-hidden="true">
          {cells}
        </div>

        <div className="board-center" aria-hidden="true">
          <span className="board-center-inner" />
        </div>

        {roadblockSquares.map((square) => {
          const [row, col] = TRACK_CELLS[square];
          return (
            <span
              key={`roadblock-${square}`}
              className="board-marker marker-roadblock"
              style={{ left: pct(col + 0.5), top: pct(row + 0.5) }}
              aria-hidden="true"
            />
          );
        })}

        {blackHoleSquare !== null ? (
          <span
            className="board-marker marker-blackhole"
            style={{
              left: pct(TRACK_CELLS[blackHoleSquare][1] + 0.5),
              top: pct(TRACK_CELLS[blackHoleSquare][0] + 0.5),
            }}
            aria-hidden="true"
          />
        ) : null}

        {pieces.map((piece) => {
          const classes = [
            "piece",
            `piece-player-${piece.playerIndex % 4}`,
            piece.finished ? "piece-finished" : "",
            piece.stacked ? "piece-stacked" : "",
            piece.selectable ? "piece-movable" : "",
          ]
            .filter(Boolean)
            .join(" ");
          return (
            <button
              key={piece.key}
              type="button"
              className={classes}
              style={{ left: pct(piece.col), top: pct(piece.row) }}
              disabled={!piece.selectable}
              onClick={() => {
                if (piece.selectable) onPieceClick(piece.pieceIndex);
              }}
              aria-label={`مهره ${piece.pieceIndex + 1}، ${playerLabel(piece.playerIndex)}`}
              title={`${playerLabel(piece.playerIndex)} · مهره ${piece.pieceIndex + 1}`}
            >
              <span className="piece-inner" aria-hidden="true" />
            </button>
          );
        })}

        {pickingSquare && onPickSquare
          ? TRACK_CELLS.map(([row, col], index) => (
              <button
                key={`square-pick-${index}`}
                type="button"
                className={`square-picker ${selectedSquare === index ? "is-selected" : ""}`}
                style={{ left: pct(col + 0.5), top: pct(row + 0.5) }}
                onClick={() => onPickSquare(index)}
                aria-label={`خانه مسیر ${index}`}
                aria-pressed={selectedSquare === index}
              />
            ))
          : null}
      </div>
    </div>
  );
}
