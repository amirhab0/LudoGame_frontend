import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiErrorNote, useCooldown } from "../components/ApiErrorNote";
import { AuthLayout, AuthTabs } from "../components/AuthLayout";
import { Field } from "../components/Field";
import { authApi, type RegisterPayload } from "../lib/api";
import { toPersianDigits } from "../lib/persian";
import type { ApiError } from "../lib/types";
import {
  isValidEmail,
  isValidIranPhone,
  isValidUsername,
  normalizeEmail,
  normalizeIranPhone,
  passwordProblem,
} from "../lib/validators";

interface RegisterErrors {
  username?: string;
  displayName?: string;
  email?: string;
  phone?: string;
  contact?: string;
  password?: string;
  password2?: string;
}

export default function RegisterPage() {
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [errors, setErrors] = useState<RegisterErrors>({});
  const [apiError, setApiError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const cooldown = useCooldown(apiError);
  const disabled = busy || cooldown > 0;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (disabled) return;

    const next: RegisterErrors = {};
    const cleanUsername = username.trim().toLowerCase();
    const cleanDisplay = displayName.trim();
    const cleanEmail = normalizeEmail(email);
    const rawPhone = phone.trim();

    if (!cleanUsername) {
      next.username = "نام کاربری را وارد کنید.";
    } else if (!isValidUsername(cleanUsername)) {
      next.username = "نام کاربری باید ۳ تا ۳۰ کاراکتر باشد، با حرف شروع شود و فقط شامل حروف انگلیسی، اعداد و _ باشد.";
    }
    if (cleanDisplay.length > 50) {
      next.displayName = "نام نمایشی حداکثر ۵۰ کاراکتر باشد.";
    }
    if (cleanEmail && !isValidEmail(cleanEmail)) {
      next.email = "ایمیل نامعتبر است.";
    }
    let cleanPhone = "";
    if (rawPhone) {
      cleanPhone = normalizeIranPhone(rawPhone);
      if (!isValidIranPhone(cleanPhone)) {
        next.phone = "شماره موبایل نامعتبر است. نمونه: +989121234567";
      }
    }
    if (!cleanEmail && !rawPhone) {
      next.contact = "حداقل یکی از ایمیل یا شماره موبایل را وارد کنید.";
    }
    const pwIssue = passwordProblem(password);
    if (pwIssue) {
      next.password = pwIssue;
    } else if (password !== password2) {
      next.password2 = "تکرار رمز عبور مطابقت ندارد.";
    }

    setErrors(next);
    setApiError(null);
    if (Object.keys(next).length > 0) return;

    const payload: RegisterPayload = { username: cleanUsername, password };
    if (cleanDisplay) payload.display_name = cleanDisplay;
    if (cleanEmail) payload.email = cleanEmail;
    if (cleanPhone) payload.phone = cleanPhone;

    setBusy(true);
    const result = await authApi.register(payload);
    setBusy(false);

    if (!result.ok) {
      setApiError(result.error);
      return;
    }

    const data = result.data;
    const channels = (data.verification_sent_to ?? []).map((channel) =>
      channel === "email" ? "ایمیل" : channel === "phone" ? "شماره موبایل" : channel,
    );
    let message = "حساب ساخته شد. ";
    if (channels.length > 0) {
      message += `کد تأیید به ${channels.join(" و ")} ارسال شد. `;
    }
    message += "حالا وارد شو؛ بعد از ورود می‌توانی حسابت را از بخش پروفایل تأیید کنی.";
    if (data.debug_codes && Object.keys(data.debug_codes).length > 0) {
      const parts = Object.entries(data.debug_codes).map(([channel, code]) => {
        const label = channel === "email" ? "ایمیل" : "شماره موبایل";
        return `${label}: ${toPersianDigits(code)}`;
      });
      message += ` (کد آزمایشی — ${parts.join("، ")})`;
    }

    navigate("/login", {
      replace: true,
      state: { flash: { kind: "success", message }, identifier: cleanUsername },
    });
  };

  return (
    <AuthLayout>
      <AuthTabs active="register" />

      <header className="auth-head">
        <h1>ساخت حساب جدید</h1>
        <p>در چند لحظه ثبت‌نام کن و آماده بازی شو.</p>
      </header>

      <form className="form" onSubmit={handleSubmit} noValidate>
        <section className="form-section">
          <h2 className="form-section-title">اطلاعات حساب</h2>
          <Field
            label="نام کاربری"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="ali_1990"
            ltr
            autoComplete="username"
            hint="۳ تا ۳۰ کاراکتر، با حرف شروع شود؛ فقط حروف انگلیسی، اعداد و _"
            error={errors.username}
          />
          <Field
            label="نام نمایشی (اختیاری)"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            placeholder="مثلاً علی رضایی"
            autoComplete="nickname"
            hint="همین اسم به دوستانت نمایش داده می‌شود."
            error={errors.displayName}
          />
        </section>

        <section className="form-section">
          <h2 className="form-section-title">راه ارتباطی</h2>
          <Field
            label="ایمیل (اختیاری)"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="ali@example.com"
            ltr
            autoComplete="email"
            error={errors.email}
          />
          <Field
            label="شماره موبایل (اختیاری)"
            type="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="+989121234567"
            ltr
            autoComplete="tel"
            hint="فرمت بین‌المللی +98؛ مثلاً ۰۹۱۲۱۲۳۴۵۶۷ هم قبول است."
            error={errors.phone}
          />
          {errors.contact ? (
            <p className="field-error" role="alert">
              {errors.contact}
            </p>
          ) : null}
          <p className="form-note">حداقل یکی از ایمیل یا شماره موبایل الزامی است.</p>
        </section>

        <section className="form-section">
          <h2 className="form-section-title">رمز عبور</h2>
          <Field
            label="رمز عبور"
            type="password"
            revealable
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="••••••••"
            ltr
            autoComplete="new-password"
            hint="۸ تا ۱۲۸ کاراکتر."
            error={errors.password}
          />
          <Field
            label="تکرار رمز عبور"
            type="password"
            revealable
            value={password2}
            onChange={(event) => setPassword2(event.target.value)}
            placeholder="••••••••"
            ltr
            autoComplete="new-password"
            error={errors.password2}
          />
        </section>

        <ApiErrorNote error={apiError} />

        <button type="submit" className="btn btn-primary btn-block" disabled={disabled}>
          {busy ? (
            <>
              <span className="spinner" aria-hidden="true" />
              در حال ثبت‌نام…
            </>
          ) : (
            "ثبت‌نام"
          )}
        </button>
      </form>

      <p className="auth-switch">
        قبلاً حساب ساخته‌اید؟{" "}
        <Link to="/login" className="link">
          وارد شوید
        </Link>
      </p>
    </AuthLayout>
  );
}
