import { useState } from "react";
import { Link } from "react-router-dom";
import { Banner } from "../components/Banner";
import { FeedbackModal } from "../components/FeedbackModal";
import {
  IconArrowLeft,
  IconBug,
  IconChat,
  IconCoin,
  IconDoor,
  IconGem,
  IconHeart,
  IconPlay,
  IconUser,
  IconUsers,
} from "../components/Icons";
import { LogoMark } from "../components/Logo";
import { QuickMatchModal } from "../components/QuickMatchModal";
import { Topbar } from "../components/Topbar";
import { unreadTotal, useDmState } from "../lib/dmStore";
import { formatJalali } from "../lib/jalali";
import { formatNumber, toPersianDigits } from "../lib/persian";
import { useSession } from "../lib/session";

export default function MenuPage() {
  const { player } = useSession();
  const dmUnread = unreadTotal(useDmState());
  const [quickOpen, setQuickOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  if (!player) return null;

  const displayName = player.display_name?.trim() || player.username;
  const unverifiedLabels: string[] = [];
  if (player.email && !player.email_verified) unverifiedLabels.push("ایمیل");
  if (player.phone && !player.phone_verified) unverifiedLabels.push("شماره موبایل");
  const today = formatJalali(new Date());

  return (
    <div className="app-page">
      <Topbar showLogout />

      <main className="app-main">
        {unverifiedLabels.length > 0 ? (
          <Banner
            variant="warning"
            action={
              <Link to="/profile" className="btn btn-secondary btn-sm">
                تأیید حساب
              </Link>
            }
          >
            {`${unverifiedLabels.join(" و ")} شما هنوز تأیید نشده است. برای تأیید به پروفایل بروید.`}
          </Banner>
        ) : null}

        <section className="hero-card">
          <div className="hero-card-glow" aria-hidden="true" />
          <div className="hero-card-body">
            <span className="date-chip">{`امروز، ${today}`}</span>
            <h1>{`سلام، ${displayName}!`}</h1>
            <p>آماده‌ای برای یک دست منچ؟ یک بازی سریع با بازیکنان تصادفی شروع کن یا در اتاق‌ها منتظر دوستانت بمان.</p>
            <div className="hero-card-actions">
              <button type="button" className="btn btn-primary" onClick={() => setQuickOpen(true)}>
                <IconPlay size={18} />
                <span>بازی سریع</span>
              </button>
              <Link to="/lobbies" className="btn btn-secondary">
                <IconDoor size={18} />
                <span>اتاق‌ها</span>
              </Link>
            </div>
          </div>
          <div className="hero-card-art" aria-hidden="true">
            <LogoMark size={124} />
          </div>
        </section>

        <section aria-labelledby="menu-tiles-title">
          <div className="section-head">
            <h2 id="menu-tiles-title">منوی بازی</h2>
            <span className="section-note">همه بخش‌ها فعال هستند</span>
          </div>
          <div className="tiles-grid">
            <button type="button" className="tile tile-active tone-green" onClick={() => setQuickOpen(true)}>
              <span className="tile-icon tile-icon-green">
                <IconPlay size={24} />
              </span>
              <span className="tile-body">
                <span className="tile-title">بازی سریع</span>
                <span className="tile-desc">پیوستن به بازیکنان تصادفی (۲ تا ۴ نفره)</span>
              </span>
              <span className="tile-arrow">
                <IconArrowLeft size={20} />
              </span>
            </button>
            <Link to="/lobbies" className="tile tile-active tone-blue">
              <span className="tile-icon tile-icon-blue">
                <IconDoor size={24} />
              </span>
              <span className="tile-body">
                <span className="tile-title">اتاق‌ها</span>
                <span className="tile-desc">ساخت اتاق، عضویت با کد و اتاق‌های عمومی</span>
              </span>
              <span className="tile-arrow">
                <IconArrowLeft size={20} />
              </span>
            </Link>
            <Link to="/friends" className="tile tile-active tone-yellow">
              <span className="tile-icon tile-icon-yellow">
                <IconUsers size={24} />
              </span>
              <span className="tile-body">
                <span className="tile-title">دوستان</span>
                <span className="tile-desc">افزودن دوست، درخواست‌ها و لیست‌های مسدود و بی‌صدا</span>
              </span>
              <span className="tile-arrow">
                <IconArrowLeft size={20} />
              </span>
            </Link>
            <Link to="/messages" className="tile tile-active tone-red">
              <span className="tile-icon tile-icon-red">
                <IconChat size={24} />
              </span>
              <span className="tile-body">
                <span className="tile-title">پیام‌ها</span>
                <span className="tile-desc">گفت‌وگوی خصوصی با دوستان</span>
              </span>
              {dmUnread > 0 ? (
                <span className="unread-badge tile-unread">
                  {toPersianDigits(dmUnread > 99 ? 99 : dmUnread)}
                </span>
              ) : null}
              <span className="tile-arrow">
                <IconArrowLeft size={20} />
              </span>
            </Link>
            <Link to="/profile" className="tile tile-active tone-green">
              <span className="tile-icon tile-icon-profile">
                <IconUser size={24} />
              </span>
              <span className="tile-body">
                <span className="tile-title">پروفایل</span>
                <span className="tile-desc">اطلاعات حساب، راه‌های ارتباطی و امنیت</span>
              </span>
              <span className="tile-arrow">
                <IconArrowLeft size={20} />
              </span>
            </Link>
          </div>
        </section>

        <section className="menu-support" aria-labelledby="menu-support-title">
          <div className="section-head">
            <h2 id="menu-support-title">پشتیبانی و همکاری</h2>
            <span className="section-note">نظرت برای بهتر شدن بازی مهم است</span>
          </div>
          <div className="support-grid">
            <button
              type="button"
              className="support-btn support-feedback"
              onClick={() => setFeedbackOpen(true)}
            >
              <span className="support-icon support-icon-bug">
                <IconBug size={22} />
              </span>
              <span className="support-body">
                <span className="support-title">گزارش خطا / ارائه ایده</span>
                <span className="support-desc">مشکلی دیدی یا ایده‌ای برای بازی داری؟ برای ما بنویس.</span>
              </span>
              <span className="tile-arrow">
                <IconArrowLeft size={20} />
              </span>
            </button>
            <a
              className="support-btn support-donate"
              href="https://daramet.com/amirhab"
              target="_blank"
              rel="noopener noreferrer"
            >
              <span className="support-icon support-icon-heart">
                <IconHeart size={22} />
              </span>
              <span className="support-body">
                <span className="support-title">حمایت مالی</span>
                <span className="support-desc">اگر دوست داری از سازنده حمایت کنی، از طریق درامت کمک کن.</span>
              </span>
              <span className="tile-arrow">
                <IconArrowLeft size={20} />
              </span>
            </a>
          </div>
        </section>

        <section className="quick-stats" aria-label="خلاصه حساب">
          <div className="quick-stat">
            <span className="quick-stat-icon quick-stat-gem">
              <IconGem size={20} />
            </span>
            <div>
              <span className="quick-stat-num">{formatNumber(player.gems)}</span>
              <span className="quick-stat-label">جم</span>
            </div>
          </div>
          <div className="quick-stat">
            <span className="quick-stat-icon quick-stat-coin">
              <IconCoin size={20} />
            </span>
            <div>
              <span className="quick-stat-num">{formatNumber(player.coins)}</span>
              <span className="quick-stat-label">سکه</span>
            </div>
          </div>
          <div className="quick-stat">
            <span className="quick-stat-icon quick-stat-user">
              <IconUser size={20} />
            </span>
            <div>
              <span className="quick-stat-num quick-stat-text" dir="ltr">
                @{player.username}
              </span>
              <span className="quick-stat-label">نام کاربری</span>
            </div>
          </div>
        </section>
      </main>

      <footer className="app-footer">لودو · بازی منچ آنلاین</footer>

      <QuickMatchModal open={quickOpen} onClose={() => setQuickOpen(false)} />
      <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </div>
  );
}
