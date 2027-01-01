import { useEffect, useState, type FormEvent } from "react";
import { ApiErrorNote, useCooldown } from "./ApiErrorNote";
import { Avatar } from "./Avatar";
import { Modal } from "./Modal";
import { socialApi } from "../lib/api";
import { contactDisplayName } from "../lib/messages";
import { useSession } from "../lib/session";
import type { ApiError, FriendItem, PublicPlayer } from "../lib/types";
import { isValidUsername } from "../lib/validators";

export interface DmPickProfile {
  player_id: string;
  username?: string | null;
  display_name?: string | null;
}

export function NewDmModal({
  open,
  onClose,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (profile: DmPickProfile) => void;
}) {
  const { player } = useSession();
  const myId = player?.player_id ?? "";

  const [query, setQuery] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchError, setSearchError] = useState<ApiError | null>(null);
  const [result, setResult] = useState<PublicPlayer | null>(null);
  const searchCooldown = useCooldown(searchError);

  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [friendsLoading, setFriendsLoading] = useState(false);
  const [friendsError, setFriendsError] = useState<ApiError | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setFieldError(null);
    setSearchBusy(false);
    setSearchError(null);
    setResult(null);
    setFriendsError(null);
    if (!myId) return;

    let cancelled = false;
    setFriendsLoading(true);
    void socialApi.friends(myId).then((res) => {
      if (cancelled) return;
      setFriendsLoading(false);
      if (!res.ok) {
        setFriendsError(res.error);
        setFriends([]);
        return;
      }
      setFriends((res.data.friends ?? []).filter((friend) => friend.friend_id !== myId));
    });
    return () => {
      cancelled = true;
    };
  }, [open, myId]);

  const handleSearch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (searchBusy || searchCooldown > 0) return;
    const clean = query.trim().replace(/^@+/, "");
    if (!clean) {
      setFieldError("نام کاربری را وارد کن.");
      return;
    }
    if (!isValidUsername(clean)) {
      setFieldError("نام کاربری معتبر نیست (۳ تا ۳۰ کاراکتر انگلیسی، شروع با حرف).");
      return;
    }
    setFieldError(null);
    setSearchError(null);
    setResult(null);
    setSearchBusy(true);
    const res = await socialApi.lookupByUsername(clean);
    setSearchBusy(false);
    if (!res.ok) {
      setSearchError(res.error);
      return;
    }
    if (res.data.player_id === myId) {
      setFieldError("نمی‌توانی به خودت پیام خصوصی بدهی.");
      return;
    }
    setResult(res.data);
  };

  return (
    <Modal
      open={open}
      title="گفت‌وگوی جدید"
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          بستن
        </button>
      }
    >
      <div className="new-dm">
        <section className="new-dm-section">
          <h3 className="new-dm-title">جست‌وجو با نام کاربری</h3>
          <form className="new-dm-search" onSubmit={(event) => void handleSearch(event)} noValidate>
            <input
              className="input"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setFieldError(null);
                setResult(null);
              }}
              placeholder="مثلاً sara"
              aria-label="نام کاربری"
              dir="ltr"
              maxLength={30}
              autoComplete="off"
            />
            <button
              type="submit"
              className="btn btn-primary"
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
          {fieldError ? <p className="field-error">{fieldError}</p> : null}
          <ApiErrorNote error={searchError} />
          {result ? (
            <div className="dm-candidate">
              <Avatar
                name={contactDisplayName(result.display_name, result.username)}
                seed={result.player_id}
                size="sm"
              />
              <div className="dm-candidate-info">
                <strong>{contactDisplayName(result.display_name, result.username)}</strong>
                {result.username ? (
                  <span dir="ltr" className="dm-candidate-user">
                    @{result.username}
                  </span>
                ) : null}
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() =>
                  onPick({
                    player_id: result.player_id,
                    username: result.username,
                    display_name: result.display_name,
                  })
                }
              >
                شروع گفت‌وگو
              </button>
            </div>
          ) : null}
        </section>

        <section className="new-dm-section">
          <h3 className="new-dm-title">دوستان تو</h3>
          {friendsLoading ? (
            <div className="list-loading list-loading-sm">
              <span className="spinner" aria-hidden="true" />
              در حال بارگذاری دوستان…
            </div>
          ) : friendsError ? (
            <ApiErrorNote error={friendsError} />
          ) : friends.length === 0 ? (
            <p className="empty-state">هنوز دوستی در لیست تو نیست.</p>
          ) : (
            <ul className="dm-friend-list">
              {friends.map((friend) => (
                <li key={friend.friend_id} className="dm-candidate">
                  <Avatar
                    name={contactDisplayName(friend.display_name, friend.username)}
                    seed={friend.friend_id}
                    size="sm"
                  />
                  <div className="dm-candidate-info">
                    <strong>{contactDisplayName(friend.display_name, friend.username)}</strong>
                    {friend.username ? (
                      <span dir="ltr" className="dm-candidate-user">
                        @{friend.username}
                      </span>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() =>
                      onPick({
                        player_id: friend.friend_id,
                        username: friend.username,
                        display_name: friend.display_name,
                      })
                    }
                  >
                    گفت‌وگو
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Modal>
  );
}
