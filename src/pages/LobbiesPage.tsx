import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ApiErrorNote, useCooldown } from "../components/ApiErrorNote";
import { Avatar } from "../components/Avatar";
import { Banner } from "../components/Banner";
import { Field } from "../components/Field";
import { IconPlay, IconPlus, IconRefresh } from "../components/Icons";
import { Modal } from "../components/Modal";
import { QuickMatchModal } from "../components/QuickMatchModal";
import { Topbar } from "../components/Topbar";
import { useToast } from "../components/Toast";
import { gamesApi } from "../lib/api";
import { isoToJalaliDisplay } from "../lib/jalali";
import { toLatinDigits, toPersianDigits } from "../lib/persian";
import { useSession } from "../lib/session";
import type { ApiError, GameSummary, Lobby } from "../lib/types";

const JOIN_CODE_RE = /^[A-Z0-9]{4,16}$/;

function gameStatusLabel(status: string): string {
  switch (status) {
    case "waiting":
      return "در انتظار بازیکنان";
    case "active":
      return "در حال بازی";
    case "finished":
      return "پایان یافته";
    default:
      return status;
  }
}

function gameStatusBadge(status: string): string {
  if (status === "active") return "badge-success";
  if (status === "waiting") return "badge-warning";
  return "badge-neutral";
}

function hostOf(lobby: Lobby): { name: string; id: string } {
  const host = [...lobby.players].sort((a, b) => a.player_index - b.player_index)[0];
  if (!host) return { name: "میزبان", id: lobby.game_id };
  return {
    name: (host.display_name ?? "").trim() || host.username || "میزبان",
    id: host.player_id,
  };
}

export default function LobbiesPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { player } = useSession();
  const myId = player?.player_id ?? "";
  const [searchParams, setSearchParams] = useSearchParams();

  // Public lobbies
  const [lobbies, setLobbies] = useState<Lobby[]>([]);
  const [lobbiesLoading, setLobbiesLoading] = useState(true);
  const [lobbiesRefreshing, setLobbiesRefreshing] = useState(false);
  const [lobbiesError, setLobbiesError] = useState<ApiError | null>(null);
  const lobbiesInFlight = useRef(false);

  // My games
  const [myGames, setMyGames] = useState<GameSummary[]>([]);
  const [gamesLoading, setGamesLoading] = useState(true);
  const [gamesRefreshing, setGamesRefreshing] = useState(false);
  const [gamesError, setGamesError] = useState<ApiError | null>(null);
  const gamesInFlight = useRef(false);

  // Join by code
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [joinCodeError, setJoinCodeError] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<ApiError | null>(null);
  const [joinBusy, setJoinBusy] = useState(false);
  const joinCooldown = useCooldown(joinError);

  // Join from public lobby list
  const [joinListBusyId, setJoinListBusyId] = useState<string | null>(null);
  const [listActionError, setListActionError] = useState<ApiError | null>(null);

  // Quick match modal
  const [quickOpen, setQuickOpen] = useState(false);

  // Create lobby modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createMax, setCreateMax] = useState(4);
  const [createPublic, setCreatePublic] = useState(true);
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<ApiError | null>(null);
  const createCooldown = useCooldown(createError);

  const loadLobbies = useCallback(async (manual = false) => {
    if (lobbiesInFlight.current) return;
    lobbiesInFlight.current = true;
    if (manual) setLobbiesRefreshing(true);
    const res = await gamesApi.listPublicLobbies();
    lobbiesInFlight.current = false;
    setLobbiesRefreshing(false);
    setLobbiesLoading(false);
    if (res.ok) {
      setLobbies(res.data.games ?? []);
      setLobbiesError(null);
    } else {
      setLobbiesError(res.error);
    }
  }, []);

  const loadMyGames = useCallback(async (manual = false) => {
    if (gamesInFlight.current) return;
    gamesInFlight.current = true;
    if (manual) setGamesRefreshing(true);
    const res = await gamesApi.listMyGames();
    gamesInFlight.current = false;
    setGamesRefreshing(false);
    setGamesLoading(false);
    if (res.ok) {
      setMyGames(res.data.games ?? []);
      setGamesError(null);
    } else {
      setGamesError(res.error);
    }
  }, []);

  useEffect(() => {
    void loadLobbies(false);
    void loadMyGames(false);
    const lobbiesTimer = window.setInterval(() => {
      void loadLobbies(false);
    }, 3000);
    const gamesTimer = window.setInterval(() => {
      void loadMyGames(false);
    }, 5000);
    return () => {
      window.clearInterval(lobbiesTimer);
      window.clearInterval(gamesTimer);
    };
  }, [loadLobbies, loadMyGames]);

  // /lobbies?create=1 (from the main menu «بازی جدید» tile) opens the modal once.
  useEffect(() => {
    if (searchParams.get("create") === "1") {
      setCreateOpen(true);
      setCreateMax(4);
      setCreatePublic(true);
      setCreateError(null);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  if (!player) return null;

  const currentGame = myGames.find((game) => game.status === "waiting" || game.status === "active") ?? null;
  const lockedByCurrentGame = currentGame !== null;

  const openCreate = () => {
    if (lockedByCurrentGame) return;
    setCreateOpen(true);
    setCreateMax(4);
    setCreatePublic(true);
    setCreateError(null);
  };

  const closeCreate = () => {
    if (createBusy) return;
    setCreateOpen(false);
    setCreateError(null);
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (createBusy || createCooldown > 0 || lockedByCurrentGame) return;
    setCreateBusy(true);
    setCreateError(null);
    const res = await gamesApi.createOpenGame(createMax, createPublic);
    setCreateBusy(false);
    if (!res.ok) {
      setCreateError(res.error);
      return;
    }
    setCreateOpen(false);
    toast("اتاق ساخته شد.", "success");
    navigate(`/lobby/${encodeURIComponent(res.data.game_id)}`);
  };

  const handleJoinByCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (joinBusy || joinCooldown > 0 || lockedByCurrentGame) return;
    const code = toLatinDigits(joinCodeInput).trim().toUpperCase();
    if (!JOIN_CODE_RE.test(code)) {
      setJoinCodeError("کد اتاق را درست وارد کن (۴ تا ۱۶ کاراکتر انگلیسی).");
      return;
    }
    setJoinCodeError(null);
    setJoinError(null);
    setJoinBusy(true);
    const res = await gamesApi.joinGame(code);
    setJoinBusy(false);
    if (!res.ok) {
      setJoinError(res.error);
      void loadLobbies(false);
      return;
    }
    if (res.data.auto_started) {
      toast("بازی شروع شد!", "success");
      navigate(`/game/${encodeURIComponent(res.data.game_id)}`);
    } else {
      toast("به اتاق پیوستی.", "success");
      navigate(`/lobby/${encodeURIComponent(res.data.game_id)}`);
    }
  };

  const joinFromList = async (lobby: Lobby) => {
    if (joinListBusyId || lockedByCurrentGame) return;
    setJoinListBusyId(lobby.game_id);
    setListActionError(null);
    const res = await gamesApi.joinGame(lobby.join_code);
    setJoinListBusyId(null);
    if (!res.ok) {
      setListActionError(res.error);
      void loadLobbies(false);
      return;
    }
    if (res.data.auto_started) {
      toast("بازی شروع شد!", "success");
      navigate(`/game/${encodeURIComponent(res.data.game_id)}`);
    } else {
      toast("به اتاق پیوستی.", "success");
      navigate(`/lobby/${encodeURIComponent(res.data.game_id)}`);
    }
  };

  const createDisabled = createBusy || createCooldown > 0;

  return (
    <div className="app-page">
      <Topbar backTo="/menu" backLabel="منو" />

      <main className="app-main">
        <div className="page-head-row">
          <div className="page-head">
            <h1>اتاق‌ها</h1>
            <p>بازی سریع با بازیکنان تصادفی شروع کن، به اتاق‌های عمومی بپیوند یا با کد دوستت وارد شو.</p>
          </div>
          <div className="page-head-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setQuickOpen(true)}
              disabled={lockedByCurrentGame}
            >
              <IconPlay size={18} />
              <span>بازی سریع</span>
            </button>
            <button type="button" className="btn btn-secondary" onClick={openCreate} disabled={lockedByCurrentGame}>
              <IconPlus size={18} />
              <span>ساخت اتاق</span>
            </button>
          </div>
        </div>

        {currentGame ? (
          <Banner
            variant="info"
            action={
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() =>
                  navigate(
                    currentGame.status === "waiting"
                      ? `/lobby/${encodeURIComponent(currentGame.game_id)}`
                      : `/game/${encodeURIComponent(currentGame.game_id)}`,
                  )
                }
              >
                {currentGame.status === "waiting" ? "رفتن به اتاق" : "رفتن به بازی"}
              </button>
            }
          >
            {`شما هم‌اکنون در ${
              currentGame.status === "waiting" ? "یک اتاق در انتظار" : "یک بازی فعال"
            } هستید. برای ساخت یا پیوستن به بازی جدید، ابتدا از آن خارج شوید.`}
          </Banner>
        ) : null}

        <section className="card" aria-labelledby="join-code-title">
          <div className="card-head">
            <h2 id="join-code-title">عضویت با کد اتاق</h2>
            <p>کد اتاق را از میزبان بگیر و اینجا وارد کن.</p>
          </div>
          <form className="inline-form" onSubmit={(event) => void handleJoinByCode(event)} noValidate>
            <Field
              label="کد اتاق"
              value={joinCodeInput}
              onChange={(event) => {
                setJoinCodeInput(event.target.value);
                setJoinCodeError(null);
              }}
              placeholder="ABCD2345"
              ltr
              autoComplete="off"
              error={joinCodeError}
              hint="کد ۸ کاراکتری انگلیسی؛ حروف بزرگ و کوچک فرقی ندارد."
            />
            <button
              type="submit"
              className="btn btn-primary inline-form-btn"
              disabled={joinBusy || joinCooldown > 0 || lockedByCurrentGame}
            >
              {joinBusy ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  در حال عضویت…
                </>
              ) : (
                "عضویت در اتاق"
              )}
            </button>
          </form>
          <ApiErrorNote error={joinError} />
        </section>

        <div className="lobbies-grid">
          <section className="card" aria-labelledby="public-lobbies-title">
            <div className="card-head card-head-row">
              <div>
                <h2 id="public-lobbies-title">اتاق‌های عمومی</h2>
                <p>به‌روزرسانی خودکار هر ۳ ثانیه.</p>
              </div>
              <div className="row gap-8">
                <span className="count-pill">{toPersianDigits(lobbies.length)}</span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => void loadLobbies(true)}
                  disabled={lobbiesRefreshing}
                >
                  <IconRefresh size={16} className={lobbiesRefreshing ? "spin" : undefined} />
                  <span>به‌روزرسانی</span>
                </button>
              </div>
            </div>

            <ApiErrorNote error={lobbiesError} />

            {lobbiesLoading ? (
              <div className="list-loading">
                <span className="spinner" aria-hidden="true" />
                در حال بارگذاری اتاق‌ها…
              </div>
            ) : lobbies.length === 0 ? (
              <p className="empty-state">
                در حال حاضر اتاق عمومی در انتظار بازیکنی وجود ندارد. یک اتاق جدید بساز!
              </p>
            ) : (
              <ul className="person-list">
                {lobbies.map((lobby) => {
                  const host = hostOf(lobby);
                  const isMember = lobby.players.some((p) => p.player_id === myId);
                  const isBusy = joinListBusyId === lobby.game_id;
                  return (
                    <li key={lobby.game_id} className="person-row">
                      <Avatar name={host.name} seed={host.id} size="sm" />
                      <div className="person-info">
                        <span className="person-name">{host.name}</span>
                        <span className="person-meta">
                          {`میزبان · ${toPersianDigits(lobby.player_count)} از ${toPersianDigits(lobby.max_players)} بازیکن`}
                        </span>
                        <span className="person-meta">
                          کد اتاق:{" "}
                          <span className="code-inline" dir="ltr">
                            {lobby.join_code}
                          </span>
                        </span>
                      </div>
                      <div className="person-actions">
                        {isMember ? (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => navigate(`/lobby/${encodeURIComponent(lobby.game_id)}`)}
                          >
                            ورود به اتاق
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => void joinFromList(lobby)}
                            disabled={joinListBusyId !== null || lockedByCurrentGame}
                          >
                            {isBusy ? "در حال عضویت…" : "عضویت"}
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            <ApiErrorNote error={listActionError} />
          </section>

          <section className="card" aria-labelledby="my-games-title">
            <div className="card-head card-head-row">
              <div>
                <h2 id="my-games-title">بازی‌های من</h2>
                <p>اتاق‌ها و بازی‌هایی که در آن‌ها هستی.</p>
              </div>
              <div className="row gap-8">
                <span className="count-pill">{toPersianDigits(myGames.length)}</span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => void loadMyGames(true)}
                  disabled={gamesRefreshing}
                >
                  <IconRefresh size={16} className={gamesRefreshing ? "spin" : undefined} />
                  <span>به‌روزرسانی</span>
                </button>
              </div>
            </div>

            <ApiErrorNote error={gamesError} />

            {gamesLoading ? (
              <div className="list-loading">
                <span className="spinner" aria-hidden="true" />
                در حال بارگذاری بازی‌ها…
              </div>
            ) : myGames.length === 0 ? (
              <p className="empty-state">
                هنوز بازی‌ای نداری. یک اتاق بساز یا به یک اتاق عمومی بپیوند.
              </p>
            ) : (
              <ul className="person-list">
                {myGames.map((game) => {
                  const label = gameStatusLabel(game.status);
                  const resumeLabel =
                    game.status === "waiting"
                      ? "ورود به اتاق"
                      : game.status === "active"
                        ? "ادامه بازی"
                        : "مشاهده نتیجه";
                  const goTo = () =>
                    navigate(
                      game.status === "waiting"
                        ? `/lobby/${encodeURIComponent(game.game_id)}`
                        : `/game/${encodeURIComponent(game.game_id)}`,
                    );
                  return (
                    <li key={game.game_id} className="person-row">
                      <div className="person-info">
                        <span className={`badge ${gameStatusBadge(game.status)} game-status-badge`}>{label}</span>
                        <span className="person-meta">
                          {`${toPersianDigits(game.player_count)} از ${toPersianDigits(game.max_players)} بازیکن`}
                          {game.created_at ? ` · ${isoToJalaliDisplay(game.created_at)}` : ""}
                        </span>
                        {game.status === "waiting" && game.join_code ? (
                          <span className="person-meta">
                            کد اتاق:{" "}
                            <span className="code-inline" dir="ltr">
                              {game.join_code}
                            </span>
                          </span>
                        ) : null}
                      </div>
                      <div className="person-actions">
                        <button
                          type="button"
                          className={`btn btn-sm ${game.status === "waiting" ? "btn-primary" : "btn-secondary"}`}
                          onClick={goTo}
                        >
                          {resumeLabel}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </main>

      <Modal
        open={createOpen}
        title="ساخت اتاق جدید"
        onClose={closeCreate}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={closeCreate} disabled={createBusy}>
              انصراف
            </button>
            <button
              type="submit"
              form="create-lobby-form"
              className="btn btn-primary"
              disabled={createDisabled || lockedByCurrentGame}
            >
              {createBusy ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  در حال ساخت…
                </>
              ) : (
                "ساخت اتاق"
              )}
            </button>
          </>
        }
      >
        <form id="create-lobby-form" className="form" onSubmit={(event) => void handleCreate(event)} noValidate>
          <div className="modal-field">
            <span className="modal-label">حداکثر بازیکنان</span>
            <div className="modal-choice-group" role="group" aria-label="حداکثر بازیکنان">
              {[2, 3, 4].map((count) => (
                <button
                  key={count}
                  type="button"
                  className={`choice-btn ${createMax === count ? "is-active" : ""}`}
                  aria-pressed={createMax === count}
                  onClick={() => setCreateMax(count)}
                >
                  {toPersianDigits(count)} بازیکن
                </button>
              ))}
            </div>
            <p className="modal-hint">با رسیدن تعداد بازیکنان به این عدد، بازی به‌صورت خودکار شروع می‌شود.</p>
          </div>
          <div className="modal-field">
            <span className="modal-label">نوع اتاق</span>
            <div className="modal-choice-group" role="group" aria-label="نوع اتاق">
              <button
                type="button"
                className={`choice-btn ${createPublic ? "is-active" : ""}`}
                aria-pressed={createPublic}
                onClick={() => setCreatePublic(true)}
              >
                عمومی
              </button>
              <button
                type="button"
                className={`choice-btn ${!createPublic ? "is-active" : ""}`}
                aria-pressed={!createPublic}
                onClick={() => setCreatePublic(false)}
              >
                خصوصی
              </button>
            </div>
            <p className="modal-hint">
              {createPublic
                ? "اتاق عمومی در فهرست اتاق‌ها نمایش داده می‌شود."
                : "فقط کسانی که کد اتاق را دارند می‌توانند بپیوندند."}
            </p>
          </div>
          <ApiErrorNote error={createError} />
        </form>
      </Modal>

      <QuickMatchModal open={quickOpen} onClose={() => setQuickOpen(false)} />
    </div>
  );
}
