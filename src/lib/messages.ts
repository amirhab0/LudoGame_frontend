import { formatJalali } from "./jalali";
import { toPersianDigits } from "./persian";

export interface IdentifiedMessage {
  id: number;
  timestamp: string | null;
}

/** Merge two message lists by id (later wins), sorted chronologically then by id. */
export function mergeMessages<T extends IdentifiedMessage>(existing: T[], incoming: T[]): T[] {
  if (incoming.length === 0) return existing;
  const map = new Map<number, T>();
  for (const item of existing) map.set(item.id, item);
  for (const item of incoming) {
    if (item && Number.isFinite(item.id)) map.set(item.id, item);
  }
  return Array.from(map.values()).sort((a, b) => {
    const ta = a.timestamp ? Date.parse(a.timestamp) : 0;
    const tb = b.timestamp ? Date.parse(b.timestamp) : 0;
    const sa = Number.isFinite(ta) ? ta : 0;
    const sb = Number.isFinite(tb) ? tb : 0;
    if (sa !== sb) return sa - sb;
    return a.id - b.id;
  });
}

/** Clock label for a message bubble, e.g. "۱۴:۳۰". */
export function formatMessageClock(timestamp: string | null | undefined): string {
  if (!timestamp) return "";
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "";
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return toPersianDigits(`${hh}:${mm}`);
}

/** Conversation-list label: clock for today, Jalali date otherwise. */
export function formatConversationTime(timestamp: string | null | undefined): string {
  if (!timestamp) return "";
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  return sameDay ? formatMessageClock(timestamp) : formatJalali(date);
}

export function contactDisplayName(
  displayName?: string | null,
  username?: string | null,
): string {
  const dn = (displayName ?? "").trim();
  if (dn) return dn;
  const un = (username ?? "").trim();
  return un || "بازیکن";
}
