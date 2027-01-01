import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ApiErrorNote, useCooldown } from "../components/ApiErrorNote";
import { Avatar } from "../components/Avatar";
import { Banner } from "../components/Banner";
import { Field } from "../components/Field";
import { Modal } from "../components/Modal";
import { Topbar } from "../components/Topbar";
import { useToast } from "../components/Toast";
import { PublicProfileView } from "../components/friends/PublicProfileView";
import { socialApi } from "../lib/api";
import { isoToJalaliDisplay } from "../lib/jalali";
import { toPersianDigits } from "../lib/persian";
import { useSession } from "../lib/session";
import type {
  ApiError,
  ApiResult,
  FriendItem,
  FriendRequestItem,
  ModerationItem,
  PublicPlayer,
} from "../lib/types";
import { isValidUsername } from "../lib/validators";

function displayNameOf(displayName?: string | null, username?: string | null): string {
  const dn = (displayName ?? "").trim();
  if (dn) return dn;
  const un = (username ?? "").trim();
  return un || "بازیکن";
}

export default function FriendsPage() {
  const { player } = useSession();
  const toast = useToast();
  const myId = player?.player_id ?? "";

  const [loading, setLoading] = useState(true);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  const [listError, setListError] = useState<ApiError | null>(null);
  const [actionBusy, setActionBusy] = useState<string | null>(null);

  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [requests, setRequests] = useState<FriendRequestItem[]>([]);
  const [blocks, setBlocks] = useState<ModerationItem[]>([]);
  const [mutes, setMutes] = useState<ModerationItem[]>([]);

  // Search / add friend card
  const [usernameQuery, setUsernameQuery] = useState("");
  const [queryError, setQueryError] = useState<string | null>(null);
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchError, setSearchError] = useState<ApiError | null>(null);
  const [searchResult, setSearchResult] = useState<PublicPlayer | null>(null);
  const [sentRequests, setSentRequests] = useState<Set<string>>(new Set());
  const searchCooldown = useCooldown(searchError);

  // Public profile modal
  const [modalOpen, setModalOpen] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalProfile, setModalProfile] = useState<PublicPlayer | null>(null);
  const [modalError, setModalError] = useState<ApiError | null>(null);

  // Remove friend confirmation
  const [removeTarget, setRemoveTarget] = useState<FriendItem | null>(null);

  const refreshAll = useCallback(
    async (silent = false) => {
      if (!myId) return;
      if (!silent) {
        setLoading(true);
        setLoadError(null);
      }
      const [friendsRes, requestsRes, blocksRes, mutesRes] = await Promise.all([
        socialApi.friends(myId),
        socialApi.friendRequests(myId),
        socialApi.blocks(myId),
        socialApi.mutes(myId),
      ]);
      const failure = !friendsRes.ok
        ? friendsRes.error
        : !requestsRes.ok
          ? requestsRes.error
          : !blocksRes.ok
            ? blocksRes.error
            : !mutesRes.ok
              ? mutesRes.error
              : null;
      if (failure) {
        if (silent) {
          setListError(failure);
        } else {
          setLoadError(failure);
          setLoading(false);
        }
        return;
      }
      if (friendsRes.ok) setFriends(friendsRes.data.friends ?? []);
      if (requestsRes.ok) setRequests(requestsRes.data.requests ?? []);
      if (blocksRes.ok) setBlocks(blocksRes.data.items ?? []);
      if (mutesRes.ok) setMutes(mutesRes.data.items ?? []);
      setLoading(false);
      setLoadedOnce(true);
      setLoadError(null);
    },
    [myId],
  );

  useEffect(() => {
    void refreshAll(false);
  }, [refreshAll]);

  const friendIds = useMemo(() => new Set(friends.map((friend) => friend.friend_id)), [friends]);
  const blockedIds = useMemo(() => new Set(blocks.map((item) => item.player_id)), [blocks]);
  const mutedIds = useMemo(() => new Set(mutes.map((item) => item.player_id)), [mutes]);

  if (!player) return null;

  const runListAction = async (
    key: string,
    action: () => Promise<ApiResult<unknown>>,
    successMessage: string,
  ) => {
    if (actionBusy) return;
    setActionBusy(key);
    setListError(null);
    const res = await action();
    if (!res.ok) {
      setActionBusy(null);
      setListError(res.error);
      return;
    }
    await refreshAll(true);
    setActionBusy(null);
    toast(successMessage, "success");
  };

  const addFriend = async (targetId: string, onError: (error: ApiError) => void) => {
    if (actionBusy) return;
    setActionBusy(`friend:${targetId}`);
    const res = await socialApi.sendFriendRequest(myId, targetId);
    setActionBusy(null);
    if (!res.ok) {
      onError(res.error);
      return;
    }
    setSentRequests((previous) => {
      const next = new Set(previous);
      next.add(targetId);
      return next;
    });
    toast("درخواست دوستی ارسال شد.", "success");
  };

  const blockUser = async (targetId: string, onError: (error: ApiError) => void) => {
    if (actionBusy) return;
    setActionBusy(`block:${targetId}`);
    const res = await socialApi.block(myId, targetId);
    if (!res.ok) {
      setActionBusy(null);
      onError(res.error);
      return;
    }
    await refreshAll(true);
    setActionBusy(null);
    toast(
      res.data.status === "already_blocked" ? "این بازیکن از قبل مسدود شده بود." : "بازیکن مسدود شد.",
      "success",
    );
  };

  const unblockUser = async (targetId: string, onError: (error: ApiError) => void) => {
    if (actionBusy) return;
    setActionBusy(`unblock:${targetId}`);
    const res = await socialApi.unblock(myId, targetId);
    if (!res.ok) {
      setActionBusy(null);
      onError(res.error);
      return;
    }
    await refreshAll(true);
    setActionBusy(null);
    toast("بلاک این بازیکن برداشته شد.", "success");
  };

  const muteUser = async (targetId: string, onError: (error: ApiError) => void) => {
    if (actionBusy) return;
    setActionBusy(`mute:${targetId}`);
    const res = await socialApi.mute(myId, targetId);
    if (!res.ok) {
      setActionBusy(null);
      onError(res.error);
      return;
    }
    await refreshAll(true);
    setActionBusy(null);
    toast(
      res.data.status === "already_muted" ? "این بازیکن از قبل بی‌صدا شده بود." : "بازیکن بی‌صدا شد.",
      "success",
    );
  };

  const unmuteUser = async (targetId: string, onError: (error: ApiError) => void) => {
    if (actionBusy) return;
    setActionBusy(`unmute:${targetId}`);
    const res = await socialApi.unmute(myId, targetId);
    if (!res.ok) {
      setActionBusy(null);
      onError(res.error);
      return;
    }
    await refreshAll(true);
    setActionBusy(null);
    toast("بی‌صدایی این بازیکن برداشته شد.", "success");
  };

  const handleSearch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (searchBusy || searchCooldown > 0) return;
    const clean = usernameQuery.trim().toLowerCase();
    if (!isValidUsername(clean)) {
      setQueryError("نام کاربری معتبر وارد کن: ۳ تا ۳۰ کاراکتر، با حرف شروع شود و فقط حروف انگلیسی، اعداد و _ باشد.");
      return;
    }
    setQueryError(null);
    setSearchError(null);
    setSearchResult(null);
    setSearchBusy(true);
    const res = await socialApi.lookupByUsername(clean);
    setSearchBusy(false);
    if (res.ok) setSearchResult(res.data);
    else setSearchError(res.error);
  };

  const openProfile = async (playerId: string) => {
    setModalOpen(true);
    setModalProfile(null);
    setModalError(null);
    setModalLoading(true);
    const res = await socialApi.lookupById(playerId);
    setModalLoading(false);
    if (res.ok) setModalProfile(res.data);
    else setModalError(res.error);
  };

  const closeModal = () => {
    setModalOpen(false);
    setModalProfile(null);
    setModalError(null);
    setModalLoading(false);
  };

  const confirmRemove = async () => {
    if (!removeTarget || actionBusy) return;
    const target = removeTarget;
    setActionBusy(`remove:${target.friend_id}`);
    setListError(null);
    const res = await socialApi.removeFriend(myId, target.friend_id);
    if (!res.ok) {
      setActionBusy(null);
      setRemoveTarget(null);
      setListError(res.error);
      return;
    }
    setRemoveTarget(null);
    await refreshAll(true);
    setActionBusy(null);
    toast("از لیست دوستان حذف شد.", "success");
  };

  return (
    <div className="app-page">
      <Topbar backTo="/menu" backLabel="منو" />

      <main className="app-main">
        <div className="page-head">
          <h1>دوستان</h1>
          <p>دوستانت را مدیریت کن، درخواست دوستی بفرست و لیست‌های مسدود و بی‌صدا را ببین.</p>
        </div>

        {loadError ? (
          <Banner
            variant="error"
            action={
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void refreshAll(false)}
              >
                تلاش دوباره
              </button>
            }
          >
            {loadError.message}
          </Banner>
        ) : null}

        <section className="card add-friend-card" aria-labelledby="add-friend-title">
          <div className="card-head">
            <h2 id="add-friend-title">افزودن دوست</h2>
            <p>نام کاربری بازیکن را وارد کن تا پروفایلش را ببینی و درخواست دوستی بفرستی.</p>
          </div>
          <form className="add-friend-form" onSubmit={(event) => void handleSearch(event)} noValidate>
            <Field
              label="نام کاربری بازیکن"
              value={usernameQuery}
              onChange={(event) => {
                setUsernameQuery(event.target.value);
                setQueryError(null);
              }}
              placeholder="ali_1990"
              ltr
              autoComplete="off"
              error={queryError}
            />
            <button
              type="submit"
              className="btn btn-primary add-friend-btn"
              disabled={searchBusy || searchCooldown > 0}
            >
              {searchBusy ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  در حال جست‌وجو…
                </>
              ) : (
                "جست‌وجو"
              )}
            </button>
          </form>
          <ApiErrorNote error={searchError} />
          {searchResult ? (
            <div className="search-result">
              <PublicProfileView
                profile={searchResult}
                isSelf={searchResult.player_id === myId}
                isFriend={friendIds.has(searchResult.player_id)}
                isBlocked={blockedIds.has(searchResult.player_id)}
                isMuted={mutedIds.has(searchResult.player_id)}
                requestSent={sentRequests.has(searchResult.player_id)}
                busy={actionBusy !== null}
                onAddFriend={() => {
                  setSearchError(null);
                  void addFriend(searchResult.player_id, setSearchError);
                }}
                onBlock={() => {
                  setSearchError(null);
                  void blockUser(searchResult.player_id, setSearchError);
                }}
                onUnblock={() => {
                  setSearchError(null);
                  void unblockUser(searchResult.player_id, setSearchError);
                }}
                onMute={() => {
                  setSearchError(null);
                  void muteUser(searchResult.player_id, setSearchError);
                }}
                onUnmute={() => {
                  setSearchError(null);
                  void unmuteUser(searchResult.player_id, setSearchError);
                }}
              />
            </div>
          ) : null}
        </section>

        <ApiErrorNote error={listError} />

        {loading && !loadedOnce ? (
          <div className="list-loading">
            <span className="spinner" aria-hidden="true" />
            در حال بارگذاری دوستان…
          </div>
        ) : loadedOnce ? (
          <div className="friends-grid">
            <div className="friends-col">
              <section className="card" aria-labelledby="requests-title">
                <div className="card-head card-head-row">
                  <div>
                    <h2 id="requests-title">درخواست‌های دوستی</h2>
                    <p>درخواست‌هایی که برای تو فرستاده شده است.</p>
                  </div>
                  <span className="count-pill">{toPersianDigits(requests.length)}</span>
                </div>
                {requests.length === 0 ? (
                  <p className="empty-state">درخواست دوستی جدیدی نداری.</p>
                ) : (
                  <ul className="person-list">
                    {requests.map((request) => {
                      const name = displayNameOf(request.from_display_name, request.from_username);
                      return (
                        <li key={request.from_id} className="person-row">
                          <Avatar name={name} seed={request.from_id} size="sm" />
                          <div className="person-info">
                            <span className="person-name">{name}</span>
                            {request.from_username ? (
                              <span className="person-username" dir="ltr">
                                @{request.from_username}
                              </span>
                            ) : null}
                            {request.created_at ? (
                              <span className="person-meta">{isoToJalaliDisplay(request.created_at)}</span>
                            ) : null}
                          </div>
                          <div className="person-actions">
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => void openProfile(request.from_id)}
                            >
                              پروفایل
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() =>
                                void runListAction(
                                  `reject:${request.from_id}`,
                                  () => socialApi.rejectFriend(myId, request.from_id),
                                  "درخواست دوستی رد شد.",
                                )
                              }
                              disabled={actionBusy !== null}
                            >
                              رد
                            </button>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() =>
                                void runListAction(
                                  `accept:${request.from_id}`,
                                  () => socialApi.acceptFriend(myId, request.from_id),
                                  "درخواست دوستی پذیرفته شد.",
                                )
                              }
                              disabled={actionBusy !== null}
                            >
                              تأیید
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section className="card" aria-labelledby="friends-title">
                <div className="card-head card-head-row">
                  <div>
                    <h2 id="friends-title">دوستان من</h2>
                    <p>کسانی که با آن‌ها دوست شدی.</p>
                  </div>
                  <span className="count-pill">{toPersianDigits(friends.length)}</span>
                </div>
                {friends.length === 0 ? (
                  <p className="empty-state">
                    هنوز دوستی نداری. با جست‌وجوی نام کاربری، دوست جدید اضافه کن.
                  </p>
                ) : (
                  <ul className="person-list">
                    {friends.map((friend) => {
                      const name = displayNameOf(friend.display_name, friend.username);
                      return (
                        <li key={friend.friend_id} className="person-row">
                          <Avatar name={name} seed={friend.friend_id} size="sm" />
                          <div className="person-info">
                            <span className="person-name">{name}</span>
                            {friend.username ? (
                              <span className="person-username" dir="ltr">
                                @{friend.username}
                              </span>
                            ) : null}
                            {friend.accepted_at ? (
                              <span className="person-meta">
                                {`از ${isoToJalaliDisplay(friend.accepted_at)}`}
                              </span>
                            ) : null}
                          </div>
                          <div className="person-actions">
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => void openProfile(friend.friend_id)}
                            >
                              پروفایل
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger-soft btn-sm"
                              onClick={() => setRemoveTarget(friend)}
                              disabled={actionBusy !== null}
                            >
                              حذف دوست
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>

            <div className="friends-col">
              <section className="card" aria-labelledby="blocks-title">
                <div className="card-head card-head-row">
                  <div>
                    <h2 id="blocks-title">مسدودها</h2>
                    <p>پیام‌ها و درخواست دوستی این بازیکنان برایت نمایش داده نمی‌شود.</p>
                  </div>
                  <span className="count-pill">{toPersianDigits(blocks.length)}</span>
                </div>
                {blocks.length === 0 ? (
                  <p className="empty-state">کسی را مسدود نکرده‌ای.</p>
                ) : (
                  <ul className="person-list">
                    {blocks.map((item) => {
                      const name = displayNameOf(item.display_name, item.username);
                      return (
                        <li key={item.player_id} className="person-row">
                          <Avatar name={name} seed={item.player_id} size="sm" />
                          <div className="person-info">
                            <span className="person-name">{name}</span>
                            {item.username ? (
                              <span className="person-username" dir="ltr">
                                @{item.username}
                              </span>
                            ) : null}
                            {item.created_at ? (
                              <span className="person-meta">{isoToJalaliDisplay(item.created_at)}</span>
                            ) : null}
                          </div>
                          <div className="person-actions">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() =>
                                void runListAction(
                                  `unblock:${item.player_id}`,
                                  () => socialApi.unblock(myId, item.player_id),
                                  "بلاک این بازیکن برداشته شد.",
                                )
                              }
                              disabled={actionBusy !== null}
                            >
                              لغو بلاک
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section className="card" aria-labelledby="mutes-title">
                <div className="card-head card-head-row">
                  <div>
                    <h2 id="mutes-title">بی‌صداها</h2>
                    <p>پیام‌های این بازیکنان برایت نمایش داده نمی‌شود.</p>
                  </div>
                  <span className="count-pill">{toPersianDigits(mutes.length)}</span>
                </div>
                {mutes.length === 0 ? (
                  <p className="empty-state">کسی را بی‌صدا نکرده‌ای.</p>
                ) : (
                  <ul className="person-list">
                    {mutes.map((item) => {
                      const name = displayNameOf(item.display_name, item.username);
                      return (
                        <li key={item.player_id} className="person-row">
                          <Avatar name={name} seed={item.player_id} size="sm" />
                          <div className="person-info">
                            <span className="person-name">{name}</span>
                            {item.username ? (
                              <span className="person-username" dir="ltr">
                                @{item.username}
                              </span>
                            ) : null}
                            {item.created_at ? (
                              <span className="person-meta">{isoToJalaliDisplay(item.created_at)}</span>
                            ) : null}
                          </div>
                          <div className="person-actions">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() =>
                                void runListAction(
                                  `unmute:${item.player_id}`,
                                  () => socialApi.unmute(myId, item.player_id),
                                  "بی‌صدایی این بازیکن برداشته شد.",
                                )
                              }
                              disabled={actionBusy !== null}
                            >
                              لغو بی‌صدا کردن
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>
          </div>
        ) : null}
      </main>

      <Modal
        open={modalOpen}
        title="پروفایل عمومی"
        onClose={closeModal}
        footer={
          <button type="button" className="btn btn-secondary" onClick={closeModal}>
            بستن
          </button>
        }
      >
        {modalLoading ? (
          <div className="list-loading">
            <span className="spinner" aria-hidden="true" />
            در حال بارگذاری پروفایل…
          </div>
        ) : null}
        <ApiErrorNote error={modalError} />
        {modalProfile ? (
          <PublicProfileView
            profile={modalProfile}
            isSelf={modalProfile.player_id === myId}
            isFriend={friendIds.has(modalProfile.player_id)}
            isBlocked={blockedIds.has(modalProfile.player_id)}
            isMuted={mutedIds.has(modalProfile.player_id)}
            requestSent={sentRequests.has(modalProfile.player_id)}
            busy={actionBusy !== null}
            onAddFriend={() => {
              setModalError(null);
              void addFriend(modalProfile.player_id, setModalError);
            }}
            onBlock={() => {
              setModalError(null);
              void blockUser(modalProfile.player_id, setModalError);
            }}
            onUnblock={() => {
              setModalError(null);
              void unblockUser(modalProfile.player_id, setModalError);
            }}
            onMute={() => {
              setModalError(null);
              void muteUser(modalProfile.player_id, setModalError);
            }}
            onUnmute={() => {
              setModalError(null);
              void unmuteUser(modalProfile.player_id, setModalError);
            }}
          />
        ) : null}
      </Modal>

      <Modal
        open={removeTarget !== null}
        title="حذف دوست"
        onClose={() => {
          if (!actionBusy) setRemoveTarget(null);
        }}
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setRemoveTarget(null)}
              disabled={actionBusy !== null}
            >
              انصراف
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => void confirmRemove()}
              disabled={actionBusy !== null}
            >
              {actionBusy?.startsWith("remove:") ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  در حال حذف…
                </>
              ) : (
                "حذف دوست"
              )}
            </button>
          </>
        }
      >
        <p>
          {removeTarget
            ? `${displayNameOf(removeTarget.display_name, removeTarget.username)} از لیست دوستان تو حذف می‌شود.`
            : ""}
        </p>
      </Modal>
    </div>
  );
}
