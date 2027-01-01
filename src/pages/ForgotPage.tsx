import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiErrorNote, useCooldown } from "../components/ApiErrorNote";
import { AuthLayout } from "../components/AuthLayout";
import { Banner } from "../components/Banner";
import { Field } from "../components/Field";
import { IconArrowRight } from "../components/Icons";
import { authApi } from "../lib/api";
import { toPersianDigits, toLatinDigits } from "../lib/persian";
import type { ApiError } from "../lib/types";
import {
  isValidEmail,
  isValidIranPhone,
  normalizeEmail,
  normalizeIranPhone,
  passwordProblem,
} from "../lib/validators";

interface ForgotErrors {
  identifier?: string;
  code?: string;
  password?: string;
  password2?: string;
}

function resolvedIdentifier(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.includes("@")) {
    const email = normalizeEmail(trimmed);
    return isValidEmail(email) ? email : null;
  }
  const phone = normalizeIranPhone(trimmed);
  return isValidIranPhone(phone) ? phone : null;
}

export default function ForgotPage() {
  const navigate = useNavigate();

  const [step, setStep] = useState<1 | 2>(1);
  const [identifier, setIdentifier] = useState("");
  const [resolved, setResolved] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [errors, setErrors] = useState<ForgotErrors>({});
  const [apiError, setApiError] = useState<ApiError | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const cooldown = useCooldown(apiError);
  const disabled = busy || cooldown > 0;

  const sendCode = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    if (disabled) return;
    const normalized = resolvedIdentifier(identifier);
    if (!normalized) {
      setErrors({ identifier: "ایمیل یا شماره موبایل معتبر وارد کنید." });
      return;
    }
    setErrors({});
    setApiError(null);
    setBusy(true);
    const result = await authApi.forgotPassword(normalized);
    setBusy(false);
    if (!result.ok) {
      setApiError(result.error);
      return;
    }
    setResolved(normalized);
    const target = normalized.includes("@") ? normalized : toPersianDigits(normalized);
    let text = `اگر حسابی با این مشخصات وجود داشته باشد، کد بازیابی به ${target} ارسال شد.`;
    if (result.data.debug_code) {
      text += ` (کد آزمایشی: ${toPersianDigits(result.data.debug_code)})`;
    }
    setInfo(text);
    setStep(2);
  };

  const resendCode = async () => {
    if (disabled || !resolved) return;
    setApiError(null);
    setBusy(true);
    const result = await authApi.forgotPassword(resolved);
    setBusy(false);
    if (!result.ok) {
      setApiError(result.error);
      return;
    }
    let text = "کد بازیابی جدید ارسال شد.";
    if (result.data.debug_code) {
      text += ` (کد آزمایشی: ${toPersianDigits(result.data.debug_code)})`;
    }
    setInfo(text);
    setCode("");
    setErrors({});
  };

  const handleReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (disabled || !resolved) return;

    const next: ForgotErrors = {};
    const latinCode = toLatinDigits(code).trim();
    if (!/^\d{6}$/.test(latinCode)) {
      next.code = "کد تأیید باید ۶ رقم باشد.";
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

    setBusy(true);
    const result = await authApi.resetPassword(resolved, latinCode, password);
    setBusy(false);
    if (!result.ok) {
      setApiError(result.error);
      return;
    }
    navigate("/login", {
      replace: true,
      state: {
        flash: { kind: "success", message: "رمز عبور تغییر کرد. حالا با رمز جدید وارد شو." },
        identifier: resolved,
      },
    });
  };

  const backToStep1 = () => {
    setStep(1);
    setInfo(null);
    setApiError(null);
    setErrors({});
    setCode("");
    setPassword("");
    setPassword2("");
  };

  return (
    <AuthLayout>
      <Link to="/login" className="back-link">
        <IconArrowRight size={17} />
        بازگشت به ورود
      </Link>

      <header className="auth-head">
        <h1>بازنشانی رمز عبور</h1>
        <p>
          {step === 1
            ? "ایمیل یا شماره موبایل حسابت را وارد کن تا کد ۶ رقمی برایت بفرستیم."
            : "کد ۶ رقمی و رمز عبور جدیدت را وارد کن."}
        </p>
      </header>

      {info ? <Banner variant="info">{info}</Banner> : null}

      {step === 1 ? (
        <form className="form" onSubmit={sendCode} noValidate>
          <Field
            label="ایمیل یا شماره موبایل"
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
            placeholder="ali@example.com یا +989121234567"
            ltr
            autoComplete="username"
            error={errors.identifier}
          />
          <ApiErrorNote error={apiError} />
          <button type="submit" className="btn btn-primary btn-block" disabled={disabled}>
            {busy ? (
              <>
                <span className="spinner" aria-hidden="true" />
                در حال ارسال کد…
              </>
            ) : (
              "ارسال کد بازیابی"
            )}
          </button>
        </form>
      ) : (
        <form className="form" onSubmit={handleReset} noValidate>
          <Field
            className="field-code"
            label="کد تأیید ۶ رقمی"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder="123456"
            ltr
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            error={errors.code}
          />
          <Field
            label="رمز عبور جدید"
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
            label="تکرار رمز عبور جدید"
            type="password"
            revealable
            value={password2}
            onChange={(event) => setPassword2(event.target.value)}
            placeholder="••••••••"
            ltr
            autoComplete="new-password"
            error={errors.password2}
          />
          <ApiErrorNote error={apiError} />
          <button type="submit" className="btn btn-primary btn-block" disabled={disabled}>
            {busy ? (
              <>
                <span className="spinner" aria-hidden="true" />
                در حال تغییر رمز…
              </>
            ) : (
              "تغییر رمز عبور"
            )}
          </button>
          <div className="forgot-actions">
            <button type="button" className="link-button" onClick={() => void resendCode()} disabled={disabled}>
              ارسال مجدد کد
            </button>
            <button type="button" className="link-button" onClick={backToStep1} disabled={busy}>
              ویرایش شناسه
            </button>
          </div>
        </form>
      )}
    </AuthLayout>
  );
}
