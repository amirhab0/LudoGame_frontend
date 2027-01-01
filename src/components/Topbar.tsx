import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { authApi } from "../lib/api";
import { unreadTotal, useDmState } from "../lib/dmStore";
import { formatNumber, toPersianDigits } from "../lib/persian";
import { clearSession, useSession } from "../lib/session";
import { IconArrowRight, IconChat, IconCoin, IconGem, IconLogout } from "./Icons";
import { Logo } from "./Logo";
import { NotificationBell } from "./NotificationBell";
import { useToast } from "./Toast";

export function Topbar({
  backTo,
  backLabel = "منو",
  showLogout = false,
}: {
  backTo?: string;
  backLabel?: string;
  showLogout?: boolean;
}) {
  const { player } = useSession();
  const navigate = useNavigate();
  const toast = useToast();
  const dmUnread = unreadTotal(useDmState());
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    await authApi.logout();
    clearSession();
    toast("از حساب خارج شدید.", "info");
    navigate("/login", { replace: true });
  };

  return (
    <header className="topbar">
      <div className="topbar-brand">
        {backTo ? (
          <button type="button" className="back-btn" onClick={() => navigate(backTo)}>
            <IconArrowRight size={18} />
            <span>{backLabel}</span>
          </button>
        ) : null}
        <Logo size={backTo ? 34 : 38} subtitle="منچ آنلاین" />
      </div>
      <div className="topbar-actions">
        {player ? (
          <>
            <NotificationBell />
            <Link
              to="/messages"
              className="topbar-msg-link"
              title="پیام‌های خصوصی"
              aria-label={
                dmUnread > 0
                  ? `پیام‌های خصوصی، ${toPersianDigits(dmUnread)} پیام خوانده‌نشده`
                  : "پیام‌های خصوصی"
              }
            >
              <IconChat size={18} />
              {dmUnread > 0 ? (
                <span className="unread-badge">{toPersianDigits(dmUnread > 99 ? 99 : dmUnread)}</span>
              ) : null}
            </Link>
            <div className="stat-chip" title="جم">
              <IconGem size={17} />
              <span>{formatNumber(player.gems)}</span>
              <span className="stat-chip-label">جم</span>
            </div>
            <div className="stat-chip" title="سکه">
              <IconCoin size={17} />
              <span>{formatNumber(player.coins)}</span>
              <span className="stat-chip-label">سکه</span>
            </div>
          </>
        ) : null}
        {showLogout ? (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => void handleLogout()}
            disabled={loggingOut}
          >
            <IconLogout size={17} />
            <span>{loggingOut ? "در حال خروج…" : "خروج"}</span>
          </button>
        ) : null}
      </div>
    </header>
  );
}
