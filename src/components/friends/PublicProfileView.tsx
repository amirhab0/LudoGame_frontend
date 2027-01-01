import type { PublicPlayer } from "../../lib/types";
import { Avatar } from "../Avatar";
import { IconCheck, IconUsers } from "../Icons";

export function PublicProfileView({
  profile,
  isSelf,
  isFriend,
  isBlocked,
  isMuted,
  requestSent,
  busy,
  onAddFriend,
  onBlock,
  onUnblock,
  onMute,
  onUnmute,
}: {
  profile: PublicPlayer;
  isSelf: boolean;
  isFriend: boolean;
  isBlocked: boolean;
  isMuted: boolean;
  requestSent: boolean;
  busy: boolean;
  onAddFriend?: () => void;
  onBlock: () => void;
  onUnblock: () => void;
  onMute: () => void;
  onUnmute: () => void;
}) {
  const name = (profile.display_name ?? "").trim() || profile.username || "بازیکن";
  const username = (profile.username ?? "").trim();

  return (
    <div className="public-profile">
      <div className="public-profile-head">
        <Avatar name={name} seed={profile.player_id} size="md" />
        <div className="public-profile-id">
          <span className="public-profile-name">{name}</span>
          {username ? (
            <span className="public-profile-username" dir="ltr">
              @{username}
            </span>
          ) : null}
          <div className="public-profile-badges">
            {profile.email_verified ? (
              <span className="badge badge-success">
                <IconCheck size={14} />
                ایمیل تأیید شده
              </span>
            ) : null}
            {profile.phone_verified ? (
              <span className="badge badge-success">
                <IconCheck size={14} />
                شماره موبایل تأیید شده
              </span>
            ) : null}
            {!profile.email_verified && !profile.phone_verified ? (
              <span className="badge badge-neutral">راه ارتباطی تأیید نشده</span>
            ) : null}
          </div>
        </div>
      </div>

      {isSelf ? (
        <p className="public-profile-note">این حساب خودت است.</p>
      ) : (
        <div className="public-profile-actions">
          {onAddFriend && !isFriend ? (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onAddFriend}
              disabled={busy || requestSent}
            >
              <IconUsers size={16} />
              <span>{requestSent ? "درخواست ارسال شد" : "درخواست دوستی"}</span>
            </button>
          ) : null}
          {isFriend ? (
            <span className="badge badge-success">
              <IconCheck size={14} />
              دوست شما
            </span>
          ) : null}
          {isBlocked ? (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onUnblock} disabled={busy}>
              لغو بلاک کردن
            </button>
          ) : (
            <button type="button" className="btn btn-danger-soft btn-sm" onClick={onBlock} disabled={busy}>
              بلاک کردن
            </button>
          )}
          {isMuted ? (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onUnmute} disabled={busy}>
              لغو بی‌صدا کردن
            </button>
          ) : (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onMute} disabled={busy}>
              بی‌صدا کردن
            </button>
          )}
        </div>
      )}
    </div>
  );
}
