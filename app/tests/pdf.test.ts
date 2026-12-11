import { describe, expect, it } from "vitest";
import { renderWeeklyPdf } from "@/lib/weeklyPdf";
import { getWeekRange } from "@/lib/weekly";
import type { DiaryEntry } from "@/types/entry";

const entries: DiaryEntry[] = [
  {
    id: 1,
    Datum: "2026-03-02",
    Stichpunkte: "",
    "Finale Version": "Arbeitsplatz eingerichtet",
    "Workflow-Status": "neu",
    Häkchen: false,
    Stunden: 7.75,
  },
];

describe("Wochennachweis-PDF", () => {
  it("erzeugt ein gültiges PDF", async () => {
    const week = getWeekRange(new Date("2026-03-04T12:00:00"));
    const pdf = await renderWeeklyPdf(entries, week, {
      traineeName: "Mia Muster",
      traineeBeruf: "Fachinformatiker/-in",
      companyName: "Beispiel IT-Service GmbH",
      ausbildungsjahr: "1",
      ausbildungsbeginn: "2026-03-02",
      bundesland: "BB",
    });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(1000);
  });
});
