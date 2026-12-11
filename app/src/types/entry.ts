export type WorkflowStatus =
  | "neu"
  | "generiert"
  | "wartet_auf_prüfung"
  | "freigegeben"
  | "überarbeitet"
  | "urlaub"
  | "krank"
  | "berufsschule";

export interface DiaryEntry {
  /** NocoDB-interne Record-ID (Primary Key "Id") */
  id: number;
  Datum: string; // ISO yyyy-mm-dd
  Stichpunkte: string;
  "Finale Version": string;
  "Workflow-Status": string;
  Häkchen: boolean;
  /** Stunden an diesem Tag. Spalte wird bei Bedarf automatisch in NocoDB angelegt. */
  Stunden: number;
  /**
   * Position der Taetigkeit innerhalb ihres Tages (1, 2, 3 ...). Spalte wird bei
   * Bedarf automatisch in NocoDB angelegt. Leer bei aelteren Eintraegen -> dann
   * gilt die bisherige Reihenfolge (nach Id).
   */
  Reihenfolge?: number | null;
}

/** Feldwerte fuer neue/aktualisierte Eintraege, ohne die von NocoDB vergebene Id. */
export type DiaryEntryInput = Omit<DiaryEntry, "id">;
