import { toPersianDigits } from "./persian";
import type { ApiError } from "./types";

const FIELD_NAMES: Record<string, string> = {
  username: "نام کاربری",
  display_name: "نام نمایشی",
  email: "ایمیل",
  phone: "شماره موبایل",
  password: "رمز عبور",
  current_password: "رمز عبور فعلی",
  new_password: "رمز عبور جدید",
  identifier: "شناسه",
  code: "کد تأیید",
  channel: "کانال",
  value: "مقدار",
  refresh_token: "توکن تازه‌سازی",
  message: "متن پیام",
  reason: "دلیل گزارش",
  category: "دسته‌بندی",
};

export function rateLimitMessage(secondsLeft?: number): string {
  if (secondsLeft === undefined) {
    return "تعداد درخواست‌ها زیاد است. لطفاً کمی بعد دوباره تلاش کنید.";
  }
  const s = Math.max(0, Math.ceil(secondsLeft));
  if (s <= 0) {
    return "تعداد درخواست‌ها زیاد است. لطفاً دوباره تلاش کنید.";
  }
  return `تعداد درخواست‌ها زیاد است. لطفاً بعد از ${toPersianDigits(s)} ثانیه دوباره تلاش کنید.`;
}

interface RawDetailItem {
  loc?: unknown;
  msg?: unknown;
}

function parseBody(body: unknown): { detail: string; field: string } {
  if (!body || typeof body !== "object" || !("detail" in body)) {
    return { detail: "", field: "" };
  }
  const detail = (body as { detail?: unknown }).detail;
  if (typeof detail === "string") {
    return { detail, field: "" };
  }
  if (Array.isArray(detail)) {
    let firstMsg = "";
    let field = "";
    for (const item of detail) {
      if (!item || typeof item !== "object") continue;
      const raw = item as RawDetailItem;
      if (!firstMsg && typeof raw.msg === "string") firstMsg = raw.msg;
      if (!field && Array.isArray(raw.loc)) {
        let lastString = "";
        for (const part of raw.loc) {
          if (typeof part === "string") lastString = part;
        }
        field = lastString;
      }
      if (firstMsg && field) break;
    }
    return { detail: firstMsg, field };
  }
  return { detail: "", field: "" };
}

type DetailRule = [RegExp, string];

const DETAIL_RULES: DetailRule[] = [
  [/invalid credentials/i, "نام کاربری/ایمیل/شماره یا رمز عبور اشتباه است."],
  [/username already taken/i, "این نام کاربری قبلاً ثبت شده است."],
  [/email already registered/i, "این ایمیل قبلاً ثبت شده است."],
  [/phone already registered/i, "این شماره موبایل قبلاً ثبت شده است."],
  [/username, email, or phone already registered/i, "این نام کاربری، ایمیل یا شماره قبلاً ثبت شده است."],
  [/email is already in use/i, "این ایمیل قبلاً توسط حساب دیگری ثبت شده است."],
  [/phone is already in use/i, "این شماره موبایل قبلاً توسط حساب دیگری ثبت شده است."],
  [
    /username must be 3-30 characters/i,
    "نام کاربری باید ۳ تا ۳۰ کاراکتر باشد، با حرف شروع شود و فقط شامل حروف انگلیسی، اعداد و _ باشد.",
  ],
  [/display_name must be 1-50 characters/i, "نام نمایشی باید ۱ تا ۵۰ کاراکتر باشد."],
  [/invalid email address/i, "ایمیل نامعتبر است."],
  [/invalid phone number/i, "شماره موبایل نامعتبر است. نمونه: +989121234567"],
  [/either email or phone is required/i, "حداقل یکی از ایمیل یا شماره موبایل را وارد کنید."],
  [/contains prohibited language/i, "این مقدار شامل کلمات غیرمجاز است."],
  [/current password is incorrect/i, "رمز عبور فعلی نادرست است."],
  [/new password must be different/i, "رمز عبور جدید باید با رمز عبور فعلی متفاوت باشد."],
  [/password is incorrect/i, "رمز عبور نادرست است."],
  [/invalid or expired reset code/i, "کد بازیابی نامعتبر یا منقضی شده است."],
  [/identifier must be an email address or phone number/i, "شناسه باید ایمیل یا شماره موبایل باشد."],
  [/invalid or expired refresh token|invalid or expired token/i, "نشست شما منقضی شده است. لطفاً دوباره وارد شوید."],
  [/no (email|phone) (address|number) on this account/i, "برای این حساب ایمیل یا شماره موبایلی ثبت نشده است."],
  [/email is already verified|phone is already verified/i, "این مورد قبلاً تأیید شده است."],
  [/new (email|phone) must be different from the current one/i, "مقدار جدید باید با مقدار فعلی متفاوت باشد."],
  [/no verification code requested/i, "ابتدا کد تأیید را درخواست کنید."],
  [/verification code expired/i, "کد تأیید منقضی شده است. لطفاً کد جدید درخواست کنید."],
  [/too many attempts; request a new code/i, "تلاش‌های زیادی انجام شد. لطفاً کد جدید درخواست کنید."],
  [/invalid verification code/i, "کد تأیید نادرست است."],
  [/player not found|friend not found/i, "بازیکن پیدا نشد."],
  [/cannot add a blocked player/i, "امکان ارسال درخواست دوستی وجود ندارد؛ بین شما و این بازیکن مسدودسازی وجود دارد."],
  [/cannot add yourself as a friend/i, "نمی‌توانید خودتان را به عنوان دوست اضافه کنید."],
  [/cannot block yourself/i, "نمی‌توانید خودتان را مسدود کنید."],
  [/cannot mute yourself/i, "نمی‌توانید خودتان را بی‌صدا کنید."],
  [/already friends/i, "این بازیکن از قبل در لیست دوستان شماست."],
  [/request already pending/i, "درخواست دوستی برای این بازیکن قبلاً ارسال شده است."],
  [/friendship already exists/i, "درخواست دوستی بین شما و این بازیکن از قبل وجود دارد."],
  [/no pending friend request found/i, "درخواست دوستی در انتظار تأییدی پیدا نشد."],
  [/not an accepted friendship/i, "این بازیکن در لیست دوستان شما نیست."],
  [/^not blocked$/i, "این بازیکن در لیست مسدودها نیست."],
  [/^not muted$/i, "این بازیکن در لیست بی‌صداها نیست."],
  [/^forbidden$/i, "شما اجازه انجام این کار را ندارید."],
  [/message already reported/i, "این پیام را قبلاً گزارش کرده‌اید."],
  [/only the host can start the game/i, "فقط میزبان اتاق می‌تواند بازی را شروع کند."],
  [/at least 2 players are required/i, "برای شروع بازی حداقل ۲ بازیکن لازم است."],
  [/game is not open for joining/i, "این بازی دیگر برای عضویت باز نیست."],
  [/already in this game/i, "شما از قبل عضو این بازی هستید."],
  [/game is full/i, "ظرفیت این اتاق پر شده است."],
  [/game is not waiting/i, "این بازی دیگر در وضعیت انتظار نیست."],
  [/game not found/i, "اتاق یا بازی پیدا نشد."],
  [/not a player in this game/i, "شما عضو این بازی نیستید."],
  [/could not create lobby/i, "ساخت اتاق ناموفق بود. دوباره تلاش کنید."],
  [/active games must be forfeited, not deleted/i, "بازی فعال را باید تسلیم شوید، نه حذف کنید."],
  [/game has not started yet/i, "بازی هنوز شروع نشده است."],
  [/game already finished/i, "این بازی تمام شده است."],
  [/not your turn/i, "الان نوبت شما نیست."],
  [/illegal move/i, "این حرکت مجاز نیست."],
  [/move pending; use your current roll first/i, "ابتدا حرکت تاس فعلی را انجام دهید."],
  [/die does not match last roll/i, "ابتدا تاس بریزید یا تاس معتبر انتخاب کنید."],
  [/not enough gems/i, "جم کافی ندارید."],
  [/card not in hand/i, "این کارت در دست شما نیست."],
  [/requires a target player/i, "این کارت نیاز به انتخاب یک حریف دارد."],
  [/invalid target player/i, "حریف انتخاب‌شده معتبر نیست."],
  [/cannot target yourself/i, "نمی‌توانید خودتان را هدف قرار دهید."],
  [/requires a target square/i, "این کارت نیاز به انتخاب یک خانه روی صفحه دارد."],
  [/invalid target square/i, "خانه انتخاب‌شده معتبر نیست."],
  [/no pieces to swap/i, "مهره‌ای روی صفحه نداری که جابه‌جا شود."],
  [/opponent has no pieces to swap/i, "این حریف مهره‌ای روی صفحه ندارد که جابه‌جا شود."],
  [/no cards to reroll/i, "کارتی برای تعویض نداری."],
  [/cannot play cards for another player/i, "امکان بازی کارت به‌جای بازیکن دیگر وجود ندارد."],
  [/target player not in this game/i, "بازیکن انتخاب‌شده در این بازی نیست."],
  [/^invalid player$/i, "بازیکن نامعتبر است."],
  [/chat is disabled by the administrator/i, "چت توسط مدیر غیرفعال شده است."],
  [/messaging is blocked/i, "بین شما و این بازیکن مسدودسازی وجود دارد."],
  [/message not found/i, "پیام پیدا نشد."],
  [/only the sender or game host can delete a message/i, "فقط فرستنده پیام یا میزبان بازی می‌تواند این پیام را حذف کند."],
  [/cannot report your own message/i, "نمی‌توانید پیام خودتان را گزارش کنید."],
  [/not your conversation/i, "این گفت‌وگو مربوط به شما نیست."],
  [/message already reported/i, "این پیام را قبلاً گزارش کرده‌اید."],
  [/cannot read another player's messages/i, "امکان مشاهده پیام‌های بازیکن دیگر وجود ندارد."],
  [/cannot send messages as another player|cannot chat as another player/i, "امکان ارسال پیام به‌جای بازیکن دیگر وجود ندارد."],
  [/message cannot be blank/i, "متن پیام نمی‌تواند خالی باشد."],
  [/message too long/i, "پیام خیلی بلند است (حداکثر ۵۰۰ کاراکتر)."],
  [/^invalid message$/i, "متن پیام معتبر نیست."],
  [/receiver_id mismatch/i, "گیرنده پیام معتبر نیست."],
  [/other player not found/i, "بازیکن پیدا نشد."],
  [/feedback message cannot be blank/i, "متن گزارش یا ایده نمی‌تواند خالی باشد."],
  [/feedback message is too long/i, "متن پیام حداکثر می‌تواند ۲۰۰۰ کاراکتر باشد."],
  [/feedback not found/i, "گزارش بازخورد پیدا نشد."],
  [/notification message cannot be blank/i, "متن اعلان نمی‌تواند خالی باشد."],
  [/notification not found/i, "اعلان پیدا نشد."],
  [
    /you are already in another game/i,
    "شما هم‌اکنون در یک بازی یا اتاق دیگر هستید. ابتدا از آن خارج شوید یا به آن بازگردید.",
  ],
  [/player is already in another game/i, "یکی از بازیکنان انتخاب‌شده هم‌اکنون در یک بازی یا اتاق دیگر است."],
  [/player already forfeited/i, "شما قبلاً از این بازی خارج شده‌اید."],
  [/you must include yourself in the game/i, "باید خودتان در بازی حضور داشته باشید."],
  [/too many requests|rate limit/i, "تعداد درخواست‌ها زیاد است. لطفاً کمی بعد دوباره تلاش کنید."],
];

function mapDetail(detail: string): string | null {
  const cleaned = detail.replace(/^value error,\s*/i, "").trim();
  for (const [pattern, message] of DETAIL_RULES) {
    if (pattern.test(cleaned)) return message;
  }
  return null;
}

export function mapHttpError(status: number, body: unknown): ApiError {
  const { detail, field } = parseBody(body);
  const mapped = detail ? mapDetail(detail) : null;
  if (mapped) {
    return { status, message: mapped, code: detail };
  }
  if (status === 422) {
    const fieldName = field ? FIELD_NAMES[field] : undefined;
    return {
      status,
      message: fieldName ? `مقدار «${fieldName}» نامعتبر است.` : "اطلاعات وارد شده نامعتبر است.",
      code: detail,
    };
  }
  switch (status) {
    case 400:
      return { status, message: "درخواست نامعتبر است.", code: detail };
    case 401:
      return { status, message: "برای ادامه باید وارد حساب شوید.", code: detail };
    case 403:
      return { status, message: "دسترسی مجاز نیست.", code: detail };
    case 404:
      return { status, message: "یافت نشد.", code: detail };
    case 409:
      return { status, message: "این مقدار قبلاً ثبت شده است.", code: detail };
    case 429:
      return { status, message: rateLimitMessage(), code: detail };
    case 500:
    case 502:
    case 503:
    case 504:
      return { status, message: "خطای سرور. لطفاً کمی بعد دوباره تلاش کنید.", code: detail };
    default:
      return { status, message: `خطای نامشخص (${toPersianDigits(status)}).`, code: detail };
  }
}

/** True when the backend rejected a chat call because an admin disabled chat. */
export function isChatDisabledError(error: ApiError | null | undefined): boolean {
  if (!error) return false;
  return (
    error.status === 403 &&
    (error.code ?? "").toLowerCase().includes("chat is disabled")
  );
}

export function networkError(aborted: boolean): ApiError {
  return {
    status: 0,
    message: aborted
      ? "زمان اتصال به سرور به پایان رسید. دوباره تلاش کنید."
      : "خطا در ارتباط با سرور. دوباره تلاش کنید.",
  };
}
