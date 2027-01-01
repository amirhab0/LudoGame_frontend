import { useState, type FormEvent } from "react";
import { authApi } from "../../lib/api";
import { toLatinDigits, toPersianDigits } from "../../lib/persian";
import { updatePlayer, useSession } from "../../lib/session";
import type { ApiError, Channel } from "../../lib/types";
import {
  isValidEmail,
  isValidIranPhone,
  normalizeEmail,
  normalizeIranPhone,
} from "../../lib/validators";
import { ApiErrorNote, useCooldown } from "../ApiErrorNote";
import { Banner } from "../Banner";
import { Field } from "../Field";
import { IconAlertTriangle, IconMail, IconPhone, IconShieldCheck } from "../Icons";
import { useToast } from "../Toast";

type Mode = "idle" | "verify_current" | "change_value" | "change_code";

function displayValue(channel: Channel, value: string): string {
  return channel === "phone" ? toPersianDigits(value) : value;
}

function ChannelSection({ channel }: { channel: Channel }) {
  const { player } = useSession();
  const toast = useToast();

  const [mode, setMode] = useState<Mode>("idle");
  const [newValue, setNewValue] = useState("");
  const [pendingValue, setPendingValue] = useState("");
  const [code, setCode] = useState("");
  const [valueError, setValueError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<ApiError | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const cooldown = useCooldown(apiError);

  if (!player) return null;

  const label = channel === "email" ? "ایمیل" : "شماره موبایل";
  const value = channel === "email" ? player.email : player.phone;
  const verified = channel === "email" ? player.email_verified : player.phone_verified;
  const disabled = busy || cooldown > 0;

  const resetIdle = () => {
    if (busy) return;
    setMode("idle");
    setNewValue("");
    setPendingValue("");
    setCode("");
    setValueError(null);
    setCodeError(null);
    setApiError(null);
    setInfo(null);
  };

  const startVerify = async () => {
    if (disabled || !value || verified) return;
    setBusy(true);
    setApiError(null);
    const result = await authApi.requestVerification(channel);
    setBusy(false);
    if (!result.ok) {
      setApiError(result.error);
      return;
    }
    setMode("verify_current");
    setCode("");
    setCodeError(null);
    let text = `کد تأیید به ${label} شما ارسال شد. کد ۶ رقمی را وارد کنید.`;
    if (result.data.debug_code) {
      text += ` (کد آزمایشی: ${toPersianDigits(result.data.debug_code)})`;
    }
    setInfo(text);
  };

  const openChange = () => {
    setMode("change_value");
    setNewValue("");
    setPendingValue("");
    setCode("");
    setValueError(null);
    setCodeError(null);
    setApiError(null);
    setInfo(null);
  };

  const submitNewValue = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (disabled) return;

    const raw = newValue.trim();
    if (!raw) {
      setValueError(`${label} جدید را وارد کنید.`);
      return;
    }
    let normalized: string;
    if (channel === "email") {
      normalized = normalizeEmail(raw);
      if (!isValidEmail(normalized)) {
        setValueError("ایمیل نامعتبر است.");
        return;
      }
    } else {
      normalized = normalizeIranPhone(raw);
      if (!isValidIranPhone(normalized)) {
        setValueError("شماره موبایل نامعتبر است. نمونه: +989121234567");
        return;
      }
    }
    if (value && normalized === value) {
      setValueError("مقدار جدید باید با مقدار فعلی متفاوت باشد.");
      return;
    }

    setValueError(null);
    setApiError(null);
    setBusy(true);
    const result = await authApi.requestContactChange(channel, normalized);
    setBusy(false);
    if (!result.ok) {
      setApiError(result.error);
      return;
    }
    setPendingValue(normalized);
    setMode("change_code");
    setCode("");
    setCodeError(null);
    let text = `کد تأیید به ${displayValue(channel, normalized)} ارسال شد. کد ۶ رقمی را وارد کنید.`;
    if (result.data.debug_code) {
      text += ` (کد آزمایشی: ${toPersianDigits(result.data.debug_code)})`;
    }
    setInfo(text);
  };

  const resend = async () => {
    if (disabled) return;
    setBusy(true);
    setApiError(null);
    const result =
      mode === "change_code" && pendingValue
        ? await authApi.requestContactChange(channel, pendingValue)
        : await authApi.requestVerification(channel);
    setBusy(false);
    if (!result.ok) {
      setApiError(result.error);
      return;
    }
    let text = "کد تأیید جدید ارسال شد.";
    if (result.data.debug_code) {
      text += ` (کد آزمایشی: ${toPersianDigits(result.data.debug_code)})`;
    }
    setInfo(text);
    setCode("");
    setCodeError(null);
    toast("کد تأیید جدید ارسال شد.", "success");
  };

  const submitCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (disabled) return;

    const latinCode = toLatinDigits(code).trim();
    if (!/^\d{6}$/.test(latinCode)) {
      setCodeError("کد تأیید باید ۶ رقم باشد.");
      return;
    }
    setCodeError(null);
    setApiError(null);
    setBusy(true);

    if (mode === "verify_current") {
      const result = await authApi.verifyContact(channel, latinCode);
      if (!result.ok) {
        setBusy(false);
        setApiError(result.error);
        return;
      }
      const me = await authApi.me();
      setBusy(false);
      if (me.ok) {
        updatePlayer(me.data);
      } else if (channel === "email") {
        updatePlayer({ ...player, email_verified: result.data.email_verified });
      } else {
        updatePlayer({ ...player, phone_verified: result.data.phone_verified });
      }
      setMode("idle");
      setCode("");
      setInfo(null);
      setApiError(null);
      toast(`${label} با موفقیت تأیید شد.`, "success");
      return;
    }

    if (mode === "change_code") {
      const result = await authApi.verifyContactChange(channel, latinCode);
      setBusy(false);
      if (!result.ok) {
        setApiError(result.error);
        return;
      }
      updatePlayer(result.data);
      setMode("idle");
      setNewValue("");
      setPendingValue("");
      setCode("");
      setValueError(null);
      setCodeError(null);
      setInfo(null);
      setApiError(null);
      toast(`${label} با موفقیت تغییر و تأیید شد.`, "success");
    }
  };

  const codeField = (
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
      error={codeError}
    />
  );

  return (
    <div className="contact-row">
      <div className="contact-head">
        <span className={`contact-icon contact-icon-${channel}`}>
          {channel === "email" ? <IconMail size={20} /> : <IconPhone size={20} />}
        </span>
        <div className="contact-info">
          <span className="contact-label">{label}</span>
          {value ? (
            <span className="contact-value" dir={channel === "phone" ? "ltr" : undefined}>
              {displayValue(channel, value)}
            </span>
          ) : (
            <span className="contact-value contact-empty">ثبت نشده</span>
          )}
        </div>
        <div className="contact-badge-wrap">
          {value ? (
            verified ? (
              <span className="badge badge-success">
                <IconShieldCheck size={15} />
                تأیید شده
              </span>
            ) : (
              <span className="badge badge-warning">
                <IconAlertTriangle size={15} />
                تأیید نشده
              </span>
            )
          ) : (
            <span className="badge badge-neutral">خالی</span>
          )}
        </div>
      </div>

      {mode === "idle" ? (
        <div className="contact-actions">
          {value && !verified ? (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => void startVerify()}
              disabled={disabled}
            >
              <IconShieldCheck size={16} />
              <span>{busy ? "در حال ارسال…" : `تأیید ${label}`}</span>
            </button>
          ) : null}
          <button type="button" className="btn btn-secondary btn-sm" onClick={openChange} disabled={busy}>
            {value ? `تغییر ${label}` : `افزودن ${label}`}
          </button>
        </div>
      ) : null}

      {mode === "verify_current" ? (
        <form className="contact-panel" onSubmit={(event) => void submitCode(event)} noValidate>
          {info ? <Banner variant="info">{info}</Banner> : null}
          {codeField}
          <ApiErrorNote error={apiError} />
          <div className="contact-panel-actions">
            <button type="submit" className="btn btn-primary btn-sm" disabled={disabled}>
              {busy ? "در حال بررسی…" : "تأیید کد"}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void resend()} disabled={disabled}>
              ارسال مجدد کد
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={resetIdle} disabled={busy}>
              انصراف
            </button>
          </div>
        </form>
      ) : null}

      {mode === "change_value" ? (
        <form className="contact-panel" onSubmit={(event) => void submitNewValue(event)} noValidate>
          <Field
            label={`${label} جدید`}
            type={channel === "email" ? "email" : "tel"}
            value={newValue}
            onChange={(event) => setNewValue(event.target.value)}
            placeholder={channel === "email" ? "name@example.com" : "+989121234567"}
            ltr
            autoComplete={channel === "email" ? "email" : "tel"}
            hint={channel === "phone" ? "فرمت بین‌المللی +98؛ مثلاً ۰۹۱۲۱۲۳۴۵۶۷ هم قبول است." : undefined}
            error={valueError}
          />
          <ApiErrorNote error={apiError} />
          <div className="contact-panel-actions">
            <button type="submit" className="btn btn-primary btn-sm" disabled={disabled}>
              {busy ? "در حال ارسال…" : "ارسال کد"}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={resetIdle} disabled={busy}>
              انصراف
            </button>
          </div>
        </form>
      ) : null}

      {mode === "change_code" ? (
        <form className="contact-panel" onSubmit={(event) => void submitCode(event)} noValidate>
          {info ? <Banner variant="info">{info}</Banner> : null}
          {codeField}
          <ApiErrorNote error={apiError} />
          <div className="contact-panel-actions">
            <button type="submit" className="btn btn-primary btn-sm" disabled={disabled}>
              {busy ? "در حال بررسی…" : "تأیید و ذخیره"}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void resend()} disabled={disabled}>
              ارسال مجدد
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setNewValue(pendingValue || newValue);
                setMode("change_value");
                setInfo(null);
                setCode("");
                setCodeError(null);
                setApiError(null);
              }}
              disabled={busy}
            >
              ویرایش مقدار
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={resetIdle} disabled={busy}>
              انصراف
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

export function ContactChannelsCard() {
  return (
    <section className="card" aria-labelledby="contact-title">
      <div className="card-head">
        <h2 id="contact-title">راه‌های ارتباطی</h2>
        <p>ایمیل و شماره موبایل خود را تأیید یا تغییر بده.</p>
      </div>
      <div className="contact-list">
        <ChannelSection channel="email" />
        <ChannelSection channel="phone" />
      </div>
    </section>
  );
}
