import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ApiErrorNote } from "../components/ApiErrorNote";
import { Avatar } from "../components/Avatar";
import { IconCopy, IconPlay } from "../components/Icons";
import { Modal } from "../components/Modal";
import { Topbar } from "../components/Topbar";
import { useToast } from "../components/Toast";
import { gamesApi } from "../lib/api";
import { isLobbyResponse, playerColorName } from "../lib/game";
import { toPersianDigits } from "../lib/persian";
import { useSession } from "../lib/session";
import { connectGameSocket } from "../lib/gameSocket";
import type { ApiError, Lobby } from "../lib/types";

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the legacy path */
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

export default function LobbyRoomPage() {
  const { gameId = "" } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { player } = useSession();
  const myId = player?.player_id ?? "";

  const [lobby, setLobby] = useState<Lobby | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [actionError, setActionError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState<"start" | "leave" | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const hasLobbyRef = useRef(false);
  const pollInFlight = useRef(false);

  useEffect(() => {
    if (!gameId) return;
    let cancelled = false;
    hasLobbyRef.current = false;
    pollInFlight.current = false;
    setLoading(true);
    setError(null);
    setLobby(null);

    const goToGame = () => {
      navigate(`/game/${encodeURIComponent(gameId)}`, { replace: true });
    };

    const applyLobby = (next: Lobby) => {
      if (cancelled) return;
      hasLobbyRef.current = true;
      setLobby(next);
      setLoading(false);
      setError(null);
    };

    const load = async (initial: boolean) => {
      if (pollInFlight.current) return;
      pollInFlight.current = true;
      const res = await gamesApi.getGame(gameId);
      pollInFlight.current = false;
      if (cancelled) return;
      if (res.ok) {
        if (isLobbyResponse(res.data)) {
          applyLobby(res.data);
        } else {
          goToGame();
        }
        return;
      }
      if (initial || !hasLobbyRef.current) {
        setError(res.error);
        setLoading(false);
      } else if (res.error.status === 404 || res.error.status === 403) {
        navigate("/lobbies", { replace: true });
      }
    };

    void load(true);
    const pollTimer = window.setInterval(() => {
      void load(false);
    }, 2000);

    const disconnect = connectGameSocket({
      gameId,
      onMessage: (message) => {
        if (cancelled) return;
        if (message.type === "lobby") {
          const copy: Record<string, unknown> = { ...message };
          delete copy.type;
          applyLobby(copy as unknown as Lobby);
        } else if (message.type === "game_state") {
          goToGame();
        }
      },
    });

    return () => {
      cancelled = true;
      window.clearInterval(pollTimer);
      disconnect();
    };
  }, [gameId, navigate, reloadKey]);

  if (!player) return null;

  const handleCopy = async () => {
    if (!lobby) return;
    const ok = await copyText(lobby.join_code);
    if (ok) toast("کد اتاق کپی شد.", "success");
    else toast("کپی ناموفق بود؛ کد را دستی کپی کن.", "error");
  };

  const handleStart = async () => {
    if (!lobby || busy) return;
    setBusy("start");
    setActionError(null);
    const res = await gamesApi.startGame(lobby.game_id);
    setBusy(null);
    if (!res.ok) {
      setActionError(res.error);
      return;
    }
    toast("بازی شروع شد!", "success");
    navigate(`/game/${encodeURIComponent(lobby.game_id)}`, { replace: true });
  };

  const handleLeave = async () => {
    if (!lobby || busy) return;
    setBusy("leave");
    setActionError(null);
    const res = await gamesApi.leaveLobby(lobby.game_id);
    setBusy(null);
    if (!res.ok) {
      setLeaveOpen(false);
      setActionError(res.error);
      return;
    }
    setLeaveOpen(false);
    toast(res.data.status === "deleted" ? "اتاق بسته شد." : "به‌طور کامل از اتاق خارج شدی.", "info");
    navigate("/lobbies", { replace: true });
  };

  if (loading && !lobby) {
    return (
      <div className="app-page">
        <Topbar />
        <main className="app-main">
          <div className="list-loading">
            <span className="spinner" aria-hidden="true" />
            در حال بارگذاری اتاق…
          </div>
        </main>
      </div>
    );
  }

  if (!lobby) {
    return (
      <div className="app-page">
        <Topbar />
        <main className="app-main">
          <div className="room-wrap">
            <section className="card">
              <ApiErrorNote error={error} />
              <div className="form-actions">
                <button type="button" className="btn btn-primary" onClick={() => setReloadKey((k) => k + 1)}>
                  تلاش دوباره
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => navigate("/lobbies")}>
                  بازگشت به اتاق‌ها
                </button>
              </div>
            </section>
          </div>
        </main>
      </div>
    );
  }

  const sortedPlayers = [...lobby.players].sort((a, b) => a.player_index - b.player_index);
  const host = sortedPlayers[0] ?? null;
  const isHost = host?.player_id === myId;
  const playerCount = sortedPlayers.length;
  const emptySlots = Math.max(0, lobby.max_players - playerCount);
  const canStart = isHost && playerCount >= 2 && busy === null;

  return (
    <div className="app-page">
      <Topbar />

      <main className="app-main">
        <div className="room-wrap">
          <div className="page-head">
            <h1>اتاق انتظار</h1>
            <p>بازیکنان در حال پیوستن هستند؛ وقتی همه آماده بودند بازی شروع می‌شود.</p>
          </div>

          <section className="card" aria-labelledby="room-info-title">
            <div className="card-head card-head-row">
              <div>
                <h2 id="room-info-title">{lobby.is_public ? "اتاق عمومی" : "اتاق خصوصی"}</h2>
                <p>{`${toPersianDigits(playerCount)} از ${toPersianDigits(lobby.max_players)} بازیکن در اتاق`}</p>
              </div>
              <span className={`badge ${lobby.is_public ? "badge-success" : "badge-neutral"}`}>
                {lobby.is_public ? "عمومی" : "خصوصی"}
              </span>
            </div>

            <div className="join-code-box">
              <span className="join-code-label">کد اتاق</span>
              <span className="join-code-value">{lobby.join_code}</span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleCopy()}>
                <IconCopy size={16} />
                <span>کپی کد اتاق</span>
              </button>
              <span className="join-code-hint">
                این کد را با دوستانت به اشتراک بگذار تا بتوانند به اتاق بپیوندند.
              </span>
            </div>

            <div className="slots-grid">
              {sortedPlayers.map((member) => {
                const name = (member.display_name ?? "").trim() || member.username || "بازیکن";
                const isMe = member.player_id === myId;
                const isHostPlayer = member.player_id === host?.player_id;
                return (
                  <div key={member.player_id} className="slot">
                    <Avatar name={name} seed={member.player_id} size="sm" />
                    <div className="slot-info">
                      <span className="person-name">{name}</span>
                      {member.username ? (
                        <span className="person-username" dir="ltr">
                          @{member.username}
                        </span>
                      ) : null}
                      <div className="slot-badges">
                        <span className={`player-color-badge player-color-${member.player_index % 4}`}>
                          <span className="player-dot" />
                          {playerColorName(member.player_index)}
                        </span>
                        {isHostPlayer ? <span className="badge badge-warning">میزبان</span> : null}
                        {isMe ? <span className="badge badge-success">تو</span> : null}
                      </div>
                    </div>
                  </div>
                );
              })}
              {Array.from({ length: emptySlots }).map((_, index) => (
                <div key={`empty-slot-${index}`} className="slot slot-empty">
                  در انتظار بازیکن…
                </div>
              ))}
            </div>

            <ApiErrorNote error={actionError} />

            <div className="room-actions">
              {isHost ? (
                <>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void handleStart()}
                    disabled={!canStart}
                  >
                    {busy === "start" ? (
                      <>
                        <span className="spinner" aria-hidden="true" />
                        در حال شروع…
                      </>
                    ) : (
                      <>
                        <IconPlay size={18} />
                        <span>شروع بازی</span>
                      </>
                    )}
                  </button>
                  <span className="room-status-note">
                    {playerCount < 2
                      ? "برای شروع بازی حداقل ۲ بازیکن لازم است."
                      : "وقتی آماده بودی بازی را شروع کن؛ با پر شدن اتاق هم خودکار شروع می‌شود."}
                  </span>
                </>
              ) : (
                <span className="room-status-note">در انتظار شروع بازی توسط میزبان…</span>
              )}
              <button
                type="button"
                className="btn btn-danger-soft room-leave-btn"
                onClick={() => setLeaveOpen(true)}
                disabled={busy !== null}
              >
                ترک اتاق
              </button>
            </div>
          </section>
        </div>
      </main>

      <Modal
        open={leaveOpen}
        title="ترک اتاق؟"
        onClose={() => {
          if (!busy) setLeaveOpen(false);
        }}
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setLeaveOpen(false)}
              disabled={busy !== null}
            >
              انصراف
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => void handleLeave()}
              disabled={busy !== null}
            >
              {busy === "leave" ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  در حال خروج…
                </>
              ) : (
                "ترک اتاق"
              )}
            </button>
          </>
        }
      >
        <p>
          با ترک اتاق به‌طور کامل از این بازی خارج می‌شوی. اگر دوباره بخواهی در این اتاق بازی کنی باید با
          کد اتاق دوباره عضو شوی.
        </p>
      </Modal>
    </div>
  );
}
