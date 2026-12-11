import { timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { listEntries } from "@/lib/nocodb";
import { getReportConfig } from "@/lib/config";
import { getWeekRange } from "@/lib/weekly";
import { renderWeeklyPdf } from "@/lib/weeklyPdf";
import { clientKey, isBlocked, recordFailure } from "@/lib/rateLimit";
import { badRequest, serverError, weekMondayFromRequest } from "@/lib/validate";

export const dynamic = "force-dynamic";

/**
 * Dieser Endpunkt ist bewusst von der Authentik-Login-Middleware
 * ausgenommen (siehe middleware.ts) - n8n kann sich nicht interaktiv per SSO
 * einloggen. Stattdessen simple, aber zeitangriffssichere HTTP-Basic-Auth
 * als Fallback fuer Anfragen OHNE gueltige Authentik-Session (siehe GET
 * unten: eingeloggte Browser-Nutzer kommen ueber die normale Session durch,
 * ohne dass der Browser einen zusaetzlichen Basic-Auth-Dialog zeigt).
 */
function checkBasicAuth(req: NextRequest): boolean {
  const expectedUser = process.env.BASIC_AUTH_USER ?? "";
  const expectedPassword = process.env.BASIC_AUTH_PASSWORD ?? "";
  if (!expectedUser || !expectedPassword) return false;

  const header = req.headers.get("authorization");
  if (!header?.startsWith("Basic ")) return false;

  let user = "";
  let password = "";
  try {
    const decoded = Buffer.from(header.slice("Basic ".length), "base64").toString("utf-8");
    const separatorIndex = decoded.indexOf(":");
    if (separatorIndex === -1) return false;
    user = decoded.slice(0, separatorIndex);
    password = decoded.slice(separatorIndex + 1);
  } catch {
    return false;
  }

  const userBuf = Buffer.from(user);
  const expectedUserBuf = Buffer.from(expectedUser);
  const passBuf = Buffer.from(password);
  const expectedPassBuf = Buffer.from(expectedPassword);

  const userMatches =
    userBuf.length === expectedUserBuf.length && timingSafeEqual(userBuf, expectedUserBuf);
  const passMatches =
    passBuf.length === expectedPassBuf.length && timingSafeEqual(passBuf, expectedPassBuf);

  return userMatches && passMatches;
}

function unauthorized(): NextResponse {
  return new NextResponse("Authentication required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Ausbildungstagebuch Wochenbericht"' },
  });
}

export async function GET(req: NextRequest) {
  // Eingeloggter Browser (Authentik-Session des Owners/Lesers) -> direkt
  // durchlassen, kein zusaetzlicher Basic-Auth-Dialog. Nur ohne Session
  // (z.B. n8n) wird Basic-Auth verlangt - mit Bremse gegen Passwort-Raten.
  const session = await auth();
  const hasSession = !!session?.user && (session.user.isOwner || session.user.isReader);
  if (!hasSession) {
    // IP-Header lassen sich bei direktem LAN-Zugriff faelschen - deshalb
    // zusaetzlich eine grosszuegige globale Grenze ueber alle Quellen.
    const key = clientKey(req.headers);
    if (isBlocked(key) || isBlocked("global", 100)) {
      return new NextResponse("Zu viele Fehlversuche – bitte später erneut versuchen.", {
        status: 429,
        headers: { "Retry-After": "900" },
      });
    }
    if (!checkBasicAuth(req)) {
      if (req.headers.has("authorization")) {
        recordFailure(key);
        recordFailure("global");
      }
      return unauthorized();
    }
  }

  const monday = weekMondayFromRequest(req);
  if (!monday) return badRequest("Ungültiges Datum (erwartet ?date=JJJJ-MM-TT).");

  try {
    const week = getWeekRange(new Date(`${monday}T00:00:00`));
    const entries = await listEntries();
    const pdf = await renderWeeklyPdf(entries, week, await getReportConfig());

    const filename = `Ausbildungsnachweis_${week.monday}_bis_${week.sunday}.pdf`;

    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return serverError(err);
  }
}
