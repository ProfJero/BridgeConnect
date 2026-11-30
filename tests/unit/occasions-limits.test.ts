import { describe, expect, it } from "vitest";

import { DOCUMENTS } from "@/content/documents";
import { formatMb, readLimit } from "@/lib/limits";
import { activeOccasion, easterSunday, ghanaToday, nthWeekday, occasionOn, parseOccasionSetting, upcomingOccasions } from "@/lib/occasions";

const day = (y: number, m: number, d: number) => new Date(y, m - 1, d);

describe("occasion calendar", () => {
  it("computes Easter and nth weekdays", () => {
    expect(easterSunday(2027)).toEqual(day(2027, 3, 28));
    expect(easterSunday(2026)).toEqual(day(2026, 4, 5));
    expect(nthWeekday(2026, 12, 5, 1)).toEqual(day(2026, 12, 4)); // Farmers' Day 2026
    expect(nthWeekday(2027, 5, 0, 2)).toEqual(day(2027, 5, 9)); // Mother's Day 2027
  });

  it.each([
    [day(2026, 12, 15), "christmas"],
    [day(2026, 12, 4), "farmers_day"],
    [day(2026, 12, 31), "new_year"],
    [day(2027, 1, 2), "new_year"],
    [day(2027, 3, 6), "independence"],
    [day(2027, 3, 8), "womens_day"],
    [day(2027, 3, 10), "eid_al_fitr"],
    [day(2027, 2, 14), "valentines"],
    [day(2027, 7, 1), "republic_day"],
    [day(2027, 9, 21), "nkrumah_day"],
  ])("%s is %s", (date, key) => {
    expect(occasionOn(date)?.key).toBe(key);
  });

  it("has quiet days", () => {
    expect(occasionOn(day(2027, 10, 14))).toBeNull();
  });

  it("respects the admin setting", () => {
    expect(activeOccasion({ mode: "off", message: null }, day(2026, 12, 15))).toBeNull();
    expect(activeOccasion({ mode: "eid_al_adha", message: null }, day(2027, 10, 14))?.key).toBe("eid_al_adha");
    expect(activeOccasion({ mode: "auto", message: null }, day(2026, 12, 15))?.decoration).toBe("santa_hat");
  });

  it("parses untrusted setting values safely", () => {
    expect(parseOccasionSetting({ mode: "party", message: 5 })).toEqual({ mode: "auto", message: null });
    expect(parseOccasionSetting({ mode: "christmas", message: "  Hi  " })).toEqual({ mode: "christmas", message: "Hi" });
    expect(parseOccasionSetting(null).mode).toBe("auto");
  });

  it("lists upcoming occasions in date order", () => {
    const list = upcomingOccasions(day(2026, 11, 30), 4);
    expect(list.map((o) => o.occasion.key)).toEqual(["christmas", "farmers_day", "new_year", "new_year"]);
  });

  it("uses the Ghana (UTC) date", () => {
    expect(ghanaToday(new Date("2026-12-24T23:30:00Z"))).toEqual(day(2026, 12, 24));
  });
});

describe("limits", () => {
  it("reads admin values defensively", () => {
    expect(readLimit(3, 5)).toBe(3);
    expect(readLimit("2.5", 5)).toBe(2.5);
    expect(readLimit(50, 5)).toBe(10);
    expect(readLimit(-1, 5)).toBe(5);
    expect(readLimit("abc", 5)).toBe(5);
  });
  it("formats sizes", () => {
    expect(formatMb(2)).toBe("2 MB");
    expect(formatMb(1.5)).toBe("1.5 MB");
    expect(formatMb(0.5)).toBe("512 KB");
  });
});

describe("documents", () => {
  it("every document has content", () => {
    for (const doc of Object.values(DOCUMENTS)) {
      expect(doc.sections.length).toBeGreaterThan(3);
      for (const s of doc.sections) expect((s.paragraphs?.length ?? 0) + (s.bullets?.length ?? 0) + (s.steps?.length ?? 0)).toBeGreaterThan(0);
    }
  });
});
