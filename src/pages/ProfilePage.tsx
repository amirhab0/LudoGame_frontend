import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Banner } from "../components/Banner";
import { IconCoin, IconGem, IconLogout } from "../components/Icons";
import { Topbar } from "../components/Topbar";
import { useToast } from "../components/Toast";
import { AccountDataCard } from "../components/profile/AccountDataCard";
import { ChangePasswordCard } from "../components/profile/ChangePasswordCard";
import { ContactChannelsCard } from "../components/profile/ContactChannelsCard";
import { DeleteAccountCard } from "../components/profile/DeleteAccountCard";
import { authApi } from "../lib/api";
import { formatNumber } from "../lib/persian";
import { clearSession, updatePlayer, useSession } from "../lib/session";

export default function ProfilePage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { player } = useSession();
  const [loggingOut, setLoggingOut] = useState(false);

  // Refresh the profile from the server when opening this page.
  useEffect(() => {
    let active = true;
    void (async () => {
      const result = await authApi.me();
      if (active && result.ok) updatePlayer(result.data);
    })();
    return () => {
      active = false;
    };
  }, []);

  if (!player) return null;

  const displayName = player.display_name?.trim() || player.username;
  const initial = Array.from(displayName)[0] ?? "?";
  const hasUnverified =
    (Boolean(player.email) && !player.email_verified) || (Boolean(player.phone) && !player.phone_verified);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    await authApi.logout();
    clearSession();
    toast("از حساب خارج شدید.", "info");
    navigate("/login", { replace: true });
  };

  return (
    <div className="app-page">
      <Topbar backTo="/menu" backLabel="منو" />

      <main className="profile-layout">
        <aside className="profile-aside">
          <section className="card identity-card">
            <div className="avatar" aria-hidden="true">
              {initial}
            </div>
            <h1 className="identity-name">{displayName}</h1>
            <p className="identity-username" dir="ltr">
              @{player.username}
            </p>
            <div className="identity-stats">
              <div className="identity-stat">
                <IconGem size={19} />
                <span className="identity-stat-num">{formatNumber(player.gems)}</span>
                <span className="identity-stat-label">جم</span>
              </div>
              <div className="identity-stat">
                <IconCoin size={19} />
                <span className="identity-stat-num">{formatNumber(player.coins)}</span>
                <span className="identity-stat-label">سکه</span>
              </div>
            </div>
            {hasUnverified ? (
              <Banner variant="warning">برای امنیت بیشتر، ایمیل یا شماره موبایل خود را تأیید کن.</Banner>
            ) : null}
            <button
              type="button"
              className="btn btn-secondary btn-block"
              onClick={() => void handleLogout()}
              disabled={loggingOut}
            >
              {loggingOut ? (
                "در حال خروج…"
              ) : (
                <>
                  <IconLogout size={18} />
                  <span>خروج از حساب</span>
                </>
              )}
            </button>
          </section>
        </aside>

        <div className="profile-main">
          <ContactChannelsCard />
          <ChangePasswordCard />
          <AccountDataCard />
          <DeleteAccountCard />
        </div>
      </main>
    </div>
  );
}
