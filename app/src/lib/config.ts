import { getProfile } from "@/lib/profile";
import type { ReportConfig } from "@/lib/weeklyPdf";

/** Liest die PDF-Kopfzeilen-Konfiguration aus dem gespeicherten Profil (Settings-Seite). */
export async function getReportConfig(): Promise<ReportConfig> {
  const profile = await getProfile();
  return {
    traineeName: profile.traineeName,
    traineeBeruf: profile.traineeBeruf,
    companyName: profile.companyName,
    ausbildungsjahr: profile.ausbildungsjahr,
    ausbildungsbeginn: profile.ausbildungsbeginn,
    bundesland: profile.bundesland,
  };
}
