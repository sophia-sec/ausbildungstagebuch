/**
 * Setzt aus den Demo-Screenshots das README-Titelbild (docs/hero.png) und das
 * Social-Preview-Bild (docs/social-preview.png, 1280x640) zusammen.
 * Voraussetzung: `npm run screenshots` wurde ausgeführt.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const shots = path.resolve("../docs/screenshots");
const out = path.resolve("../docs");
const img = (name: string) =>
  `data:image/png;base64,${readFileSync(path.join(shots, name)).toString("base64")}`;

const base = `
  *{box-sizing:border-box;margin:0}
  body{font-family:"IBM Plex Sans",system-ui,sans-serif;background:linear-gradient(135deg,#e6f3ee 0%,#cfe5dc 55%,#b9d8cc 100%);overflow:hidden;position:relative}
  .win{position:absolute;border-radius:14px;overflow:hidden;box-shadow:0 30px 70px rgba(23,59,52,.28),0 0 0 1px rgba(23,59,52,.12);background:#fff}
  .bar{height:30px;background:#f1f5f3;display:flex;gap:7px;align-items:center;padding:0 12px}
  .bar i{width:10px;height:10px;border-radius:50%;background:#c9d6d2;display:block}
  .win img{display:block;width:100%}
  .phone{position:absolute;border-radius:34px;overflow:hidden;border:9px solid #173b34;box-shadow:0 30px 60px rgba(23,59,52,.35);background:#173b34}
  .phone img{display:block;width:100%}
`;

const hero = `<style>${base}
  body{width:1600px;height:800px}
  .d{left:60px;top:70px;width:1060px}
  .p1{left:1090px;top:90px;width:250px;height:560px}
  .p2{left:1290px;top:150px;width:250px;height:560px}
  .p1 img,.p2 img{object-fit:cover;object-position:top;height:100%}
</style>
<div class="win d"><div class="bar"><i></i><i></i><i></i></div><img src="${img("tagesansicht-desktop-light.png")}"></div>
<div class="phone p1"><img src="${img("tagesansicht-mobil-light.png")}"></div>
<div class="phone p2"><img src="${img("tagesansicht-mobil-dark.png")}"></div>`;

const social = `<style>${base}
  body{width:1280px;height:640px}
  h1{position:absolute;left:70px;top:200px;font-size:50px;letter-spacing:-.04em;color:#173b34;font-weight:700}
  p{position:absolute;left:74px;top:290px;width:520px;font-size:30px;line-height:1.35;color:#31584e}
  .tag{position:absolute;left:74px;top:470px;font-size:22px;color:#31584e;font-weight:600}
  .d{left:740px;top:100px;width:700px;transform:rotate(-2deg)}
  .p{left:1040px;top:310px;width:190px;height:400px;transform:rotate(3deg)}
  .p img{object-fit:cover;object-position:top;height:100%}
</style>
<h1>Ausbildungstagebuch</h1>
<p>Digitales Berichtsheft für die Fachinformatiker-Ausbildung – selbst gehostet.</p>
<div class="tag">Next.js · NocoDB · Docker Compose</div>
<div class="win d"><div class="bar"><i></i><i></i><i></i></div><img src="${img("tagesansicht-desktop-light.png")}"></div>
<div class="phone p"><img src="${img("tagesansicht-mobil-dark.png")}"></div>`;

async function main() {
  const browser = await chromium.launch();
  for (const [html, w, h, file] of [
    [hero, 1600, 800, "hero.png"],
    [social, 1280, 640, "social-preview.png"],
  ] as const) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    await page.setContent(`<html><body>${html}</body></html>`);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(out, file) });
    await page.close();
  }
  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
