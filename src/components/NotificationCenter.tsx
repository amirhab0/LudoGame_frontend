import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Banner } from "./Banner";
import { IconAlertTriangle, IconBell, IconX } from "./Icons";
import { isoToJalaliDisplay } from "../lib/jalali";
import {
  initNotificationStore,
  markAllNormalRead,
  markNotificationRead,
  refreshNotifications,
  resetNotificationStore,
  useNotificationState,
} from "../lib/notificationStore";
import { toPersianDigits } from "../lib/persian";
import { useSession } from "../lib/session";

/**
 * Global admin-notification UI:
 * - Bell panel window (opened from the bell icon next to the chat icon).
 * - Forced modal for unread "important" notifications until acknowledged.
 * - Fetches on login/online/focus + 30s polling fallback; live pushes arrive
 *   through the global direct WebSocket (DirectSocketListener).
 */
export function NotificationCenter() {
  const { status, player } = useSession();
  const { pathname } = useLocation();
  const myId = player?.player_id ?? "";
  const { notifications, loaded, loading, error } = useNotificationState();

  const [panelOpen, setPanelOpen] = useState(false);
  const [ackBusy, setAckBusy] = useState(false);
  const [ackError, setAckError] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (status !== "authenticated" || !myId) {
      resetNotificationStore();
      return;
    }
    initNotificationStore(myId);
    const refresh = () => {
      if (!document.hidden) void refreshNotifications(myId);
    };
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("online", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [status, myId]);

  useEffect(() => {
    const toggle = () => setPanelOpen((open) => !open);
    const open = () => setPanelOpen(true);
    window.addEventListener("ludo:toggle-notifications", toggle);
    window.addEventListener("ludo:open-notifications", open);
    return () => {
      window.removeEventListener("ludo:toggle-notifications", toggle);
      window.removeEventListener("ludo:open-notifications", open);
    };
  }, []);

  // Normal notifications count as read once the window is opened; important
  // ones stay unread until explicitly acknowledged in the forced modal.
  useEffect(() => {
    if (!panelOpen || !myId) return;
    void markAllNormalRead(myId);
  }, [panelOpen, myId]);

  useEffect(() => {
    if (!panelOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPanelOpen(false);
    };
    const onMouseDown = (event: MouseEvent) => {
      if (
        panelRef.current &&
        event.target instanceof Node &&
        !panelRef.current.contains(event.target)
      ) {
        setPanelOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onMouseDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onMouseDown);
    };
  }, [panelOpen]);

  useEffect(() => {
    setPanelOpen(false);
    setAckError(null);
    setAckBusy(false);
  }, [myId]);

  if (status !== "authenticated" || !player) return null;

  const unreadCount = notifications.reduce((sum, item) => sum + (item.read ? 0 : 1), 0);
  const forceItem =
    notifications
      .filter((item) => !item.read && item.priority === "important")
      .sort((a, b) => a.id - b.id)[0] ?? null;
  const onGameScreen = pathname.startsWith("/game/");

  const acknowledge = async () => {
    if (!forceItem || ackBusy) return;
    setAckBusy(true);
    setAckError(null);
    const ok = await markNotificationRead(myId, forceItem.id);
    setAckBusy(false);
    if (!ok) setAckError("ثبت تأیید ناموفق بود. لطفاً دوباره تلاش کن.");
  };

  return (
    <>
      {panelOpen ? (
        <div
          className={`notif-panel ${onGameScreen ? "notif-panel-game" : ""}`}
          ref={panelRef}
          role="dialog"
          aria-label="اعلان‌ها"
        >
          <header className="notif-head">
            <div className="notif-head-title">
              <IconBell size={16} />
              <h2>اعلان‌ها</h2>
              {unreadCount > 0 ? (
                <span className="unread-badge">
                  {toPersianDigits(unreadCount > 99 ? 99 : unreadCount)}
                </span>
              ) : null}
            </div>
            <div className="notif-head-actions">
              <button
                type="button"
                className="btn btn-ghost btn-sm notif-refresh"
                onClick={() => void refreshNotifications(myId)}
                disabled={loading}
                aria-label="به‌روزرسانی اعلان‌ها"
              >
                {loading ? <span className="spinner" aria-hidden="true" /> : "به‌روزرسانی"}
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setPanelOpen(false)}
                aria-label="بستن اعلان‌ها"
              >
                <IconX size={18} />
              </button>
            </div>
          </header>
          <div className="notif-list">
            {!loaded && loading ? (
              <div className="list-loading">
                <span className="spinner" aria-hidden="true" />
                در حال بارگذاری اعلان‌ها…
              </div>
            ) : error && notifications.length === 0 ? (
              <div className="notif-error">
                <Banner variant="error">{error.message}</Banner>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => void refreshNotifications(myId)}
                >
                  تلاش دوباره
                </button>
              </div>
            ) : notifications.length === 0 ? (
              <p className="notif-empty">هیچ اعلانی وجود ندارد.</p>
            ) : (
              notifications.map((item) => (
                <article
                  key={item.id}
                  className={`notif-item ${item.read ? "" : "is-unread"} priority-${item.priority}`}
                >
                  <div className="notif-item-top">
                    <span
                      className={`notif-priority ${
                        item.priority === "important" ? "is-important" : ""
                      }`}
                    >
                      {item.priority === "important" ? "مهم" : "اطلاعیه"}
                    </span>
                    <span className="notif-time">{isoToJalaliDisplay(item.created_at)}</span>
                  </div>
                  {item.title ? <h3 className="notif-title">{item.title}</h3> : null}
                  <p className="notif-msg">{item.message}</p>
                  {item.priority === "important" && !item.read ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm notif-ack"
                      onClick={() => void markNotificationRead(myId, item.id)}
                    >
                      متوجه شدم
                    </button>
                  ) : null}
                </article>
              ))
            )}
          </div>
        </div>
      ) : null}

      {forceItem ? (
        <div className="notif-force-overlay">
          <div
            className="notif-force-card"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="notif-force-title"
            aria-describedby="notif-force-message"
          >
            <div className="notif-force-head">
              <span className="notif-force-icon" aria-hidden="true">
                <IconAlertTriangle size={22} />
              </span>
              <div>
                <span className="notif-force-eyebrow">اعلان مهم</span>
                <h2 id="notif-force-title">{forceItem.title || "اطلاعیه مهم"}</h2>
              </div>
            </div>
            <p id="notif-force-message" className="notif-force-message">
              {forceItem.message}
            </p>
            <span className="notif-force-time">{isoToJalaliDisplay(forceItem.created_at)}</span>
            {ackError ? <Banner variant="error">{ackError}</Banner> : null}
            <button
              type="button"
              className="btn btn-primary notif-force-btn"
              onClick={() => void acknowledge()}
              disabled={ackBusy}
            >
              {ackBusy ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  در حال ثبت…
                </>
              ) : (
                "متوجه شدم"
              )}
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
