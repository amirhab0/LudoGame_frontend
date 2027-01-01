import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { gamesApi } from "../lib/api";
import { toPersianDigits } from "../lib/persian";
import type { ApiError } from "../lib/types";
import { ApiErrorNote, useCooldown } from "./ApiErrorNote";
import { Modal } from "./Modal";
import { useToast } from "./Toast";

export function QuickMatchModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const cooldown = useCooldown(error);

  useEffect(() => {
    if (open) {
      setError(null);
      setBusy(false);
    }
  }, [open]);

  const disabled = busy || cooldown > 0;

  const close = () => {
    if (busy) return;
    onClose();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (disabled) return;
    setBusy(true);
    setError(null);
    const res = await gamesApi.quickMatch(maxPlayers);
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onClose();
    if (res.data.auto_started) {
      toast("بازی شروع شد!", "success");
      navigate(`/game/${encodeURIComponent(res.data.game_id)}`);
    } else {
      toast("در انتظار بازیکنان…", "info");
      navigate(`/lobby/${encodeURIComponent(res.data.game_id)}`);
    }
  };

  return (
    <Modal
      open={open}
      title="بازی سریع با بازیکن تصادفی"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={close} disabled={busy}>
            انصراف
          </button>
          <button type="submit" form="quick-match-form" className="btn btn-primary" disabled={disabled}>
            {busy ? (
              <>
                <span className="spinner" aria-hidden="true" />
                در حال جست‌وجو…
              </>
            ) : (
              "پیدا کردن بازی"
            )}
          </button>
        </>
      }
    >
      <form id="quick-match-form" className="form" onSubmit={(event) => void handleSubmit(event)} noValidate>
        <p className="modal-hint">
          به اولین اتاق عمومی در انتظار بازیکن با این تعداد بازیکن می‌پیوندی؛ اگر اتاقی نباشد، یک اتاق
          جدید ساخته می‌شود تا بازیکنان تصادفی دیگر به آن بپیوندند.
        </p>
        <div className="modal-field">
          <span className="modal-label">تعداد بازیکنان</span>
          <div className="modal-choice-group" role="group" aria-label="تعداد بازیکنان">
            {[2, 3, 4].map((count) => (
              <button
                key={count}
                type="button"
                className={`choice-btn ${maxPlayers === count ? "is-active" : ""}`}
                aria-pressed={maxPlayers === count}
                onClick={() => setMaxPlayers(count)}
              >
                {toPersianDigits(count)} بازیکن
              </button>
            ))}
          </div>
          <p className="modal-hint">با پر شدن اتاق، بازی به‌صورت خودکار شروع می‌شود.</p>
        </div>
        <ApiErrorNote error={error} />
        {error?.status === 409 ? (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              onClose();
              navigate("/lobbies");
            }}
          >
            مشاهده بازی‌های من
          </button>
        ) : null}
      </form>
    </Modal>
  );
}
