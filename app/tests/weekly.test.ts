import { describe, expect, it } from "vitest";
import {
  computeWeekStats,
  entriesForWeek,
  fridayOf,
  getWeekRange,
  isoWeekNumber,
  nachweisNummer,
  weekdayBuckets,
} from "@/lib/weekly";
import { dayStatus, openDays } from "@/lib/luecken";
import type { DiaryEntry } from "@/types/entry";

function entry(partial: Partial<DiaryEntry>): DiaryEntry {
  return {
    id: 1,
    Datum: "2026-03-02",
    Stichpunkte: "",
    "Finale Version": "Server eingerichtet",
    "Workflow-Status": "neu",
    Häkchen: false,
    Stunden: 8,
    ...partial,
  };
}

describe("Wochenberechnung", () => {
  const week = getWeekRange(new Date("2026-03-04T12:00:00"));

  it("bestimmt Montag und Sonntag einer Woche (auch bei Sonntag als Eingabe)", () => {
    expect(week).toEqual({ monday: "2026-03-02", sunday: "2026-03-08" });
    expect(getWeekRange(new Date("2026-03-08T10:00:00")).monday).toBe("2026-03-02");
  });

  it("berechnet Kalenderwochen nach ISO 8601", () => {
    expect(isoWeekNumber(new Date("2026-01-01T12:00:00"))).toBe(1);
    expect(isoWeekNumber(new Date("2026-03-04T12:00:00"))).toBe(10);
    expect(isoWeekNumber(new Date("2027-01-01T12:00:00"))).toBe(53);
  });

  it("liefert Mo-Fr-Zeilen und den Freitag", () => {
    expect(weekdayBuckets(week).map((b) => b.dates[0])).toEqual([
      "2026-03-02",
      "2026-03-03",
      "2026-03-04",
      "2026-03-05",
      "2026-03-06",
    ]);
    expect(fridayOf(week)).toBe("2026-03-06");
  });

  it("filtert nur Einträge der Arbeitswoche", () => {
    const list = [
      entry({ Datum: "2026-03-01" }),
      entry({ Datum: "2026-03-02" }),
      entry({ Datum: "2026-03-06" }),
      entry({ Datum: "2026-03-07" }),
    ];
    expect(entriesForWeek(list, week).map((e) => e.Datum)).toEqual(["2026-03-02", "2026-03-06"]);
  });

  it("zählt Stunden und Fehltage (nicht Einträge)", () => {
    const stats = computeWeekStats([
      entry({ Datum: "2026-03-02", Stunden: 4 }),
      entry({ Datum: "2026-03-02", Stunden: 3.5 }),
      entry({ Datum: "2026-03-03", "Workflow-Status": "urlaub", Stunden: 0 }),
      entry({ Datum: "2026-03-03", "Workflow-Status": "urlaub", Stunden: 0 }),
      entry({ Datum: "2026-03-04", "Workflow-Status": "krank", Stunden: 0 }),
    ]);
    expect(stats).toEqual({ totalHours: 7.5, urlaubTage: 1, krankTage: 1 });
  });
});

describe("nachweisNummer", () => {
  const week = getWeekRange(new Date("2026-03-04T12:00:00"));
  it("zählt ab der Woche des Ausbildungsbeginns", () => {
    expect(nachweisNummer(week, "2026-03-03")).toBe(1);
    expect(nachweisNummer(week, "2026-02-16")).toBe(3);
  });
  it("liefert null ohne gültigen Beginn oder bei früherer Woche", () => {
    expect(nachweisNummer(week, "")).toBeNull();
    expect(nachweisNummer(week, "kaputt")).toBeNull();
    expect(nachweisNummer(week, "2026-04-01")).toBeNull();
  });
});

describe("Lückenprüfung", () => {
  it("bewertet einzelne Tage", () => {
    expect(dayStatus([])).toBe("fehlt");
    expect(dayStatus([entry({})])).toBe("ok");
    expect(dayStatus([entry({ Stunden: 0 })])).toBe("ohneDauer");
    expect(dayStatus([entry({ "Workflow-Status": "berufsschule", Stunden: 0 })])).toBe("ok");
    expect(dayStatus([entry({ "Finale Version": "Feiertag Brückentag", Stunden: 0 })])).toBe("ok");
  });

  it("listet offene Werktage und überspringt Feiertage je Bundesland", () => {
    // 2026-10-30 (Fr) und 2026-11-02 (Mo) sind Werktage; 31.10. ist ein Samstag.
    const list = [entry({ Datum: "2026-10-30" })];
    const bb = openDays(list, "2026-10-29", "2026-11-03", "BB");
    expect(bb.map((d) => d.date)).toEqual(["2026-10-29", "2026-11-02", "2026-11-03"]);
    // 2026-11-02: Allerheiligen ist erst am 1.11. (Sonntag) – keine Verschiebung.
    const by = openDays([], "2026-12-24", "2026-12-28", "BY");
    expect(by.map((d) => d.date)).toEqual(["2026-12-24", "2026-12-28"]);
  });
});
