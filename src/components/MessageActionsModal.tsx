import { useEffect, useState, type FormEvent } from "react";
import { ApiErrorNote } from "./ApiErrorNote";
import { Modal } from "./Modal";
import { useToast } from "./Toast";
import type { ApiError, ApiResult } from "../lib/types";

export interface MessageActionTarget {
  messageId: number;
  messageType: "game_chat" | "direct_message";
  isOwn: boolean;
  canDelete: boolean;
  preview?: string;
}

type Step = "menu" | "report" | "confirm_delete";

export function MessageActionsModal({
  target,
  onClose,
  onDeleteMessage,
  onReportMessage,
}: {
  target: MessageActionTarget | null;
  onClose: () => void;
  onDeleteMessage: (target: MessageActionTarget) => Promise<ApiResult<unknown>>;
  onReportMessage: (target: MessageActionTarget, reason: string) => Promise<ApiResult<unknown>>;
}) {
  const toast = useToast();
  const [step, setStep] = useState<Step>("menu");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<ApiError | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const targetKey = target ? `${target.messageType}:${target.messageId}` : "";
  useEffect(() => {
    setStep("menu");
    setReason("");
    setError(null);
    setFieldError(null);
    setBusy(false);
  }, [targetKey]);

  if (!target) return null;

  const close = () => {
    if (busy) return;
    onClose();
  };

  const handleReport = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const clean = reason.trim();
    if (!clean) {
      setFieldError("دلیل گزارش را بنویس.");
      return;
    }
    if (clean.length > 500) {
      setFieldError("دلیل گزارش حداکثر ۵۰۰ کاراکتر باشد.");
      return;
    }
    setFieldError(null);
    setError(null);
    setBusy(true);
    const res = await onReportMessage(target, clean);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    toast("پیام گزارش شد.", "success");
    onClose();
  };

  const handleDelete = async () => {
    if (busy) return;
    setError(null);
    setBusy(true);
    const res = await onDeleteMessage(target);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    toast("پیام حذف شد.", "success");
    onClose();
  };

  const title =
    step === "report" ? "گزارش پیام" : step === "confirm_delete" ? "حذف پیام" : "گزینه‌های پیام";

  let footer = null;
  if (step === "report") {
    footer = (
      <>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            setStep("menu");
            setError(null);
            setFieldError(null);
          }}
          disabled={busy}
        >
          بازگشت
        </button>
        <button type="submit" form="report-message-form" className="btn btn-primary" disabled={busy}>
          {busy ? (
            <>
              <span className="spinner" aria-hidden="true" />
              در حال ارسال…
            </>
          ) : (
            "ارسال گزارش"
          )}
        </button>
      </>
    );
  } else if (step === "confirm_delete") {
    footer = (
      <>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            setStep("menu");
            setError(null);
          }}
          disabled={busy}
        >
          انصراف
        </button>
        <button type="button" className="btn btn-danger" onClick={() => void handleDelete()} disabled={busy}>
          {busy ? (
            <>
              <span className="spinner" aria-hidden="true" />
              در حال حذف…
            </>
          ) : (
            "حذف پیام"
          )}
        </button>
      </>
    );
  } else {
    footer = (
      <button type="button" className="btn btn-secondary" onClick={close} disabled={busy}>
        بستن
      </button>
    );
  }

  return (
    <Modal open title={title} onClose={close} footer={footer}>
      {target.preview ? <p className="msg-action-preview">{target.preview}</p> : null}

      {step === "menu" ? (
        <div className="msg-action-list">
          {!target.isOwn ? (
            <button
              type="button"
              className="btn btn-secondary btn-block"
              onClick={() => {
                setStep("report");
                setError(null);
              }}
              disabled={busy}
            >
              گزارش پیام
            </button>
          ) : null}
          {target.canDelete ? (
            <button
              type="button"
              className="btn btn-danger-soft btn-block"
              onClick={() => {
                setStep("confirm_delete");
                setError(null);
              }}
              disabled={busy}
            >
              حذف پیام
            </button>
          ) : null}
          {target.isOwn && !target.canDelete ? (
            <p className="modal-hint">امکان حذف این پیام وجود ندارد.</p>
          ) : null}
        </div>
      ) : null}

      {step === "report" ? (
        <form id="report-message-form" className="form" onSubmit={(event) => void handleReport(event)} noValidate>
          <p className="modal-hint">دلیل گزارش پیام را بنویس تا برای بررسی به مدیر ارسال شود.</p>
          <div className="field">
            <label className="field-label" htmlFor="report-reason">
              دلیل گزارش
            </label>
            <textarea
              id="report-reason"
              className="input report-textarea"
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
                setFieldError(null);
              }}
              maxLength={500}
              rows={3}
              placeholder="مثلاً: توهین یا پیام نامناسب"
            />
            {fieldError ? <p className="field-error">{fieldError}</p> : null}
          </div>
          <ApiErrorNote error={error} />
        </form>
      ) : null}

      {step === "confirm_delete" ? (
        <div className="form">
          <p>این پیام برای همه حذف می‌شود. مطمئنی؟</p>
          <ApiErrorNote error={error} />
        </div>
      ) : null}
    </Modal>
  );
}
