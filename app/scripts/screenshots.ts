/**
 * Erstellt die README-Screenshots mit Playwright gegen eine laufende Instanz,
 * die mit `npm run seed:demo` befüllt wurde (nur erfundene Demo-Daten!).
 *
 *   APP_URL=http://localhost:3000 APP_EMAIL=... APP_PASSWORD=... npm run screenshots
 *
 * Ergebnis: ../docs/screenshots/*.png
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium, type Page } from "playwright";

const baseUrl = process.env.APP_URL ?? "http://localhost:3000";
const email = process.env.APP_EMAIL ?? "";
const password = process.env.APP_PASSWORD ?? "";
const outDir = path.resolve(process.env.SCREENSHOT_DIR ?? "../docs/screenshots");

if (!email || !password) {
  console.error("APP_EMAIL und APP_PASSWORD müssen gesetzt sein.");
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });

async function login(page: Page) {
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel("E-Mail").fill(email);
  await page.getByLabel("Passwort").fill(password);
  await page.getByRole("button", { name: "Anmelden" }).click();
  await page.waitForURL(`${baseUrl}/`);
  await page.waitForLoadState("networkidle");
}

async function openView(page: Page, label: string) {
  await page.getByRole("button", { name: label }).first().click();
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(600);
}

async function main() {
  const browser = await chromium.launch();
  const themes = ["light", "dark"] as const;
  const viewports = {
    desktop: { width: 1440, height: 900 },
    mobil: { width: 390, height: 844 },
  } as const;

  for (const theme of themes) {
    for (const [device, viewport] of Object.entries(viewports)) {
      const context = await browser.newContext({
        viewport,
        colorScheme: theme,
        locale: "de-DE",
        timezoneId: "Europe/Berlin",
        deviceScaleFactor: device === "mobil" ? 2 : 1,
      });
      const page = await context.newPage();
      await login(page);
      const name = (view: string) => path.join(outDir, `${view}-${device}-${theme}.png`);

      await openView(page, "Tagesansicht");
      // Letzten Werktag öffnen, damit Einträge zu sehen sind.
      await page
        .getByRole("button", { name: shortDay(lastWorkday()) })
        .first()
        .click();
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(500);
      await page.screenshot({ path: name("tagesansicht"), fullPage: device === "desktop" });

      // Eintrag bearbeiten: Textfeld der ersten Tätigkeit fokussieren und Text ergänzen.
      if (device === "desktop") {
        const field = page.locator("textarea").first();
        await field.click();
        await page.waitForTimeout(300);
        await page.screenshot({ path: name("eintrag-bearbeiten") });
      }

      await openView(page, "Wochenübersicht");
      await page.screenshot({ path: name("wochenuebersicht") });

      await openView(page, "Einstellungen");
      await page.screenshot({ path: name("einstellungen"), fullPage: device === "mobil" });

      // Wochennachweis als PDF -> PNG (nur einmal, hell)
      if (device === "desktop" && theme === "light") {
        const res = await context.request.get(`${baseUrl}/api/weekly/pdf?date=${weekDate()}`);
        if (res.ok())
          await renderPdfFirstPage(await res.body(), path.join(outDir, "wochennachweis-pdf.png"));
        else console.warn(`PDF nicht abrufbar (HTTP ${res.status()}).`);
      }
      await context.close();
    }
  }
  await browser.close();
  console.log(`Screenshots gespeichert in ${outDir}`);
}

/** Rendert die erste PDF-Seite als PNG (ohne System-Abhängigkeiten wie poppler). */
async function renderPdfFirstPage(data: Buffer, target: string) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(data),
    standardFontDataUrl: `${path.resolve("node_modules/pdfjs-dist/standard_fonts")}/`,
  }).promise;
  const page = await doc.getPage(1);
  const viewport = page.getViewport({ scale: 1.6 });
  const factory = doc.canvasFactory as unknown as {
    create(w: number, h: number): { canvas: { toBuffer(type: string): Buffer }; context: never };
  };
  const { canvas, context } = factory.create(Math.ceil(viewport.width), Math.ceil(viewport.height));
  await page.render({ canvasContext: context, viewport }).promise;
  writeFileSync(target, canvas.toBuffer("image/png"));
}

function lastWorkday(): Date {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() - 1);
  return d;
}

function shortDay(d: Date): string {
  return d.toLocaleDateString("de-DE", { day: "2-digit", month: "short" });
}

/** Datum innerhalb der vorletzten Woche (dort liegen vollständige Demo-Einträge). */
function weekDate(): string {
  const d = new Date();
  d.setDate(d.getDate() - 14);
  return d.toISOString().slice(0, 10);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
