/* Custom date and time formatting utilities standardized on Asia/Phnom_Penh (UTC+7). */

const DEFAULT_TIMEZONE = "Asia/Phnom_Penh";
const EMPTY_PLACEHOLDER = "- - -";

function parseSafeDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/* Format ISO timestamp to "DD/MM/YYYY, h:mm AM/PM" in Cambodia time. */
export function dateTimeFormat(
  timestamp: string | Date | null | undefined,
  timeZone: string = DEFAULT_TIMEZONE
): string {
  const date = parseSafeDate(timestamp);
  if (!date) return EMPTY_PLACEHOLDER;

  return date
    .toLocaleString("en-GB", {
      timeZone,
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    })
    .replace(/\b(am|pm)\b/i, (m) => m.toUpperCase());
}

/* Format date string (ISO or YYYY-MM-DD) to "DD-MM-YYYY". */
export function formatDate(
  dateStr: string | Date | null | undefined,
  timeZone: string = DEFAULT_TIMEZONE
): string {
  if (!dateStr) return EMPTY_PLACEHOLDER;
  const normalized =
    typeof dateStr === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
      ? `${dateStr}T00:00:00Z`
      : dateStr;
  const date = parseSafeDate(normalized);
  if (!date) return EMPTY_PLACEHOLDER;

  const zoned = new Date(date.toLocaleString("en-US", { timeZone }));
  const day = String(zoned.getDate()).padStart(2, "0");
  const month = String(zoned.getMonth() + 1).padStart(2, "0");
  const year = zoned.getFullYear();
  return `${day}-${month}-${year}`;
}

/* Format "HH:mm" time string to "h:mm AM/PM". */
export function formatTime(
  time: string | null | undefined,
  timeZone: string = DEFAULT_TIMEZONE
): string {
  if (!time) return EMPTY_PLACEHOLDER;
  const [hour, minute = "00"] = time.split(":");
  const h = Number(hour);
  const m = Number(minute);
  if (Number.isNaN(h) || Number.isNaN(m)) return EMPTY_PLACEHOLDER;

  const date = new Date();
  date.setHours(h, m, 0, 0);

  return date
    .toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone,
    })
    .replace(/\b(am|pm)\b/i, (match) => match.toUpperCase());
}

/* Format timestamp to short localized date "MM/DD/YYYY". */
export function dateFormatLocal(
  timestamp: string | Date | null | undefined,
  timeZone: string = DEFAULT_TIMEZONE
): string {
  const date = parseSafeDate(timestamp);
  if (!date) return EMPTY_PLACEHOLDER;

  return date.toLocaleDateString("en-US", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/* Format timestamp to "Dec 1" style short day + month label. */
export function formatDayMonth(
  timestamp: string | Date | null | undefined,
  timeZone: string = DEFAULT_TIMEZONE
): string {
  const date = parseSafeDate(timestamp);
  if (!date) return "—";

  return date.toLocaleDateString("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
  });
}

/* Format relative time like "Just now", "5m ago", "2h ago", or fallback to formatDayMonth. */
export function formatRelativeTime(timestamp: string | Date | null | undefined): string {
  const date = parseSafeDate(timestamp);
  if (!date) return EMPTY_PLACEHOLDER;

  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSeconds < 60) return "Just now";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return formatDayMonth(date);
}

/* Return YYYY-MM-DD in local time (prevents UTC shift from toISOString). */
export function getTodayLocalDateString(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
