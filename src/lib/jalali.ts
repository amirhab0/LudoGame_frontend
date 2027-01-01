import { toPersianDigits } from "./persian";

const JALALI_MONTHS = [
  "فروردین",
  "اردیبهشت",
  "خرداد",
  "تیر",
  "مرداد",
  "شهریور",
  "مهر",
  "آبان",
  "آذر",
  "دی",
  "بهمن",
  "اسفند",
];

const GREGORIAN_MONTH_DAYS_BEFORE = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];

/** Convert a Gregorian date to Jalali (Solar Hijri). Dependency-free, no OS locale. */
export function gregorianToJalali(gy: number, gm: number, gd: number): [number, number, number] {
  const baseYear = gy <= 1600 ? 0 : 979;
  const adjusted = gy - (gy <= 1600 ? 621 : 1600);
  const leapYearBase = gm > 2 ? adjusted + 1 : adjusted;
  let days =
    365 * adjusted +
    Math.floor((leapYearBase + 3) / 4) -
    Math.floor((leapYearBase + 99) / 100) +
    Math.floor((leapYearBase + 399) / 400) -
    80 +
    gd +
    GREGORIAN_MONTH_DAYS_BEFORE[gm - 1];

  let jy = baseYear + 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return [jy, jm, jd];
}

/** Format a JS Date as a Persian Jalali date, e.g. "۱۱ دی ۱۴۰۵". */
export function formatJalali(date: Date = new Date()): string {
  const [jy, jm, jd] = gregorianToJalali(date.getFullYear(), date.getMonth() + 1, date.getDate());
  return `${toPersianDigits(jd)} ${JALALI_MONTHS[jm - 1]} ${toPersianDigits(jy)}`;
}

/** Format a JS Date as Jalali date + time, e.g. "۱۱ دی ۱۴۰۵، ۱۴:۳۰". */
export function formatJalaliDateTime(date: Date): string {
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${formatJalali(date)}، ${toPersianDigits(`${hh}:${mm}`)}`;
}

/** Format an ISO-8601 timestamp as a Jalali date+time string. */
export function isoToJalaliDisplay(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return formatJalaliDateTime(date);
}
