import { useState, type FormEvent } from "react";
import { authApi } from "../../lib/api";
import { toPersianDigits } from "../../lib/persian";
import type { ApiError } from "../../lib/types";
import { passwordProblem } from "../../lib/validators";
import { ApiErrorNote, useCooldown } from "../ApiErrorNote";
import { Field } from "../Field";
import { IconCheck } from "../Icons";
import { useToast } from "../Toast";

export function ChangePasswordCard() {
  const toast = useToast();

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<{ current?: string; next?: string; confirm?: string }>({});
  const [apiError, setApiError] = useState<ApiError | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const cooldown = useCooldown(apiError);
  const disabled = busy || cooldown > 0;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (disabled) return;

    const nextErrors: { current?: string; next?: string; confirm?: string } = {};
    if (!current) nextErrors.current = "رمز عبور فعلی را وارد کنید.";
    const problem = passwordProblem(next);
    if (problem) {
      nextErrors.next = problem;
    } else if (next !== confirm) {
      nextErrors.confirm = "تکرار رمز عبور جدید مطابقت ندارد.";
    }
    setErrors(nextErrors);
    setApiError(null);
    setSuccess(null);
    if (Object.keys(nextErrors).length > 0) return;

    setBusy(true);
    const result = await authApi.changePassword(current, next);
    setBusy(false);
    if (!result.ok) {
      setApiError(result.error);
      return;
    }
    setCurrent("");
    setNext("");
    setConfirm("");
    let message = "رمز عبور تغییر کرد.";
    if (result.data.revoked_sessions > 0) {
      message += ` ${toPersianDigits(result.data.revoked_sessions)} نشست دیگر خارج شد.`;
    }
    setSuccess(message);
    toast("رمز عبور تغییر کرد.", "success");
  };

  return (
    <section className="card" aria-labelledby="password-title">
      <div className="card-head">
        <h2 id="password-title">تغییر رمز عبور</h2>
        <p>بعد از تغییر رمز، نشست‌های دیگر حسابت خارج می‌شوند.</p>
      </div>
      <form className="form" onSubmit={handleSubmit} noValidate>
        <div className="form-grid">
          <Field
            label="رمز عبور فعلی"
            type="password"
            revealable
            value={current}
            onChange={(event) => setCurrent(event.target.value)}
            ltr
            autoComplete="current-password"
            error={errors.current}
          />
          <Field
            label="رمز عبور جدید"
            type="password"
            revealable
            value={next}
            onChange={(event) => setNext(event.target.value)}
            ltr
            autoComplete="new-password"
            hint="۸ تا ۱۲۸ کاراکتر."
            error={errors.next}
          />
          <Field
            label="تکرار رمز عبور جدید"
            type="password"
            revealable
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            ltr
            autoComplete="new-password"
            error={errors.confirm}
          />
        </div>
        <ApiErrorNote error={apiError} />
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={disabled}>
            {busy ? (
              <>
                <span className="spinner" aria-hidden="true" />
                در حال تغییر رمز…
              </>
            ) : (
              "تغییر رمز عبور"
            )}
          </button>
          {success ? (
            <span className="inline-success">
              <IconCheck size={17} />
              {success}
            </span>
          ) : null}
        </div>
      </form>
    </section>
  );
}
