import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import React from "react";
import type { DiaryEntry } from "@/types/entry";
import {
  computeWeekStats,
  entriesForWeek,
  fmtDateDe,
  fridayOf,
  nachweisNummer,
  weekdayBuckets,
  type WeekRange,
} from "@/lib/weekly";
import { feiertag, type Region } from "@/lib/holidays";

export interface ReportConfig {
  traineeName: string;
  traineeBeruf: string;
  companyName: string;
  ausbildungsjahr: string;
  /** ISO yyyy-mm-dd; Woche des Beginns = Nachweis Nr. 1. Optional. */
  ausbildungsbeginn?: string;
  /** Bundesland für die Feiertagsanzeige; ohne Angabe die Voreinstellung. */
  bundesland?: Region;
}

const W_DAY = 62;
const W_STD = 38;
const W_GESAMT = 58;
const LINE = "#999999";
const DARK = "#333333";

const styles = StyleSheet.create({
  page: {
    padding: 28,
    paddingBottom: 44,
    fontSize: 8.5,
    fontFamily: "Helvetica",
    color: "#1c2530",
  },
  meta: { fontSize: 8, color: "#4b5563", marginBottom: 4 },
  headerLine: { fontSize: 10.5, fontWeight: 700, marginBottom: 10 },
  table: { borderWidth: 1, borderColor: DARK },
  headRow: {
    flexDirection: "row",
    backgroundColor: "#e5e7eb",
    borderBottomWidth: 1,
    borderBottomColor: DARK,
  },
  headDay: {
    width: W_DAY,
    padding: 4,
    fontWeight: 700,
    borderRightWidth: 1,
    borderRightColor: LINE,
  },
  headStd: {
    width: W_STD,
    padding: 4,
    fontWeight: 700,
    borderRightWidth: 1,
    borderRightColor: LINE,
  },
  headText: { flex: 1, padding: 4, fontWeight: 700, borderRightWidth: 1, borderRightColor: LINE },
  headGesamt: { width: W_GESAMT, padding: 4, fontWeight: 700 },
  dayBlock: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: DARK },
  dayCell: {
    width: W_DAY,
    padding: 4,
    fontWeight: 700,
    borderRightWidth: 1,
    borderRightColor: LINE,
  },
  actCol: { flex: 1, flexDirection: "column" },
  actRow: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: LINE },
  actRowLast: { flexDirection: "row" },
  stdCell: {
    width: W_STD,
    padding: 3,
    textAlign: "right",
    borderRightWidth: 1,
    borderRightColor: LINE,
  },
  textCell: { flex: 1, padding: 3, borderRightWidth: 1, borderRightColor: LINE },
  gesamtCell: { width: W_GESAMT, padding: 4, textAlign: "right", fontWeight: 700 },
  footerRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: DARK,
  },
  footerLabelCell: {
    width: 120,
    padding: 4,
    fontWeight: 700,
    borderRightWidth: 1,
    borderRightColor: LINE,
  },
  footerValueCell: { flex: 1, padding: 4 },
  fehltageRow: { flexDirection: "row" },
  fehltageCell: { flex: 1, padding: 4 },
  // Abstandshalter zwischen Tabelle und Unterschrift: schiebt die Unterschrift
  // ans Seitenende (immer dieselbe Hoehe beim Druck). Ist die Tabelle sehr lang,
  // schrumpft er auf den Mindestabstand und die Unterschrift folgt direkt danach.
  signatureSpacer: { flexGrow: 1, minHeight: 12 },
  signatureRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  signatureBlock: { width: "42%" },
  signatureLine: {
    borderTopWidth: 1,
    borderTopColor: DARK,
    paddingTop: 3,
    fontSize: 8,
    color: "#4b5563",
  },
});

/** 1.75 -> "1,75", 8 -> "8", 7.5 -> "7,5" */
function fmtHours(h: number): string {
  return String(Math.round(h * 100) / 100).replace(".", ",");
}

const STATUS_LABEL: Record<string, string> = {
  urlaub: "Urlaub",
  krank: "Krank",
  berufsschule: "Berufsschule",
};

function activityText(e: DiaryEntry): string {
  const text = (e["Finale Version"] ?? "").trim();
  if (text) return text;
  return STATUS_LABEL[e["Workflow-Status"] ?? ""] ?? "";
}

function WeeklyReportDocument({
  week,
  weekEntries,
  config,
  nr,
}: {
  week: WeekRange;
  weekEntries: DiaryEntry[];
  config: ReportConfig;
  nr: number | null;
}) {
  const stats = computeWeekStats(weekEntries);
  const buckets = weekdayBuckets(week);

  const entriesByDate = new Map<string, DiaryEntry[]>();
  for (const e of weekEntries) {
    entriesByDate.set(e.Datum, [...(entriesByDate.get(e.Datum) ?? []), e]);
  }

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <Text style={styles.meta}>
          {config.traineeName} · {config.traineeBeruf} · {config.companyName}
        </Text>
        <Text style={styles.headerLine}>
          Ausbildungsnachweis{nr ? ` Nr. ${nr}` : ""} Woche vom {fmtDateDe(week.monday)} bis{" "}
          {fmtDateDe(fridayOf(week))} {config.ausbildungsjahr}. Ausbildungsjahr
        </Text>

        <View style={styles.table}>
          <View style={styles.headRow}>
            <Text style={styles.headDay}>Tag</Text>
            <Text style={styles.headStd}>Std.</Text>
            <Text style={styles.headText}>
              Ausgeführte Arbeiten, Unterweisungen, Unterricht in Tages- oder Wochenberichten
            </Text>
            <Text style={styles.headGesamt}>Gesamt-{"\n"}stunden</Text>
          </View>

          {buckets.map((bucket) => {
            // Keine Obergrenze pro Tag: alle Taetigkeiten werden ausgegeben.
            const dayEntries = bucket.dates
              .flatMap((d) => entriesByDate.get(d) ?? [])
              .filter((e) => activityText(e) || (e.Stunden ?? 0) > 0);
            const dayHours = dayEntries.reduce((s, e) => s + (e.Stunden || 0), 0);
            const holiday = bucket.dates.map((d) => feiertag(d, config.bundesland)).find(Boolean);

            return (
              <View key={bucket.label} style={styles.dayBlock} wrap={false}>
                <Text style={styles.dayCell}>{bucket.label}</Text>
                <View style={styles.actCol}>
                  {dayEntries.length === 0 ? (
                    <View style={styles.actRowLast}>
                      <Text style={styles.stdCell}> </Text>
                      <Text style={[styles.textCell, { minHeight: 26 }]}>
                        {holiday ? `Feiertag (${holiday})` : " "}
                      </Text>
                    </View>
                  ) : (
                    dayEntries.map((e, i) => (
                      <View
                        key={i}
                        style={i === dayEntries.length - 1 ? styles.actRowLast : styles.actRow}
                        wrap={false}
                      >
                        <Text style={styles.stdCell}>
                          {e.Stunden && e.Stunden > 0 ? fmtHours(e.Stunden) : "–"}
                        </Text>
                        <Text style={styles.textCell}>{activityText(e)}</Text>
                      </View>
                    ))
                  )}
                </View>
                <Text style={styles.gesamtCell}>{dayHours > 0 ? fmtHours(dayHours) : ""}</Text>
              </View>
            );
          })}

          {/* Fusszeilen bleiben zusammen (kein Umbruch dazwischen). */}
          <View wrap={false}>
            <View style={styles.footerRow}>
              <Text style={styles.footerLabelCell}>Ausbildungsstunden</Text>
              <Text style={styles.footerValueCell}>
                Gesamt: {fmtHours(stats.totalHours)} Std. · Bemerkungen:
              </Text>
            </View>
            <View style={styles.fehltageRow}>
              <Text style={styles.fehltageCell}>Fehltage – Urlaub: {stats.urlaubTage || "-"}</Text>
              <Text style={styles.fehltageCell}>Krank: {stats.krankTage || "-"}</Text>
              <Text style={styles.fehltageCell}>Sonstiges: -</Text>
            </View>
          </View>
        </View>

        <View style={styles.signatureSpacer} />
        <View style={styles.signatureRow} wrap={false}>
          <View style={styles.signatureBlock}>
            <Text style={styles.signatureLine}>Unterschrift Auszubildende(r), Datum</Text>
          </View>
          <View style={styles.signatureBlock}>
            <Text style={styles.signatureLine}>Unterschrift Ausbilder/in, Datum</Text>
          </View>
        </View>
      </Page>
    </Document>
  );
}

export async function renderWeeklyPdf(
  allEntries: DiaryEntry[],
  week: WeekRange,
  config: ReportConfig,
): Promise<Buffer> {
  const weekEntries = entriesForWeek(allEntries, week);
  const nr = nachweisNummer(week, config.ausbildungsbeginn);
  return renderToBuffer(
    <WeeklyReportDocument week={week} weekEntries={weekEntries} config={config} nr={nr} />,
  );
}
