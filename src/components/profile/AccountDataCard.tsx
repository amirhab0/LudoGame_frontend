import { useState } from "react";
import { authApi } from "../../lib/api";
import type { ApiError } from "../../lib/types";
import { ApiErrorNote, useCooldown } from "../ApiErrorNote";
import { useToast } from "../Toast";

export function AccountDataCard() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [apiError, setApiError] = useState<ApiError | null>(null);
  const cooldown = useCooldown(apiError);

  const handleExport = async () => {
    if (busy || cooldown > 0) return;
    setBusy(true);
    setApiError(null);
    const result = await authApi.exportAccount();
    setBusy(false);
    if (!result.ok) {
      setApiError(result.error);
      return;
    }
    const blob = new Blob([JSON.stringify(result.data, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "ludo-account-export.json";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("فایل خروجی داده‌ها دانلود شد.", "success");
  };

  return (
    <section className="card" aria-labelledby="export-title">
      <div className="card-head">
        <h2 id="export-title">خروجی داده‌های حساب</h2>
        <p>یک فایل خروجی شامل اطلاعات حساب، بازی‌ها، پیام‌ها و دوستانت دریافت کن.</p>
      </div>
      <ApiErrorNote error={apiError} />
      <div className="form-actions">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => void handleExport()}
          disabled={busy || cooldown > 0}
        >
          {busy ? (
            <>
              <span className="spinner" aria-hidden="true" />
              در حال آماده‌سازی…
            </>
          ) : (
            "دریافت فایل خروجی"
          )}
        </button>
      </div>
    </section>
  );
}
