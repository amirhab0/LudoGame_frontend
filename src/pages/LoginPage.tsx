import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ApiErrorNote, useCooldown } from "../components/ApiErrorNote";
import { AuthLayout, AuthTabs } from "../components/AuthLayout";
import { Banner } from "../components/Banner";
import { Field } from "../components/Field";
import { authApi } from "../lib/api";
import { establishSession } from "../lib/session";
import type { ApiError } from "../lib/types";
import { loginIdentifier } from "../lib/validators";

interface FlashState {
  kind: "success" | "info";
  message: ReactNode;
}

interface LoginLocationState {
  flash?: FlashState;
  identifier?: string;
}

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state ?? null) as LoginLocationState | null;

  const [identifier, setIdentifier] = useState(state?.identifier ?? "");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ identifier?: string; password?: string }>({});
  const [apiError, setApiError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const cooldown = useCooldown(apiError);
  const disabled = busy || cooldown > 0;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (disabled) return;

    const errors: { identifier?: string; password?: string } = {};
    if (!identifier.trim()) errors.identifier = "نام کاربری، ایمیل یا شماره موبایل را وارد کنید.";
    if (!password) errors.password = "رمز عبور را وارد کنید.";
    setFieldErrors(errors);
    setApiError(null);
    if (errors.identifier || errors.password) return;

    setBusy(true);
    const result = await authApi.login(loginIdentifier(identifier), password);
    setBusy(false);

    if (result.ok) {
      establishSession(result.data);
      navigate("/menu", { replace: true });
    } else {
      setApiError(result.error);
    }
  };

  return (
    <AuthLayout>
      <AuthTabs active="login" />

      {state?.flash ? <Banner variant={state.flash.kind}>{state.flash.message}</Banner> : null}

      <header className="auth-head">
        <h1>خوش برگشتی!</h1>
        <p>وارد حسابت شو و بازی را شروع کن.</p>
      </header>

      <form className="form" onSubmit={handleSubmit} noValidate>
        <Field
          label="نام کاربری، ایمیل یا شماره موبایل"
          value={identifier}
          onChange={(event) => setIdentifier(event.target.value)}
          placeholder="ali یا ali@example.com"
          ltr
          autoComplete="username"
          inputMode="email"
          error={fieldErrors.identifier}
        />
        <Field
          label="رمز عبور"
          type="password"
          revealable
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="••••••••"
          ltr
          autoComplete="current-password"
          error={fieldErrors.password}
        />

        <div className="form-row-end">
          <Link to="/forgot" className="link">
            رمز عبور را فراموش کرده‌اید؟
          </Link>
        </div>

        <ApiErrorNote error={apiError} />

        <button type="submit" className="btn btn-primary btn-block" disabled={disabled}>
          {busy ? (
            <>
              <span className="spinner" aria-hidden="true" />
              در حال ورود…
            </>
          ) : (
            "ورود به بازی"
          )}
        </button>
      </form>

      <p className="auth-switch">
        حساب ندارید؟{" "}
        <Link to="/register" className="link">
          ثبت‌نام کنید
        </Link>
      </p>
    </AuthLayout>
  );
}
