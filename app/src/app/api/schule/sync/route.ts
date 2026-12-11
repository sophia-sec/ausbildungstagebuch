import { NextResponse } from "next/server";
import { requireOwner, requireOwnerOrReader } from "@/lib/authz";
import { getSyncStatus, runSchoolSync } from "@/lib/schulSync";

export const dynamic = "force-dynamic";

/** Stand des letzten WebUntis-Abgleichs. */
export async function GET() {
  const denied = await requireOwnerOrReader();
  if (denied) return denied;
  return NextResponse.json({ status: getSyncStatus() });
}

/** Abgleich sofort starten ("Jetzt abgleichen" in den Einstellungen). Nur Owner. */
export async function POST() {
  const denied = await requireOwner();
  if (denied) return denied;
  const status = await runSchoolSync();
  return NextResponse.json({ status });
}
