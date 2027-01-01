import { toLatinDigits } from "./persian";

export const USERNAME_RE = /^[A-Za-z][A-Za-z0-9_]{2,29}$/;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const IRAN_PHONE_RE = /^\+98\d{10}$/;

export function isValidUsername(value: string): boolean {
  return USERNAME_RE.test(value);
}

export function isValidEmail(value: string): boolean {
  return EMAIL_RE.test(value);
}

export function isValidIranPhone(value: string): boolean {
  return IRAN_PHONE_RE.test(value);
}

/**
 * Normalize an Iranian mobile number to international format (+98912...).
 * Accepts Persian digits, spaces/dashes, 09..., 9..., 0098..., +98..., 98...
 */
export function normalizeIranPhone(raw: string): string {
  let s = toLatinDigits(raw).trim().replace(/[\s\-().]/g, "");
  if (s.startsWith("00")) s = "+" + s.slice(2);
  if (s.startsWith("+980")) s = "+98" + s.slice(4);
  if (s.startsWith("+98")) return s;
  if (s.startsWith("98") && s.length === 12) return "+" + s;
  if (s.startsWith("09") && s.length === 11) return "+98" + s.slice(1);
  if (s.startsWith("9") && s.length === 10) return "+98" + s;
  return s;
}

/** Build the identifier sent to POST /auth/login (username, email or phone). */
export function loginIdentifier(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.includes("@")) return toLatinDigits(trimmed).toLowerCase();
  const latin = toLatinDigits(trimmed);
  if (/^[+\d][\d\s\-().]*$/.test(latin)) {
    const phone = normalizeIranPhone(latin);
    if (isValidIranPhone(phone)) return phone;
  }
  return latin.toLowerCase();
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function passwordProblem(password: string): string | null {
  if (password.length < 8 || password.length > 128) {
    return "رمز عبور باید بین ۸ تا ۱۲۸ کاراکتر باشد.";
  }
  return null;
}
