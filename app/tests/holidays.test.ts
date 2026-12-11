import { describe, expect, it } from "vitest";
import {
  DEFAULT_REGION,
  REGIONS,
  easterSunday,
  feiertag,
  holidaysOf,
  parseRegion,
  type Region,
} from "@/lib/holidays";
import { isWorkday } from "@/lib/luecken";

describe("easterSunday", () => {
  it.each([
    [2024, "2024-03-31"],
    [2025, "2025-04-20"],
    [2026, "2026-04-05"],
    [2027, "2027-03-28"],
  ])("Ostern %i", (year, expected) => {
    expect(easterSunday(year)).toBe(expected);
  });
});

describe("holidaysOf", () => {
  it("kennt die bundesweiten Feiertage 2026", () => {
    const h = holidaysOf(2026, "NI");
    expect(h.get("2026-01-01")).toBe("Neujahr");
    expect(h.get("2026-04-03")).toBe("Karfreitag");
    expect(h.get("2026-04-06")).toBe("Ostermontag");
    expect(h.get("2026-05-01")).toBe("Tag der Arbeit");
    expect(h.get("2026-05-14")).toBe("Christi Himmelfahrt");
    expect(h.get("2026-05-25")).toBe("Pfingstmontag");
    expect(h.get("2026-10-03")).toBe("Tag der Deutschen Einheit");
    expect(h.get("2026-12-25")).toBe("1. Weihnachtstag");
    expect(h.get("2026-12-26")).toBe("2. Weihnachtstag");
  });

  it("unterscheidet landesspezifische Feiertage", () => {
    expect(feiertag("2026-10-31", "BB")).toBe("Reformationstag");
    expect(feiertag("2026-10-31", "BY")).toBeNull();
    expect(feiertag("2026-01-06", "BY")).toBe("Heilige Drei Könige");
    expect(feiertag("2026-01-06", "NW")).toBeNull();
    expect(feiertag("2026-06-04", "NW")).toBe("Fronleichnam");
    expect(feiertag("2026-06-04", "BE")).toBeNull();
    expect(feiertag("2026-03-08", "BE")).toBe("Internationaler Frauentag");
    expect(feiertag("2026-09-20", "TH")).toBe("Weltkindertag");
    expect(feiertag("2026-11-01", "BW")).toBe("Allerheiligen");
    expect(feiertag("2026-11-01", "HH")).toBeNull();
  });

  it("berechnet den Buß- und Bettag nur für Sachsen", () => {
    expect(feiertag("2026-11-18", "SN")).toBe("Buß- und Bettag");
    expect(feiertag("2025-11-19", "SN")).toBe("Buß- und Bettag");
    expect(feiertag("2026-11-18", "BB")).toBeNull();
  });

  it("Brandenburg feiert Oster- und Pfingstsonntag", () => {
    expect(feiertag("2026-04-05", "BB")).toBe("Ostersonntag");
    expect(feiertag("2026-05-24", "BB")).toBe("Pfingstsonntag");
    expect(feiertag("2026-04-05", "BE")).toBeNull();
  });

  it("liefert für jedes Bundesland mindestens die neun bundesweiten Feiertage", () => {
    for (const code of Object.keys(REGIONS) as Region[]) {
      expect(holidaysOf(2026, code).size).toBeGreaterThanOrEqual(9);
    }
  });
});

describe("parseRegion", () => {
  it("normalisiert Eingaben und fällt auf die Voreinstellung zurück", () => {
    expect(parseRegion(" nw ")).toBe("NW");
    expect(parseRegion("XX")).toBe(DEFAULT_REGION);
    expect(parseRegion(undefined, "BY")).toBe("BY");
  });
});

describe("isWorkday", () => {
  it("schließt Wochenenden und Feiertage des Bundeslands aus", () => {
    expect(isWorkday("2026-12-11", "BB")).toBe(true); // Freitag
    expect(isWorkday("2026-12-12", "BB")).toBe(false); // Samstag
    expect(isWorkday("2026-10-31", "BB")).toBe(false); // Samstag (+ Feiertag)
    expect(isWorkday("2027-11-01", "BY")).toBe(false); // Allerheiligen, Montag
    expect(isWorkday("2027-11-01", "BB")).toBe(true);
  });
});
