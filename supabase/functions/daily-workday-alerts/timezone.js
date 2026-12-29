export const DEFAULT_TIMEZONE = "America/Argentina/Buenos_Aires";

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function resolveValidTimezone(timezone) {
  const candidate = String(timezone || "").trim() || DEFAULT_TIMEZONE;
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: candidate }).format(new Date(0));
    return candidate;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

function parseIsoDate(dateIso) {
  const match = ISO_DATE_RE.exec(String(dateIso ?? "").trim());
  if (!match) {
    throw new Error(`Invalid ISO date: ${String(dateIso ?? "")}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date: ${String(dateIso ?? "")}`);
  }
  return { year, month, day };
}

/**
 * Returns the offset in milliseconds (local wall clock as UTC - instant UTC)
 * for `date` in `timezone` (e.g. -10800000 for America/Argentina/Buenos_Aires).
 */
export function getTimeZoneOffsetMs(date, timezone = DEFAULT_TIMEZONE) {
  const instant = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(instant.getTime())) {
    throw new Error("Invalid date passed to getTimeZoneOffsetMs");
  }
  const safeTz = resolveValidTimezone(timezone);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: safeTz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);

  const byType = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const rawHour = Number(byType.hour);
  const hour = rawHour === 24 ? 0 : rawHour;
  const asUtcMs = Date.UTC(
    Number(byType.year),
    Number(byType.month) - 1,
    Number(byType.day),
    hour,
    Number(byType.minute),
    Number(byType.second),
    0
  );
  const wholeSecondsMs = instant.getTime() - instant.getUTCMilliseconds();
  return asUtcMs - wholeSecondsMs;
}

/**
 * Converts local midnight (00:00:00) of `dateIso` in `timezone` to an exact UTC ISO string
 * using two-pass Intl offset resolution (safe across DST transitions).
 */
export function zonedMidnightToUtcIso(dateIso, timezone = DEFAULT_TIMEZONE) {
  const { year, month, day } = parseIsoDate(dateIso);
  const safeTz = resolveValidTimezone(timezone);
  const utcGuess = Date.UTC(year, month - 1, day, 0, 0, 0, 0);
  const offset1 = getTimeZoneOffsetMs(new Date(utcGuess), safeTz);
  const pass1 = utcGuess - offset1;
  const offset2 = getTimeZoneOffsetMs(new Date(pass1), safeTz);
  return new Date(utcGuess - offset2).toISOString();
}

export function nextCalendarDate(dateIso) {
  const { year, month, day } = parseIsoDate(dateIso);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  const y = String(next.getUTCFullYear()).padStart(4, "0");
  const m = String(next.getUTCMonth() + 1).padStart(2, "0");
  const d = String(next.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function localDateISO(timezone = DEFAULT_TIMEZONE, date = new Date()) {
  const instant = date instanceof Date ? date : new Date(date);
  let parts;
  try {
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone || DEFAULT_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(instant);
  } catch {
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: DEFAULT_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(instant);
  }
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

export function localDayUtcBounds(dateIso, timezone = DEFAULT_TIMEZONE) {
  let safeTz = timezone || DEFAULT_TIMEZONE;
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: safeTz }).format(new Date(0));
  } catch {
    safeTz = DEFAULT_TIMEZONE;
  }
  const startUtcIso = zonedMidnightToUtcIso(dateIso, safeTz);
  const endUtcIso = zonedMidnightToUtcIso(nextCalendarDate(dateIso), safeTz);
  return { startUtcIso, endUtcIso };
}
