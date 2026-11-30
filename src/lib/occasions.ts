/**
 * Occasion decorations: Christmas, Ghana's national days, Eid, Easter and other days people celebrate.
 * "auto" follows this calendar; administrators can also force one occasion or switch them off
 * (Administration → Appearance). Pure functions so they can be unit-tested.
 */
export const OCCASION_KEYS = [
  "christmas",
  "new_year",
  "independence",
  "republic_day",
  "founders_day",
  "nkrumah_day",
  "farmers_day",
  "easter",
  "eid_al_fitr",
  "eid_al_adha",
  "valentines",
  "mothers_day",
  "fathers_day",
  "womens_day",
  "childrens_day",
] as const;
export type OccasionKey = (typeof OCCASION_KEYS)[number];
export type OccasionMode = "auto" | "off" | OccasionKey;
export type OccasionSetting = { mode: OccasionMode; message: string | null };

export type Decoration = "santa_hat" | "party_hat" | "flag" | "crescent" | "heart" | "egg" | "wheat" | "flower" | "balloon" | "tie";
export type Effect = "snow" | "confetti" | "hearts" | "stars" | "petals" | "leaves" | "none";

export type Occasion = {
  key: OccasionKey;
  name: string;
  greeting: string;
  decoration: Decoration;
  effect: Effect;
  /** Inclusive [start, end] local dates for a given year. */
  window: (year: number) => [Date, Date][];
};

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day);
const addDays = (date: Date, n: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);

/** nth weekday (0 = Sunday) of a month, e.g. 2nd Sunday of May. */
export function nthWeekday(year: number, month: number, weekday: number, n: number): Date {
  const first = d(year, month, 1);
  const offset = (weekday - first.getDay() + 7) % 7;
  return d(year, month, 1 + offset + (n - 1) * 7);
}

/** Western Easter Sunday (anonymous Gregorian algorithm). */
export function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const dd = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - dd - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return d(year, month, day);
}

// Eid dates follow the moon sighting; these are the expected dates (Ghana usually confirms a day before).
const EID_AL_FITR: Record<number, [number, number]> = { 2026: [3, 20], 2027: [3, 10], 2028: [2, 27], 2029: [2, 15], 2030: [2, 5] };
const EID_AL_ADHA: Record<number, [number, number]> = { 2026: [5, 27], 2027: [5, 17], 2028: [5, 5], 2029: [4, 24], 2030: [4, 13] };
const around = (date: Date, before: number, after: number): [Date, Date] => [addDays(date, -before), addDays(date, after)];
const lunar = (table: Record<number, [number, number]>) => (year: number): [Date, Date][] =>
  table[year] ? [around(d(year, table[year][0], table[year][1]), 1, 2)] : [];

/** Listed in priority order: earlier entries win when windows overlap. */
export const OCCASIONS: Occasion[] = [
  { key: "farmers_day", name: "Farmers' Day", greeting: "Happy Farmers' Day! Thank you to every farmer and fisher.", decoration: "wheat", effect: "leaves",
    window: (y) => [around(nthWeekday(y, 12, 5, 1), 1, 0)] },
  { key: "independence", name: "Independence Day", greeting: "Happy Independence Day, Ghana! 🇬🇭", decoration: "flag", effect: "confetti",
    window: (y) => [[d(y, 3, 1), d(y, 3, 7)]] },
  { key: "womens_day", name: "International Women's Day", greeting: "Happy Women's Day to every woman building our communities.", decoration: "flower", effect: "petals",
    window: (y) => [[d(y, 3, 8), d(y, 3, 8)]] },
  { key: "eid_al_fitr", name: "Eid al-Fitr", greeting: "Eid Mubarak! Peace and blessings to you and your family.", decoration: "crescent", effect: "stars",
    window: lunar(EID_AL_FITR) },
  { key: "eid_al_adha", name: "Eid al-Adha", greeting: "Eid al-Adha Mubarak! Blessings to you and your family.", decoration: "crescent", effect: "stars",
    window: lunar(EID_AL_ADHA) },
  { key: "easter", name: "Easter", greeting: "Happy Easter! Wishing you peace and joy.", decoration: "egg", effect: "petals",
    window: (y) => [around(easterSunday(y), 2, 1)] },
  { key: "republic_day", name: "Republic Day", greeting: "Happy Republic Day, Ghana!", decoration: "flag", effect: "confetti",
    window: (y) => [[d(y, 7, 1), d(y, 7, 1)]] },
  { key: "founders_day", name: "Founders' Day", greeting: "Happy Founders' Day! Honouring those who built Ghana.", decoration: "flag", effect: "none",
    window: (y) => [[d(y, 8, 4), d(y, 8, 4)]] },
  { key: "nkrumah_day", name: "Kwame Nkrumah Memorial Day", greeting: "Remembering Osagyefo Dr Kwame Nkrumah.", decoration: "flag", effect: "none",
    window: (y) => [[d(y, 9, 21), d(y, 9, 21)]] },
  { key: "valentines", name: "Valentine's Day", greeting: "Happy Valentine's Day! Share some love today.", decoration: "heart", effect: "hearts",
    window: (y) => [[d(y, 2, 12), d(y, 2, 14)]] },
  { key: "mothers_day", name: "Mother's Day", greeting: "Happy Mother's Day to every mother and grandmother!", decoration: "heart", effect: "hearts",
    window: (y) => [around(nthWeekday(y, 5, 0, 2), 2, 0)] },
  { key: "fathers_day", name: "Father's Day", greeting: "Happy Father's Day to every father and grandfather!", decoration: "tie", effect: "none",
    window: (y) => [around(nthWeekday(y, 6, 0, 3), 2, 0)] },
  { key: "childrens_day", name: "Children's Day", greeting: "Happy Children's Day! Every child deserves a bright future.", decoration: "balloon", effect: "confetti",
    window: (y) => [[d(y, 6, 1), d(y, 6, 1)]] },
  { key: "new_year", name: "New Year", greeting: "Happy New Year! Afehyia pa! 🎉", decoration: "party_hat", effect: "confetti",
    window: (y) => [[d(y, 1, 1), d(y, 1, 3)], [d(y, 12, 30), d(y, 12, 31)]] },
  { key: "christmas", name: "Christmas", greeting: "Merry Christmas from BridgeConnect! 🎄", decoration: "santa_hat", effect: "snow",
    window: (y) => [[d(y, 12, 1), d(y, 12, 29)]] },
];

export const OCCASION_BY_KEY = Object.fromEntries(OCCASIONS.map((o) => [o.key, o])) as Record<OccasionKey, Occasion>;

export function isOccasionKey(value: unknown): value is OccasionKey {
  return typeof value === "string" && (OCCASION_KEYS as readonly string[]).includes(value);
}

export function parseOccasionSetting(value: unknown): OccasionSetting {
  const v = (value && typeof value === "object" ? value : {}) as { mode?: unknown; message?: unknown };
  const mode: OccasionMode = v.mode === "off" || v.mode === "auto" || isOccasionKey(v.mode) ? (v.mode as OccasionMode) : "auto";
  const message = typeof v.message === "string" && v.message.trim() ? v.message.trim().slice(0, 120) : null;
  return { mode, message };
}

const dayOnly = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** The occasion running on a date by the calendar, if any. */
export function occasionOn(date: Date): Occasion | null {
  const t = dayOnly(date);
  for (const o of OCCASIONS) {
    if (o.window(date.getFullYear()).some(([s, e]) => t >= dayOnly(s) && t <= dayOnly(e))) return o;
  }
  return null;
}

/** Which occasion to show, given the admin setting. */
export function activeOccasion(setting: OccasionSetting, now: Date): Occasion | null {
  if (setting.mode === "off") return null;
  if (setting.mode === "auto") return occasionOn(now);
  return OCCASION_BY_KEY[setting.mode] ?? null;
}

/** Next date each occasion starts (for the admin calendar preview). */
export function upcomingOccasions(now: Date, count = 6): { occasion: Occasion; start: Date; end: Date }[] {
  const out: { occasion: Occasion; start: Date; end: Date }[] = [];
  for (const year of [now.getFullYear(), now.getFullYear() + 1]) {
    for (const o of OCCASIONS) for (const [start, end] of o.window(year)) if (dayOnly(end) >= dayOnly(now)) out.push({ occasion: o, start, end });
  }
  return out.sort((a, b) => a.start.getTime() - b.start.getTime()).slice(0, count);
}

/** Ghana is on GMT all year, so "today" in Ghana is the UTC date. */
export function ghanaToday(now = new Date()): Date {
  return new Date(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
}
