import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Unauthentifizierter Liveness-Check (z. B. für Docker-Healthchecks); gibt nichts Internes preis. */
export function GET() {
  return NextResponse.json({ status: "ok" });
}
