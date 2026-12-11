import { promises as fs } from "fs";
import path from "path";

const SIGNED_DIR = process.env.SIGNED_DOCS_DIR ?? "/app/data/signed";

function fileFor(weekMonday: string): string {
  return path.join(SIGNED_DIR, `${weekMonday}.pdf`);
}

export async function saveSignedPdf(weekMonday: string, buffer: Buffer): Promise<void> {
  await fs.mkdir(SIGNED_DIR, { recursive: true });
  // Erst in eine temporaere Datei schreiben und dann umbenennen: bricht der
  // Upload mittendrin ab, bleibt die bisherige unterschriebene Version heil.
  const target = fileFor(weekMonday);
  const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, buffer, { mode: 0o600 });
  await fs.rename(tmp, target);
}

export async function readSignedPdf(weekMonday: string): Promise<Buffer | null> {
  try {
    return await fs.readFile(fileFor(weekMonday));
  } catch {
    return null;
  }
}

export async function hasSignedPdf(weekMonday: string): Promise<boolean> {
  try {
    await fs.access(fileFor(weekMonday));
    return true;
  } catch {
    return false;
  }
}

/** Montage (yyyy-mm-dd) aller Wochen, fuer die eine unterschriebene PDF vorliegt. */
export async function listSignedWeeks(): Promise<string[]> {
  try {
    const files = await fs.readdir(SIGNED_DIR);
    return files
      .map((f) => /^(\d{4}-\d{2}-\d{2})\.pdf$/.exec(f)?.[1])
      .filter((w): w is string => !!w);
  } catch {
    return [];
  }
}
