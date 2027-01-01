import { useNotificationState } from "../lib/notificationStore";
import { toPersianDigits } from "../lib/persian";
import { IconBell } from "./Icons";

/** Bell button placed next to the chat/messages icon; toggles NotificationCenter. */
export function NotificationBell({ variant = "icon" }: { variant?: "icon" | "labeled" }) {
  const { notifications } = useNotificationState();
  const unread = notifications.reduce((sum, item) => sum + (item.read ? 0 : 1), 0);
  const label =
    unread > 0
      ? `اعلان‌ها، ${toPersianDigits(unread)} اعلان خوانده‌نشده`
      : "اعلان‌ها";
  const toggle = () => window.dispatchEvent(new Event("ludo:toggle-notifications"));

  if (variant === "labeled") {
    return (
      <button
        type="button"
        className="btn btn-secondary game-notif-btn"
        onClick={toggle}
        aria-label={label}
      >
        <IconBell size={16} />
        <span>اعلان‌ها</span>
        {unread > 0 ? (
          <span className="unread-badge">
            {toPersianDigits(unread > 99 ? 99 : unread)}
          </span>
        ) : null}
      </button>
    );
  }

  return (
    <button
      type="button"
      className="topbar-msg-link notif-bell"
      onClick={toggle}
      aria-label={label}
      title="اعلان‌ها"
    >
      <IconBell size={18} />
      {unread > 0 ? (
        <span className="unread-badge">
          {toPersianDigits(unread > 99 ? 99 : unread)}
        </span>
      ) : null}
    </button>
  );
}
