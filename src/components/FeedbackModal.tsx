import { useEffect, useState, type FormEvent } from "react";
import { feedbackApi } from "../lib/api";
import { toPersianDigits } from "../lib/persian";
import type { ApiError, FeedbackCategory } from "../lib/types";
import { ApiErrorNote, useCooldown } from "./ApiErrorNote";
import { Modal } from "./Modal";
import { useToast } from "./Toast";

const MAX_FEEDBACK_LENGTH = 2000;

export function FeedbackModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const toast = useToast();
  const [category, setCategory] = useState<FeedbackCategory>("bug");
  const [message, setMessage] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const cooldown = useCooldown(error);

  useEffect(() => {
    if (!open) return;
    setCategory("bug");
    setMessage("");
    setFieldError(null);
    setError(null);
    setBusy(false);
  }, [open]);

  const close = () => {
    if (busy) return;
    onClose();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || cooldown > 0) return;
    const clean = message.trim();
    if (!clean) {
      setFieldError(category === "bug" ? "شرح مشکل را بنویس." : "شرح ایده‌ات را بنویس.");
      return;
    }
    if (clean.length > MAX_FEEDBACK_LENGTH) {
      setFieldError("متن پیام حداکثر ۲۰۰۰ کاراکتر باشد.");
      return;
    }
    setFieldError(null);
    setError(null);
    setBusy(true);
    const res = await feedbackApi.submit(category, clean);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    toast(
      category === "bug" ? "گزارش خطا ارسال شد. ممنون از کمکت!" : "ایده‌ات ثبت شد. ممنون از پیشنهادت!",
      "success",
    );
    onClose();
  };

  return (
    <Modal
      open={open}
      title="گزارش خطا / ارائه ایده"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={close} disabled={busy}>
            انصراف
          </button>
          <button
            type="submit"
            form="feedback-form"
            className="btn btn-primary"
            disabled={busy || cooldown > 0}
          >
            {busy ? (
              <>
                <span className="spinner" aria-hidden="true" />
                در حال ارسال…
              </>
            ) : (
              "ارسال پیام"
            )}
          </button>
        </>
      }
    >
      <form
        id="feedback-form"
        className="form"
        onSubmit={(event) => void handleSubmit(event)}
        noValidate
      >
        <p className="modal-hint">
          اگر مشکلی در بازی دیدی یا ایده‌ای برای بهتر شدنش داری، همین‌جا برای ما بنویس.
        </p>
        <div className="modal-field">
          <span className="modal-label">نوع پیام</span>
          <div className="modal-choice-group" role="group" aria-label="نوع پیام">
            <button
              type="button"
              className={`choice-btn ${category === "bug" ? "is-active" : ""}`}
              aria-pressed={category === "bug"}
              onClick={() => {
                setCategory("bug");
                setFieldError(null);
              }}
            >
              گزارش خطا
            </button>
            <button
              type="button"
              className={`choice-btn ${category === "idea" ? "is-active" : ""}`}
              aria-pressed={category === "idea"}
              onClick={() => {
                setCategory("idea");
                setFieldError(null);
              }}
            >
              ارائه ایده
            </button>
          </div>
        </div>
        <div className={`field ${fieldError ? "has-error" : ""}`}>
          <label className="field-label" htmlFor="feedback-message">
            {category === "bug" ? "شرح مشکل" : "شرح ایده"}
          </label>
          <textarea
            id="feedback-message"
            className="input feedback-textarea"
            value={message}
            onChange={(event) => {
              setMessage(event.target.value);
              setFieldError(null);
              if (error && error.status !== 429) setError(null);
            }}
            rows={4}
            maxLength={MAX_FEEDBACK_LENGTH}
            placeholder={
              category === "bug"
                ? "مثلاً: وقتی روی کارت دیوار بتنی می‌زنم، صفحه انتخاب خانه باز نمی‌شود…"
                : "مثلاً: یک حالت بازی تیمی یا جدول امتیاز هفتگی اضافه شود…"
            }
            aria-invalid={fieldError ? true : undefined}
          />
          <div className="feedback-meta">
            {fieldError ? (
              <p className="field-error">{fieldError}</p>
            ) : (
              <span className="field-hint">هرچه دقیق‌تر بنویسی، سریع‌تر قابل بررسی است.</span>
            )}
            <span className="field-hint feedback-count">
              {toPersianDigits(message.length)} از {toPersianDigits(MAX_FEEDBACK_LENGTH)}
            </span>
          </div>
        </div>
        <ApiErrorNote error={error} />
      </form>
    </Modal>
  );
}
