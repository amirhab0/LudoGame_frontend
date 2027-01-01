import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { IconChat, IconDice, IconGem } from "./Icons";
import { Logo } from "./Logo";

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth-page">
      <aside className="auth-hero">
        <div className="hero-orb hero-orb-1" aria-hidden="true" />
        <div className="hero-orb hero-orb-2" aria-hidden="true" />
        <div className="auth-hero-inner">
          <Logo size={56} subtitle="منچ آنلاین" />
          <div className="hero-copy">
            <h1>منچ، دورهمیِ آنلاین</h1>
            <p>با دوستانت بازی کن، کارت‌های ویژه بچین و مهره‌هایت را تا خانه آخر ببر.</p>
          </div>
          <ul className="hero-features">
            <li>
              <span className="hero-feat-icon">
                <IconDice size={19} />
              </span>
              <span>بازی سریع و راحت با ۲ تا ۴ بازیکن</span>
            </li>
            <li>
              <span className="hero-feat-icon">
                <IconGem size={19} />
              </span>
              <span>کارت‌های ویژه و قوانین هیجان‌انگیز</span>
            </li>
            <li>
              <span className="hero-feat-icon">
                <IconChat size={19} />
              </span>
              <span>اتاق خصوصی، دوستان و چت زنده</span>
            </li>
          </ul>
          <div className="hero-dots" aria-hidden="true">
            <span className="hero-dot dot-green" />
            <span className="hero-dot dot-red" />
            <span className="hero-dot dot-blue" />
            <span className="hero-dot dot-yellow" />
          </div>
        </div>
      </aside>
      <main className="auth-main">
        <div className="auth-mobile-brand">
          <Logo size={40} subtitle="منچ آنلاین" />
        </div>
        <div className="auth-card">{children}</div>
        <p className="auth-footnote">بازی منچ آنلاین · نسخه ۰.۱</p>
      </main>
    </div>
  );
}

export function AuthTabs({ active }: { active: "login" | "register" }) {
  return (
    <nav className="auth-tabs" aria-label="ورود یا ثبت‌نام">
      <Link
        to="/login"
        className={`auth-tab ${active === "login" ? "is-active" : ""}`}
        aria-current={active === "login" ? "page" : undefined}
      >
        ورود
      </Link>
      <Link
        to="/register"
        className={`auth-tab ${active === "register" ? "is-active" : ""}`}
        aria-current={active === "register" ? "page" : undefined}
      >
        ثبت‌نام
      </Link>
    </nav>
  );
}
