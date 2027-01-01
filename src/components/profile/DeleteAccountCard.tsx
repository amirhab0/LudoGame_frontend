import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { authApi } from "../../lib/api";
import { clearSession } from "../../lib/session";
import type { ApiError } from "../../lib/types";
import { ApiErrorNote, useCooldown } from "../ApiErrorNote";
import { Field } from "../Field";
import { Modal } from "../Modal";
import { useToast } from "../Toast";

export function DeleteAccountCard() {
  const navigate = useNavigate();
  const toast = useToast();

  const [password, setPassword] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const cooldown = useCooldown(apiError);
  const disabled = busy || cooldown > 0;

  const handleRequestDelete = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (disabled) return;
    if (!password) {
      setFieldError("برای تأیید حذف، رمز عبور خود را وارد کنید.");
      return;
    }
    setFieldError(null);
    setApiError(null);
    setConfirmOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (busy) return;
    setBusy(true);
    const result = await authApi.deleteAccount(password);
    setBusy(false);
    setConfirmOpen(false);
    if (!result.ok) {
      setApiError(result.error);
      return;
    }
    clearSession();
    toast("حساب کاربری حذف شد.", "info");
    navigate("/login", { replace: true });
  };

  return (
    <section className="card card-danger" aria-labelledby="delete-title">
      <div className="card-head">
        <h2 id="delete-title" className="text-danger">
          حذف حساب کاربری
        </h2>
        <p>
          با حذف حساب، تمام بازی‌ها، پیام‌ها، دوستان و اطلاعات شما برای همیشه پاک می‌شود. این کار قابل بازگشت
          نیست.
        </p>
      </div>
      <form className="form" onSubmit={handleRequestDelete} noValidate>
        <Field
          label="رمز عبور برای تأیید حذف"
          type="password"
          revealable
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          ltr
          autoComplete="current-password"
          error={fieldError}
        />
        <ApiErrorNote error={apiError} />
        <div className="form-actions">
          <button type="submit" className="btn btn-danger" disabled={disabled}>
            حذف حساب کاربری
          </button>
        </div>
      </form>

      <Modal
        open={confirmOpen}
        title="حذف قطعی حساب کاربری؟"
        onClose={() => {
          if (!busy) setConfirmOpen(false);
        }}
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setConfirmOpen(false)}
              disabled={busy}
            >
              انصراف
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => void handleConfirmDelete()}
              disabled={busy}
            >
              {busy ? (
                <>
                  <span className="spinner" aria-hidden="true" />
                  در حال حذف…
                </>
              ) : (
                "بله، حساب حذف شود"
              )}
            </button>
          </>
        }
      >
        <p>
          این عمل قابل بازگشت نیست و تمام بازی‌ها، پیام‌ها، دوستان و اطلاعات حساب شما برای همیشه پاک می‌شود.
        </p>
      </Modal>
    </section>
  );
}
