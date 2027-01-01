const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_INDIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/** Show Latin digits as Persian digits for display. */
export function toPersianDigits(value: string | number): string {
  return String(value).replace(/[0-9]/g, (digit) => PERSIAN_DIGITS[Number(digit)]);
}

/** Parse Persian/Arabic or Latin digits back to Latin digits for inputs/APIs. */
export function toLatinDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (char) => String(PERSIAN_DIGITS.indexOf(char)))
    .replace(/[٠-٩]/g, (char) => String(ARABIC_INDIC_DIGITS.indexOf(char)));
}

/** Format a number with thousands separators and Persian digits. */
export function formatNumber(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return toPersianDigits(safe.toLocaleString("en-US"));
}
