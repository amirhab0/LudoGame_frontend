import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ApiErrorNote, useCooldown } from "../components/ApiErrorNote";
import { Avatar } from "../components/Avatar";
import { Banner } from "../components/Banner";
import { IconChat, IconDice, IconGem, IconRefresh, IconX } from "../components/Icons";
import { MessageActionsModal, type MessageActionTarget } from "../components/MessageActionsModal";
import { MessageBubble } from "../components/MessageBubble";
import { Modal } from "../components/Modal";
import { NotificationBell } from "../components/NotificationBell";
import { Topbar } from "../components/Topbar";
import { useToast } from "../components/Toast";
import { LudoBoard } from "../components/game/LudoBoard";
import { authApi, chatApi, gamesApi, socialApi } from "../lib/api";
import { FINISHED_STEP, IN_BASE } from "../lib/boardLayout";
import { CARD_TARGET_LABELS, CARD_TARGET_SHORT, cardInfo } from "../lib/cards";
import { buildEffectChips } from "../lib/effects";
import { isChatDisabledError, mapHttpError, rateLimitMessage } from "../lib/errors";
import { isLobbyResponse, playerColorName } from "../lib/game";
import { legalPieces } from "../lib/gameRules";
import { connectGameSocket, type SocketSend } from "../lib/gameSocket";
import { formatMessageClock, mergeMessages } from "../lib/messages";
import { toPersianDigits } from "../lib/persian";
import { updatePlayer, useSession } from "../lib/session";
import type { ApiError, ApiResult, GameChatMessage, GameState } from "../lib/types";

const POLL_INTERVAL_MS = 1500;

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return toPersianDigits(`${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`);
}

export default function GamePage() {
  const { gameId = "" } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { player } = useSession();
  const myId = player?.player_id ?? "";
  const myName = (player?.display_name ?? "").trim() || player?.username || "";
  const myNameRef = useRef(myName);
  myNameRef.current = myName;

  const [gameState, setGameState] = useState<GameState | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<ApiError | null>(null);
  const [selectedDie, setSelectedDie] = useState<number | null>(null);
  const [lastRollShown, setLastRollShown] = useState<number[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [winnerOpen, setWinnerOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  // Milestone 5: card sheet / targeting / reroll
  const [cardSheet, setCardSheet] = useState<{ cardId: string; handIndex: number } | null>(null);
  const [cardStep, setCardStep] = useState<"info" | "target_player">("info");
  const [targetPlayerId, setTargetPlayerId] = useState<string | null>(null);
  const [cardError, setCardError] = useState<ApiError | null>(null);
  const [squareTarget, setSquareTarget] = useState<string | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<number | null>(null);
  const [rerollOpen, setRerollOpen] = useState(false);
  const [rerollError, setRerollError] = useState<ApiError | null>(null);
  const rerollCooldown = useCooldown(rerollError);

  // Milestone 6: in-game chat drawer
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<GameChatMessage[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatLoaded, setChatLoaded] = useState(false);
  const [chatLoadError, setChatLoadError] = useState<ApiError | null>(null);
  const [chatDisabled, setChatDisabled] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatSending, setChatSending] = useState(false);
  const [chatError, setChatError] = useState<ApiError | null>(null);
  const [chatUnread, setChatUnread] = useState(0);
  const [chatReloadKey, setChatReloadKey] = useState(0);
  const [chatActionTarget, setChatActionTarget] = useState<MessageActionTarget | null>(null);
  const chatCooldown = useCooldown(chatError);
  const gameSocketSendRef = useRef<SocketSend | null>(null);
  const chatOpenRef = useRef(false);
  const chatListRef = useRef<HTMLDivElement | null>(null);

  const stateVersionRef = useRef(0);
  const pollInFlightRef = useRef(false);
  const timeoutFetchKeyRef = useRef<string | null>(null);

  const applyState = useCallback((next: GameState) => {
    stateVersionRef.current += 1;
    setGameState(next);
    setError(null);
    setLoading(false);
  }, []);

  const fetchState = useCallback(async () => {
    if (pollInFlightRef.current) return;
    pollInFlightRef.current = true;
    const versionAtStart = stateVersionRef.current;
    const res = await gamesApi.getGame(gameId);
    pollInFlightRef.current = false;
    if (versionAtStart !== stateVersionRef.current) return;
    if (!res.ok) return;
    if (isLobbyResponse(res.data)) {
      navigate(`/lobby/${encodeURIComponent(gameId)}`, { replace: true });
      return;
    }
    applyState(res.data);
  }, [gameId, navigate, applyState]);

  // Initial load + name resolution + polling fallback + game WebSocket.
  useEffect(() => {
    if (!gameId) return;
    let active = true;
    setLoading(true);
    setError(null);
    setGameState(null);
    setNames({});
    setSelectedDie(null);
    setLastRollShown([]);
    setActionError(null);
    setWinnerOpen(false);
    setCardSheet(null);
    setCardStep("info");
    setTargetPlayerId(null);
    setCardError(null);
    setSquareTarget(null);
    setSelectedSquare(null);
    setRerollOpen(false);
    setRerollError(null);
    stateVersionRef.current = 0;
    pollInFlightRef.current = false;
    timeoutFetchKeyRef.current = null;

    void (async () => {
      const res = await gamesApi.getGame(gameId);
      if (!active) return;
      if (!res.ok) {
        setError(res.error);
        setLoading(false);
        return;
      }
      if (isLobbyResponse(res.data)) {
        navigate(`/lobby/${encodeURIComponent(gameId)}`, { replace: true });
        return;
      }
      applyState(res.data);

      const ids = Array.from(new Set(res.data.players.map((p) => p.player_id)));
      const resolved: Record<string, string> = {};
      if (myId) resolved[myId] = myNameRef.current;
      const missing = ids.filter((id) => Boolean(id) && id !== myId);
      const lookups = await Promise.all(missing.map((id) => socialApi.lookupById(id)));
      if (!active) return;
      lookups.forEach((lookup, index) => {
        if (!lookup.ok) return;
        const profile = lookup.data;
        const label = (profile.display_name ?? "").trim() || profile.username || "";
        if (label) resolved[missing[index]] = label;
      });
      setNames(resolved);
    })();

    const pollTimer = window.setInterval(() => {
      if (!document.hidden) void fetchState();
    }, POLL_INTERVAL_MS);

    const disconnect = connectGameSocket({
      gameId,
      onOpen: (send) => {
        gameSocketSendRef.current = send;
      },
      onClose: () => {
        gameSocketSendRef.current = null;
      },
      onMessage: (message) => {
        if (!active) return;
        if (message.type === "game_state" && message.state && typeof message.state === "object") {
          applyState(message.state as GameState);
        } else if (message.type === "turn_timeout") {
          void fetchState();
        } else if (message.type === "chat") {
          const raw = message.message;
          if (raw && typeof raw === "object") {
            const data = raw as Partial<GameChatMessage>;
            if (
              typeof data.id === "number" &&
              typeof data.player_id === "string" &&
              typeof data.message === "string"
            ) {
              const incoming: GameChatMessage = {
                id: data.id,
                player_id: data.player_id,
                message: data.message,
                timestamp: typeof data.timestamp === "string" ? data.timestamp : null,
                type: typeof data.type === "string" ? data.type : "game_chat",
              };
              setChatMessages((prev) => mergeMessages(prev, [incoming]));
              if (incoming.player_id !== myId && !chatOpenRef.current) {
                setChatUnread((count) => count + 1);
              }
            }
          }
        } else if (message.type === "chat_deleted") {
          const messageId = Number(message.message_id);
          if (Number.isInteger(messageId)) {
            setChatMessages((prev) => prev.filter((item) => item.id !== messageId));
          }
        } else if (message.type === "error") {
          const detail = typeof message.detail === "string" ? message.detail : "";
          if (/chat|message|rate limit/i.test(detail)) {
            if (/chat is disabled/i.test(detail)) {
              setChatDisabled(true);
              setChatError(null);
            } else if (/rate limit/i.test(detail)) {
              const retryRaw = Number(message.retry_after);
              const retry = Number.isFinite(retryRaw) && retryRaw > 0 ? retryRaw : undefined;
              setChatError({
                status: 429,
                message: rateLimitMessage(retry),
                code: detail,
                retryAfterSeconds: retry,
                receivedAt: Date.now(),
              });
            } else {
              setChatError(mapHttpError(400, { detail }));
            }
          }
        }
      },
    });

    return () => {
      active = false;
      gameSocketSendRef.current = null;
      window.clearInterval(pollTimer);
      disconnect();
    };
  }, [gameId, navigate, applyState, fetchState, myId, reloadKey]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, []);

  // In-game chat history load / reset when the game changes.
  useEffect(() => {
    if (!gameId) return;
    let active = true;
    chatOpenRef.current = false;
    setChatOpen(false);
    setChatMessages([]);
    setChatUnread(0);
    setChatInput("");
    setChatSending(false);
    setChatError(null);
    setChatActionTarget(null);
    setChatLoading(true);
    setChatLoaded(false);
    setChatLoadError(null);
    setChatDisabled(false);
    void (async () => {
      const res = await chatApi.getGameChat(gameId, 50);
      if (!active) return;
      setChatLoading(false);
      setChatLoaded(true);
      if (!res.ok) {
        if (isChatDisabledError(res.error)) {
          setChatDisabled(true);
          setChatLoadError(null);
        } else {
          setChatLoadError(res.error);
        }
        return;
      }
      setChatLoadError(null);
      setChatMessages((prev) => mergeMessages(prev, res.data.messages ?? []));
    })();
    return () => {
      active = false;
    };
  }, [gameId, myId, reloadKey, chatReloadKey]);

  // Escape cancels board square-picking mode (used by square target cards).
  useEffect(() => {
    if (!squareTarget) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && actionBusy !== "card") {
        setSquareTarget(null);
        setSelectedSquare(null);
        setCardError(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [squareTarget, actionBusy]);

  // Keep unread state in sync with the drawer and handle Escape to close it.
  useEffect(() => {
    chatOpenRef.current = chatOpen;
    if (chatOpen) setChatUnread(0);
  }, [chatOpen]);

  useEffect(() => {
    if (!chatOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && chatActionTarget === null) setChatOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [chatOpen, chatActionTarget]);

  useEffect(() => {
    if (!chatOpen) return;
    const el = chatListRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chatOpen, chatMessages.length, chatDisabled]);

  // ── Derived state (hooks must run before any early return) ────────────────
  const playersSorted = useMemo(
    () => (gameState ? [...gameState.players].sort((a, b) => a.index - b.index) : []),
    [gameState],
  );
  const myPlayer = playersSorted.find((p) => p.player_id === myId) ?? null;
  const myIndex = myPlayer?.index ?? null;
  const isHost = playersSorted.length > 0 && playersSorted[0].player_id === myId;
  const winnerIndex = gameState?.winner ?? null;
  const finished = Boolean(gameState && (gameState.status === "finished" || winnerIndex !== null));
  const myOut = Boolean(gameState && myIndex !== null && gameState.forfeited.includes(myIndex));
  const isMyTurn = Boolean(
    gameState &&
      !finished &&
      !myOut &&
      gameState.status === "active" &&
      myIndex !== null &&
      gameState.current_player === myIndex,
  );
  const currentPlayer = gameState
    ? playersSorted.find((p) => p.index === gameState.current_player) ?? null
    : null;
  const myHand = myPlayer?.hand ?? [];
  const gems = player?.gems ?? 0;
  const targetingSquare = squareTarget !== null;
  const canPlayCards = isMyTurn && !finished && !myOut && actionBusy === null && !targetingSquare;

  const lastRoll = useMemo(() => gameState?.last_roll ?? [], [gameState]);
  const lastRollKey = lastRoll.join(",");

  useEffect(() => {
    if (lastRoll.length === 0) {
      setSelectedDie(null);
    } else if (lastRoll.length === 1) {
      setSelectedDie(lastRoll[0]);
    } else {
      setSelectedDie((previous) =>
        previous !== null && lastRoll.includes(previous) ? previous : null,
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastRollKey]);

  useEffect(() => {
    if (winnerIndex !== null) setWinnerOpen(true);
  }, [winnerIndex]);

  // Close card/target UI if the turn ends or the game finishes elsewhere.
  useEffect(() => {
    if (cardSheet === null && squareTarget === null) return;
    if (finished || !isMyTurn) {
      if (actionBusy === "card") return;
      setCardSheet(null);
      setCardStep("info");
      setTargetPlayerId(null);
      setSquareTarget(null);
      setSelectedSquare(null);
      setCardError(null);
    }
  }, [finished, isMyTurn, cardSheet, squareTarget, actionBusy]);

  let remainingSeconds = 0;
  let timerFraction = 0;
  let hasTimer = false;
  if (gameState && !finished && gameState.turn_started_at && gameState.turn_timeout_seconds > 0) {
    const startMs = Date.parse(gameState.turn_started_at);
    if (Number.isFinite(startMs)) {
      const totalMs = gameState.turn_timeout_seconds * 1000;
      const remainMs = Math.max(0, startMs + totalMs - nowMs);
      remainingSeconds = Math.ceil(remainMs / 1000);
      timerFraction = Math.max(0, Math.min(1, remainMs / totalMs));
      hasTimer = true;
    }
  }
  const timerDanger = hasTimer && remainingSeconds <= 15;
  const turnKey =
    gameState && !finished
      ? `${gameState.current_player}:${gameState.turn_count}:${gameState.turn_started_at ?? ""}:${gameState.turn_timeout_seconds}`
      : "";

  // When the countdown hits zero, resync once for this turn; the server's
  // background loop auto-passes expired turns and sends a WS turn_timeout event.
  useEffect(() => {
    if (!gameState || finished || !hasTimer || remainingSeconds > 0) return;
    if (timeoutFetchKeyRef.current === turnKey) return;
    timeoutFetchKeyRef.current = turnKey;
    void fetchState();
  }, [gameState, finished, hasTimer, remainingSeconds, turnKey, fetchState]);

  const movablePieces = useMemo(() => {
    if (!gameState || myIndex === null || !isMyTurn || finished || actionBusy !== null) {
      return new Set<number>();
    }
    const roll = gameState.last_roll ?? [];
    if (roll.length === 0) return new Set<number>();
    const dice =
      selectedDie !== null && roll.includes(selectedDie) ? [selectedDie] : roll;
    const result = new Set<number>();
    for (const die of dice) {
      for (const pieceIndex of legalPieces(gameState, myIndex, die)) {
        result.add(pieceIndex);
      }
    }
    return result;
  }, [gameState, myIndex, isMyTurn, finished, actionBusy, selectedDie]);

  // ── Early states ──────────────────────────────────────────────────────────
  if (loading && !gameState) {
    return (
      <div className="app-page">
        <Topbar />
        <main className="app-main game-main">
          <div className="list-loading">
            <span className="spinner" aria-hidden="true" />
            در حال بارگذاری بازی…
          </div>
        </main>
      </div>
    );
  }

  if (!gameState) {
    return (
      <div className="app-page">
        <Topbar />
        <main className="app-main game-main">
          <div className="room-wrap">
            <section className="card">
              <ApiErrorNote error={error} />
              <div className="form-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setReloadKey((k) => k + 1)}
                >
                  تلاش دوباره
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => navigate("/lobbies")}>
                  بازگشت به بازی‌ها
                </button>
              </div>
            </section>
          </div>
        </main>
      </div>
    );
  }

  // ── Helpers / handlers ────────────────────────────────────────────────────
  const nameOfPlayer = (p: { player_id?: string | null; index: number }): string => {
    const id = p.player_id ?? "";
    if (id) {
      if (id === myId && myName) return myName;
      const resolved = names[id];
      if (resolved) return resolved;
    }
    return `بازیکن ${toPersianDigits(p.index + 1)}`;
  };

  const playerLabelForBoard = (playerIndex: number): string => {
    const found = playersSorted.find((p) => p.index === playerIndex);
    return found ? nameOfPlayer(found) : `بازیکن ${toPersianDigits(playerIndex + 1)}`;
  };

  const winnerPlayer =
    winnerIndex !== null ? playersSorted.find((p) => p.index === winnerIndex) ?? null : null;
  const winnerName =
    winnerPlayer?.player_id
      ? nameOfPlayer(winnerPlayer)
      : winnerIndex !== null
        ? `بازیکن ${toPersianDigits(winnerIndex + 1)}`
        : null;

  const actionableRoll = !finished && isMyTurn ? lastRoll : [];
  const showDice =
    actionableRoll.length > 0
      ? actionableRoll
      : lastRollShown.length > 0
        ? lastRollShown
        : lastRoll;

  const handleRoll = async () => {
    if (!gameState || actionBusy || !isMyTurn || finished || lastRoll.length > 0) return;
    setActionBusy("roll");
    setActionError(null);
    const res = await gamesApi.rollDice(gameId);
    setActionBusy(null);
    if (!res.ok) {
      setActionError(res.error);
      void fetchState();
      return;
    }
    setLastRollShown(res.data.dice ?? []);
    applyState(res.data.state);
    if (res.data.skipped) {
      toast("نوبت تو بدون حرکت رد شد.", "info");
    } else if (res.data.no_moves) {
      toast("با این تاس هیچ حرکتی ممکن نیست؛ نوبت رد شد.", "info");
    }
  };

  const submitMove = async (pieceIndex: number, die: number) => {
    if (!gameState || actionBusy || !isMyTurn || finished) return;
    const before = gameState.players;
    setActionBusy("move");
    setActionError(null);
    const res = await gamesApi.movePiece(gameId, pieceIndex, die);
    setActionBusy(null);
    if (!res.ok) {
      setActionError(res.error);
      void fetchState();
      return;
    }
    const after = res.data.state;
    applyState(after);

    let captured = false;
    let reachedHome = false;
    for (const playerBefore of before) {
      const playerAfter = after.players.find((p) => p.index === playerBefore.index);
      if (!playerAfter) continue;
      if (playerBefore.index === myIndex) {
        const finishedBefore = playerBefore.pieces.filter((step) => step === FINISHED_STEP).length;
        const finishedAfter = playerAfter.pieces.filter((step) => step === FINISHED_STEP).length;
        if (finishedAfter > finishedBefore) reachedHome = true;
      } else {
        const baseBefore = playerBefore.pieces.filter((step) => step === IN_BASE).length;
        const baseAfter = playerAfter.pieces.filter((step) => step === IN_BASE).length;
        if (baseAfter > baseBefore) captured = true;
      }
    }
    if (reachedHome) toast("مهره به خانه رسید!", "success");
    else if (captured) toast("مهره حریف به خانه فرستاده شد!", "success");
  };

  const handlePieceClick = (pieceIndex: number) => {
    if (!gameState || myIndex === null || actionBusy || !isMyTurn || finished) return;
    const roll = gameState.last_roll ?? [];
    if (roll.length === 0) return;
    let die: number | null = null;
    if (
      selectedDie !== null &&
      roll.includes(selectedDie) &&
      legalPieces(gameState, myIndex, selectedDie).includes(pieceIndex)
    ) {
      die = selectedDie;
    }
    if (die === null) {
      die = roll.find((value) => legalPieces(gameState, myIndex, value).includes(pieceIndex)) ?? null;
    }
    if (die === null) return;
    void submitMove(pieceIndex, die);
  };

  const handlePass = async () => {
    if (!gameState || actionBusy || !isMyTurn || finished) return;
    setActionBusy("pass");
    setActionError(null);
    const res = await gamesApi.passTurn(gameId);
    setActionBusy(null);
    if (!res.ok) {
      setActionError(res.error);
      void fetchState();
      return;
    }
    applyState(res.data.state);
    setSelectedDie(null);
    toast("نوبت رد شد.", "info");
  };

  const handleForfeit = async () => {
    if (!gameState || actionBusy) return;
    setActionBusy("forfeit");
    setActionError(null);
    const res = await gamesApi.forfeitGame(gameId);
    setActionBusy(null);
    setLeaveOpen(false);
    if (!res.ok) {
      setActionError(res.error);
      return;
    }
    toast("از بازی خارج شدی و بازی را ترک کردی.", "info");
    navigate("/lobbies", { replace: true });
  };

  const handleDelete = async () => {
    if (actionBusy) return;
    setActionBusy("delete");
    setActionError(null);
    const res = await gamesApi.deleteGame(gameId);
    setActionBusy(null);
    setDeleteOpen(false);
    if (!res.ok) {
      setActionError(res.error);
      return;
    }
    toast("بازی حذف شد.", "info");
    navigate("/lobbies", { replace: true });
  };

  // ── Card / reroll handlers ────────────────────────────────────────────────
  const effectChips = buildEffectChips(gameState, playerLabelForBoard);
  const sheetCard = cardSheet ? cardInfo(cardSheet.cardId) : null;
  const squareCardDef = squareTarget ? cardInfo(squareTarget) : null;
  const targetOpponents = playersSorted.filter(
    (member) => member.index !== myIndex && !gameState.forfeited.includes(member.index),
  );

  const openCardSheet = (cardId: string, handIndex: number) => {
    if (!canPlayCards) return;
    setCardSheet({ cardId, handIndex });
    setCardStep("info");
    setTargetPlayerId(null);
    setCardError(null);
    setSquareTarget(null);
    setSelectedSquare(null);
  };

  const closeCardSheet = () => {
    if (actionBusy === "card") return;
    setCardSheet(null);
    setCardStep("info");
    setTargetPlayerId(null);
    setCardError(null);
  };

  const playCard = async (
    cardId: string,
    options: { targetPlayerId?: string; targetSquare?: number } = {},
  ) => {
    if (!gameState || actionBusy || !isMyTurn || finished) return;
    setActionBusy("card");
    setCardError(null);
    const payload: {
      player_id: string;
      card_id: string;
      target_player_id?: string;
      target_square?: number;
    } = { player_id: myId, card_id: cardId };
    if (options.targetPlayerId !== undefined) payload.target_player_id = options.targetPlayerId;
    if (options.targetSquare !== undefined) payload.target_square = options.targetSquare;
    const res = await gamesApi.playCard(gameId, payload);
    setActionBusy(null);
    if (!res.ok) {
      setCardError(res.error);
      void fetchState();
      return;
    }
    applyState(res.data.state);
    setCardSheet(null);
    setCardStep("info");
    setTargetPlayerId(null);
    setSquareTarget(null);
    setSelectedSquare(null);
    setCardError(null);
    toast(`کارت «${cardInfo(cardId).name}» اجرا شد.`, "success");
  };

  const cancelSquareTarget = () => {
    if (actionBusy === "card") return;
    setSquareTarget(null);
    setSelectedSquare(null);
    setCardError(null);
  };

  const confirmSquareTarget = () => {
    if (!squareTarget || selectedSquare === null) return;
    void playCard(squareTarget, { targetSquare: selectedSquare });
  };

  const openReroll = () => {
    if (!gameState || finished || myOut || actionBusy !== null || targetingSquare || myHand.length === 0) {
      return;
    }
    setRerollError(null);
    setRerollOpen(true);
  };

  const closeReroll = () => {
    if (actionBusy === "reroll") return;
    setRerollOpen(false);
    setRerollError(null);
  };

  const handleReroll = async () => {
    if (!gameState || actionBusy || rerollCooldown > 0) return;
    setActionBusy("reroll");
    setRerollError(null);
    const res = await gamesApi.rerollCards(gameId, myId);
    if (!res.ok) {
      setActionBusy(null);
      setRerollError(res.error);
      return;
    }
    applyState(res.data.state);
    const me = await authApi.me();
    setActionBusy(null);
    if (me.ok) updatePlayer(me.data);
    setRerollOpen(false);
    toast("کارت‌های جدید کشیده شد.", "success");
  };

  // ── Chat handlers ─────────────────────────────────────────────────────────
  const handleSendChat = async () => {
    if (chatDisabled || chatSending || !myId) return;
    const text = chatInput.trim();
    if (!text) return;
    if (text.length > 500) {
      setChatError({ status: 400, message: "پیام خیلی بلند است (حداکثر ۵۰۰ کاراکتر)." });
      return;
    }
    if (chatCooldown > 0) return;
    setChatError(null);
    setChatSending(true);
    const send = gameSocketSendRef.current;
    if (send && send({ type: "chat", message: text })) {
      setChatSending(false);
      setChatInput("");
      return;
    }
    const res = await chatApi.sendGameChat(gameId, myId, text);
    setChatSending(false);
    if (!res.ok) {
      if (isChatDisabledError(res.error)) {
        setChatDisabled(true);
        setChatError(null);
        return;
      }
      setChatError(res.error);
      return;
    }
    if (res.data.message) {
      setChatMessages((prev) => mergeMessages(prev, [res.data.message]));
    }
    setChatInput("");
  };

  const openChatActions = (msg: GameChatMessage) => {
    const isOwn = msg.player_id === myId;
    setChatActionTarget({
      messageId: msg.id,
      messageType: "game_chat",
      isOwn,
      canDelete: isOwn || isHost,
      preview: msg.message.length > 120 ? `${msg.message.slice(0, 117)}…` : msg.message,
    });
  };

  const handleChatDelete = async (target: MessageActionTarget): Promise<ApiResult<unknown>> => {
    const res = await chatApi.deleteGameChat(gameId, target.messageId);
    if (res.ok) {
      setChatMessages((prev) => prev.filter((item) => item.id !== target.messageId));
    }
    return res;
  };

  const handleChatReport = (target: MessageActionTarget, reason: string): Promise<ApiResult<unknown>> => {
    return chatApi.reportMessage("game_chat", target.messageId, reason);
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="game-page">
      <div className="game-stage">
          <section className="board-panel" aria-label="صفحه بازی">
            <div className="board-wrap">
              <LudoBoard
                state={gameState}
                myIndex={myIndex}
                movablePieces={movablePieces}
                canSelectPiece={
                  isMyTurn &&
                  actionBusy === null &&
                  !finished &&
                  lastRoll.length > 0 &&
                  !targetingSquare &&
                  cardSheet === null
                }
                onPieceClick={handlePieceClick}
                playerLabel={playerLabelForBoard}
                pickingSquare={targetingSquare}
                selectedSquare={selectedSquare}
                onPickSquare={(square) => setSelectedSquare(square)}
              />

              {chatOpen ? (
                <aside className="chat-popup" role="region" aria-label="چت بازی">
                  <header className="chat-head">
                    <div className="chat-head-info">
                      <h2>چت بازی</h2>
                      <span>{`${toPersianDigits(playersSorted.length)} بازیکن`}</span>
                    </div>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => setChatOpen(false)}
                      aria-label="بستن چت"
                    >
                      <IconX size={16} />
                    </button>
                  </header>
                  {chatDisabled ? (
                    <div className="chat-disabled-box">
                      <Banner variant="warning">چت توسط مدیر غیرفعال شده است.</Banner>
                    </div>
                  ) : (
                    <>
                      <div className="chat-messages" ref={chatListRef} aria-live="polite">
                        {chatLoading && !chatLoaded ? (
                          <div className="list-loading">
                            <span className="spinner" aria-hidden="true" />
                            در حال بارگذاری چت…
                          </div>
                        ) : chatLoadError && chatMessages.length === 0 ? (
                          <div className="chat-load-error">
                            <ApiErrorNote error={chatLoadError} />
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => setChatReloadKey((key) => key + 1)}
                            >
                              تلاش دوباره
                            </button>
                          </div>
                        ) : chatMessages.length === 0 ? (
                          <p className="chat-empty">هنوز پیامی نیست. اولین پیام را بفرست!</p>
                        ) : (
                          chatMessages.map((msg) => {
                            const sender =
                              playersSorted.find((member) => member.player_id === msg.player_id) ??
                              null;
                            const isOwnMsg = msg.player_id === myId;
                            const senderName = sender
                              ? nameOfPlayer(sender)
                              : isOwnMsg
                                ? myName || "تو"
                                : "بازیکن";
                            return (
                              <MessageBubble
                                key={msg.id}
                                messageId={msg.id}
                                text={msg.message}
                                timestampLabel={formatMessageClock(msg.timestamp)}
                                senderName={senderName}
                                senderIndex={sender ? sender.index : null}
                                isOwn={isOwnMsg}
                                onOpenActions={() => openChatActions(msg)}
                              />
                            );
                          })
                        )}
                      </div>
                      <div className="chat-foot">
                        <ApiErrorNote error={chatError} />
                        <form
                          className="chat-compose"
                          onSubmit={(event) => {
                            event.preventDefault();
                            void handleSendChat();
                          }}
                        >
                          <input
                            type="text"
                            className="input chat-input"
                            value={chatInput}
                            onChange={(event) => {
                              setChatInput(event.target.value);
                              if (chatError && chatError.status !== 429) setChatError(null);
                            }}
                            placeholder="پیامت را بنویس…"
                            aria-label="متن پیام"
                            maxLength={500}
                            autoComplete="off"
                            disabled={chatSending}
                          />
                          <button
                            type="submit"
                            className="btn btn-primary chat-send"
                            disabled={
                              chatSending || chatCooldown > 0 || chatInput.trim().length === 0
                            }
                          >
                            {chatSending ? (
                              <span className="spinner" aria-hidden="true" />
                            ) : (
                              "ارسال"
                            )}
                          </button>
                        </form>
                      </div>
                    </>
                  )}
                </aside>
              ) : null}
            </div>
          </section>

          <aside className="game-side">
            <section
              className={`card turn-card ${isMyTurn ? "turn-card-mine" : ""}`}
              aria-labelledby="turn-title"
            >
              {finished ? (
                <div className="card-head">
                  <h2 id="turn-title">بازی تمام شد</h2>
                  <p>{winnerName ? `برنده: ${winnerName}` : "این بازی به پایان رسیده است."}</p>
                </div>
              ) : myOut ? (
                <>
                  <h2 id="turn-title" className="sr-title">وضعیت بازی</h2>
                  <Banner variant="warning">شما از این بازی خارج شده‌اید.</Banner>
                </>
              ) : (
                <>
                  <div className="turn-top">
                    <div>
                      <span className="turn-eyebrow" id="turn-title">
                        نوبت
                      </span>
                      <div className="turn-player">
                        {currentPlayer ? (
                          <>
                            <span
                              className={`player-dot-sm player-color-${currentPlayer.index % 4}`}
                              aria-hidden="true"
                            />
                            <strong className={isMyTurn ? "turn-mine-text" : ""}>
                              {isMyTurn ? "نوبت توست" : `نوبت ${nameOfPlayer(currentPlayer)}`}
                            </strong>
                          </>
                        ) : null}
                      </div>
                    </div>
                    {hasTimer ? (
                      <div
                        className={`turn-timer ${timerDanger ? "is-danger" : ""}`}
                        aria-label="زمان باقی‌مانده نوبت"
                      >
                        {formatClock(remainingSeconds)}
                      </div>
                    ) : null}
                  </div>

                  {hasTimer ? (
                    <div className="timer-bar" aria-hidden="true">
                      <span
                        className={`timer-bar-fill ${timerDanger ? "is-danger" : ""}`}
                        style={{ width: `${timerFraction * 100}%` }}
                      />
                    </div>
                  ) : null}

                  {effectChips.length > 0 ? (
                    <div className="effects-row" aria-label="اثرات فعال">
                      {effectChips.map((chip) => (
                        <span key={chip.key} className={`effect-chip effect-${chip.tone}`}>
                          {chip.label}
                        </span>
                      ))}
                    </div>
                  ) : null}

                  <div className="dice-panel">
                    <span className="dice-label">تاس</span>
                    <div className="dice-row">
                      {showDice.length > 0 ? (
                        showDice.map((value, index) => {
                          const actionable = actionableRoll.length > 0 && actionableRoll.includes(value);
                          if (actionable) {
                            return (
                              <button
                                key={`${value}-${index}`}
                                type="button"
                                className={`die-btn ${selectedDie === value ? "is-selected" : ""}`}
                                onClick={() => setSelectedDie(value)}
                                disabled={actionBusy !== null || targetingSquare}
                                aria-pressed={selectedDie === value}
                                aria-label={`تاس ${toPersianDigits(value)}`}
                              >
                                {toPersianDigits(value)}
                              </button>
                            );
                          }
                          return (
                            <span
                              key={`${value}-${index}`}
                              className="die-btn die-btn-muted"
                              aria-hidden="true"
                            >
                              {toPersianDigits(value)}
                            </span>
                          );
                        })
                      ) : (
                        <span className="die-btn die-btn-empty" aria-hidden="true">
                          —
                        </span>
                      )}
                    </div>
                    <p className="dice-hint">
                      {actionableRoll.length > 1 && selectedDie === null
                        ? "یکی از تاس‌ها را انتخاب کن، سپس مهره را حرکت بده."
                        : actionableRoll.length > 0
                          ? "مهره قابل حرکت را روی صفحه انتخاب کن."
                          : isMyTurn
                            ? "برای شروع نوبت، تاس بریز."
                            : "در انتظار حرکت حریف…"}
                    </p>
                  </div>

                  <ApiErrorNote error={actionError} />

                  <div className="turn-actions">
                    <button
                      type="button"
                      className="btn btn-primary btn-roll"
                      onClick={() => void handleRoll()}
                      disabled={
                        actionBusy !== null || !isMyTurn || lastRoll.length > 0 || targetingSquare
                      }
                    >
                      {actionBusy === "roll" ? (
                        <>
                          <span className="spinner" aria-hidden="true" />
                          در حال ریختن…
                        </>
                      ) : (
                        <>
                          <IconDice size={19} />
                          رول تاس
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => void handlePass()}
                      disabled={actionBusy !== null || !isMyTurn || targetingSquare}
                    >
                      {actionBusy === "pass" ? (
                        <>
                          <span className="spinner" aria-hidden="true" />
                          در حال پاس…
                        </>
                      ) : (
                        "پاس کردن نوبت"
                      )}
                    </button>
                  </div>

                  <div className="hand-panel" aria-label="کارت‌های من">
                    <div className="hand-head">
                      <span className="hand-title">کارت‌های من</span>
                      <span className="hand-gems" title="جم">
                        <IconGem size={14} />
                        {toPersianDigits(gems)}
                      </span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm hand-reroll"
                        onClick={openReroll}
                        disabled={
                          finished ||
                          myOut ||
                          actionBusy !== null ||
                          targetingSquare ||
                          myHand.length === 0
                        }
                      >
                        <IconRefresh size={14} />
                        <span>{`تعویض (${toPersianDigits(10)} جم)`}</span>
                      </button>
                    </div>
                    {myHand.length === 0 ? (
                      <p className="hand-empty">کارتی نداری.</p>
                    ) : (
                      <div className="hand-grid">
                        {myHand.map((cardId, index) => {
                          const def = cardInfo(cardId);
                          return (
                            <button
                              key={`${cardId}-${index}`}
                              type="button"
                              className={`hand-card target-${def.targets}`}
                              onClick={() => openCardSheet(cardId, index)}
                              disabled={!canPlayCards}
                              title={
                                canPlayCards
                                  ? def.name
                                  : "فقط در نوبت خودت می‌توانی کارت بازی کنی"
                              }
                            >
                              <span className="hand-card-name">{def.name}</span>
                              <span className="hand-card-tag">{CARD_TARGET_SHORT[def.targets]}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              )}
              {finished && actionError ? <ApiErrorNote error={actionError} /> : null}
            </section>

            <section className="card players-panel" aria-labelledby="game-players-title">
              <div className="card-head">
                <h2 id="game-players-title">بازیکنان</h2>
                <p>
                  {`${toPersianDigits(playersSorted.length)} بازیکن`}
                  {gameState.join_code ? (
                    <>
                      {" · کد بازی: "}
                      <span className="code-inline" dir="ltr">
                        {gameState.join_code}
                      </span>
                    </>
                  ) : null}
                </p>
              </div>
              <ul className="person-list">
                {playersSorted.map((member) => {
                  const name = nameOfPlayer(member);
                  const isCurrent =
                    !finished &&
                    gameState.current_player === member.index &&
                    !gameState.forfeited.includes(member.index);
                  const isOut = gameState.forfeited.includes(member.index);
                  const isWinner = gameState.winner === member.index;
                  const isMe = member.player_id === myId;
                  const finishedCount = member.pieces.filter((step) => step === FINISHED_STEP).length;
                  return (
                    <li
                      key={member.player_id || member.index}
                      className={`person-row player-row ${isCurrent ? "player-row-current" : ""} ${
                        isOut ? "slot-out" : ""
                      }`}
                    >
                      <Avatar name={name} seed={member.player_id || String(member.index)} size="sm" />
                      <div className="person-info">
                        <span className="person-name">{name}</span>
                        <div className="slot-badges">
                          <span className={`player-color-badge player-color-${member.index % 4}`}>
                            <span className="player-dot" />
                            {playerColorName(member.index)}
                          </span>
                          {isMe ? <span className="badge badge-success">تو</span> : null}
                          {isCurrent ? <span className="badge badge-success">نوبت</span> : null}
                          {isWinner ? <span className="badge badge-warning">برنده</span> : null}
                          {isOut ? <span className="badge badge-neutral">تسلیم شده</span> : null}
                        </div>
                        <div className="piece-status">
                          {member.pieces.map((step, index) => (
                            <span
                              key={index}
                              className={`piece-status-dot player-color-${member.index % 4} ${
                                step === IN_BASE
                                  ? "is-base"
                                  : step === FINISHED_STEP
                                    ? "is-finished"
                                    : "is-board"
                              }`}
                              aria-hidden="true"
                            />
                          ))}
                          <span className="piece-status-text">
                            {`${toPersianDigits(finishedCount)} از ${toPersianDigits(member.pieces.length)} رسیده`}
                          </span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section className="card game-actions-card">
              <div className="room-actions">
                <button
                  type="button"
                  className="btn btn-secondary game-chat-btn"
                  onClick={() => setChatOpen(true)}
                  aria-label={
                    chatUnread > 0
                      ? `باز کردن چت بازی، ${toPersianDigits(chatUnread)} پیام خوانده‌نشده`
                      : "باز کردن چت بازی"
                  }
                >
                  <IconChat size={16} />
                  <span>چت بازی</span>
                  {chatUnread > 0 ? (
                    <span className="unread-badge">
                      {toPersianDigits(chatUnread > 99 ? 99 : chatUnread)}
                    </span>
                  ) : null}
                </button>
                <NotificationBell variant="labeled" />
                {!finished && !myOut ? (
                  <button
                    type="button"
                    className="btn btn-danger-soft"
                    onClick={() => setLeaveOpen(true)}
                    disabled={actionBusy !== null}
                  >
                    ترک بازی (تسلیم)
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => navigate("/lobbies")}
                    >
                      بازگشت به بازی‌ها
                    </button>
                    {finished ? (
                      <button
                        type="button"
                        className="btn btn-danger-soft"
                        onClick={() => setDeleteOpen(true)}
                        disabled={actionBusy !== null}
                      >
                        حذف بازی
                      </button>
                    ) : null}
                  </>
                )}
              </div>
            </section>
          </aside>
      </div>

      {squareTarget && squareCardDef ? (
        <div className="square-pick-bar" role="region" aria-label="انتخاب خانه برای کارت">
          <div className="square-pick-text">
            <strong>{squareCardDef.name}</strong>
            <span>روی صفحه یک خانه از مسیر مشترک (۰ تا ۵۱) انتخاب کن.</span>
            {selectedSquare !== null ? (
              <span className="square-pick-selected">{`خانه انتخابی: ${toPersianDigits(selectedSquare)}`}</span>
            ) : null}
          </div>
          <div className="square-pick-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={confirmSquareTarget}
              disabled={selectedSquare === null || actionBusy !== null}
            >
              {actionBusy === "card" ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  در حال اجرا…
                </>
              ) : (
                "اجرای کارت"
              )}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={cancelSquareTarget}
              disabled={actionBusy === "card"}
            >
              انصراف
            </button>
          </div>
          {cardError ? (
            <div className="square-pick-error">
              <ApiErrorNote error={cardError} />
            </div>
          ) : null}
        </div>
      ) : null}

      <Modal
        open={cardSheet !== null && sheetCard !== null}
        title={sheetCard ? sheetCard.name : "کارت"}
        onClose={closeCardSheet}
        footer={
          cardSheet && sheetCard ? (
            cardStep === "info" ? (
              <>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={closeCardSheet}
                  disabled={actionBusy === "card"}
                >
                  بستن
                </button>
                {sheetCard.targets === "none" ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void playCard(cardSheet.cardId)}
                    disabled={actionBusy === "card" || !canPlayCards}
                  >
                    {actionBusy === "card" ? (
                      <>
                        <span className="spinner" aria-hidden="true" />
                        در حال اجرا…
                      </>
                    ) : (
                      "اجرای کارت"
                    )}
                  </button>
                ) : sheetCard.targets === "player" ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      setCardStep("target_player");
                      setTargetPlayerId(null);
                      setCardError(null);
                    }}
                    disabled={!canPlayCards}
                  >
                    انتخاب حریف
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      const cardId = cardSheet.cardId;
                      setCardSheet(null);
                      setCardStep("info");
                      setTargetPlayerId(null);
                      setCardError(null);
                      setSelectedSquare(null);
                      setSquareTarget(cardId);
                    }}
                    disabled={!canPlayCards}
                  >
                    انتخاب خانه روی صفحه
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setCardStep("info");
                    setCardError(null);
                  }}
                  disabled={actionBusy === "card"}
                >
                  بازگشت
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    if (targetPlayerId) void playCard(cardSheet.cardId, { targetPlayerId });
                  }}
                  disabled={!targetPlayerId || actionBusy === "card"}
                >
                  {actionBusy === "card" ? (
                    <>
                      <span className="spinner" aria-hidden="true" />
                      در حال اجرا…
                    </>
                  ) : (
                    "اجرای کارت"
                  )}
                </button>
              </>
            )
          ) : undefined
        }
      >
        {sheetCard && cardSheet ? (
          <div className="card-sheet">
            <div className="card-sheet-meta">
              <span className={`badge card-target-badge target-${sheetCard.targets}`}>
                {CARD_TARGET_LABELS[sheetCard.targets]}
              </span>
            </div>
            <p className="card-sheet-desc">{sheetCard.description}</p>
            {cardStep === "target_player" ? (
              <div className="card-target-picker">
                <p className="card-pick-hint">حریف مورد نظر را انتخاب کن:</p>
                {targetOpponents.length === 0 ? (
                  <p className="empty-state">حریفی برای انتخاب وجود ندارد.</p>
                ) : (
                  <div className="target-player-list">
                    {targetOpponents.map((member) => {
                      const name = nameOfPlayer(member);
                      const selected = targetPlayerId === member.player_id;
                      return (
                        <button
                          key={member.player_id || member.index}
                          type="button"
                          className={`target-player-btn ${selected ? "is-selected" : ""}`}
                          onClick={() => setTargetPlayerId(member.player_id ?? null)}
                          aria-pressed={selected}
                          disabled={actionBusy === "card"}
                        >
                          <Avatar
                            name={name}
                            seed={member.player_id || String(member.index)}
                            size="sm"
                          />
                          <span className="target-player-info">
                            <span className="person-name">{name}</span>
                            <span className={`player-color-badge player-color-${member.index % 4}`}>
                              <span className="player-dot" />
                              {playerColorName(member.index)}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : null}
            <ApiErrorNote error={cardError} />
          </div>
        ) : null}
      </Modal>

      <Modal
        open={rerollOpen}
        title="تعویض کارت‌ها"
        onClose={closeReroll}
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={closeReroll}
              disabled={actionBusy === "reroll"}
            >
              انصراف
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void handleReroll()}
              disabled={actionBusy !== null || gems < 10 || rerollCooldown > 0}
            >
              {actionBusy === "reroll" ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  در حال تعویض…
                </>
              ) : (
                `تعویض با ${toPersianDigits(10)} جم`
              )}
            </button>
          </>
        }
      >
        <div className="reroll-box">
          <p>
            با پرداخت <strong>{toPersianDigits(10)} جم</strong>، هر{" "}
            {toPersianDigits(myHand.length)} کارت دستت با کارت‌های تصادفی جدید جایگزین می‌شود.
          </p>
          <p className="reroll-gems">
            جم فعلی تو: <strong>{toPersianDigits(gems)}</strong>
          </p>
          {gems < 10 ? <Banner variant="warning">جم کافی برای تعویض کارت‌ها نداری.</Banner> : null}
          <ApiErrorNote error={rerollError} />
        </div>
      </Modal>

      <Modal
        open={winnerOpen}
        title="بازی تمام شد!"
        onClose={() => setWinnerOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setWinnerOpen(false)}>
              بستن
            </button>
            <button type="button" className="btn btn-primary" onClick={() => navigate("/lobbies")}>
              بازگشت به بازی‌ها
            </button>
          </>
        }
      >
        <div className="winner-box">
          {winnerPlayer ? (
            <span
              className={`winner-dot player-color-${winnerPlayer.index % 4}`}
              aria-hidden="true"
            />
          ) : null}
          <p className="winner-title">{winnerName ? `برنده: ${winnerName}` : "بازی به پایان رسید."}</p>
          <p className="winner-sub">
            {winnerPlayer?.player_id === myId ? "تبریک! تو بردی!" : "بازی تمام شد."}
          </p>
        </div>
      </Modal>

      <Modal
        open={leaveOpen}
        title="خروج از بازی؟"
        onClose={() => {
          if (!actionBusy) setLeaveOpen(false);
        }}
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setLeaveOpen(false)}
              disabled={actionBusy !== null}
            >
              انصراف
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => void handleForfeit()}
              disabled={actionBusy !== null}
            >
              {actionBusy === "forfeit" ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  در حال خروج…
                </>
              ) : (
                "بله، خارج شو (تسلیم)"
              )}
            </button>
          </>
        }
      >
        <p>
          با ترک بازی به‌طور کامل از این بازی خارج می‌شوی، امکان بازگشت به آن را نداری و بازی برای بقیه
          بازیکنان ادامه پیدا می‌کند.
        </p>
      </Modal>

      <Modal
        open={deleteOpen}
        title="حذف بازی؟"
        onClose={() => {
          if (!actionBusy) setDeleteOpen(false);
        }}
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setDeleteOpen(false)}
              disabled={actionBusy !== null}
            >
              انصراف
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => void handleDelete()}
              disabled={actionBusy !== null}
            >
              {actionBusy === "delete" ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  در حال حذف…
                </>
              ) : (
                "حذف بازی"
              )}
            </button>
          </>
        }
      >
        <p>این بازی برای همه حذف می‌شود و دیگر در «بازی‌های من» نمایش داده نخواهد شد.</p>
      </Modal>

      <MessageActionsModal
        target={chatActionTarget}
        onClose={() => setChatActionTarget(null)}
        onDeleteMessage={handleChatDelete}
        onReportMessage={handleChatReport}
      />
    </div>
  );
}
