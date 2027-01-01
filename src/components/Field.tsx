import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { IconEye, IconEyeOff } from "./Icons";

interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "dir"> {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  /** Force LTR text direction for username/email/phone/code values. */
  ltr?: boolean;
  /** Render a show/hide password toggle. */
  revealable?: boolean;
}

export function Field({
  label,
  hint,
  error,
  ltr = false,
  revealable = false,
  type = "text",
  id,
  className,
  ...rest
}: FieldProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const [revealed, setRevealed] = useState(false);
  const isPassword = type === "password";
  const inputType = isPassword && revealable ? (revealed ? "text" : "password") : type;

  return (
    <div className={`field ${error ? "has-error" : ""} ${className ?? ""}`}>
      <label className="field-label" htmlFor={fieldId}>
        {label}
      </label>
      <div className={`field-control ${isPassword && revealable ? "with-reveal" : ""}`}>
        <input
          id={fieldId}
          className={`input ${ltr ? "input-ltr" : ""}`}
          type={inputType}
          dir={ltr ? "ltr" : undefined}
          aria-invalid={error ? true : undefined}
          {...rest}
        />
        {isPassword && revealable ? (
          <button
            type="button"
            className="field-reveal"
            onClick={() => setRevealed((value) => !value)}
            aria-label={revealed ? "پنهان کردن رمز" : "نمایش رمز"}
            title={revealed ? "پنهان کردن رمز" : "نمایش رمز"}
          >
            {revealed ? <IconEyeOff size={19} /> : <IconEye size={19} />}
          </button>
        ) : null}
      </div>
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="field-hint">{hint}</p>
      ) : null}
    </div>
  );
}
