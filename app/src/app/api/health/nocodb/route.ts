import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/authz";
import { checkNocoDbHealth } from "@/lib/health";

export const dynamic = "force-dynamic";

/** Zeigt technische Details (Tabellen, Fehlermeldungen) - deshalb nur fuer den Owner. */
export async function GET() {
  const denied = await requireOwner();
  if (denied) return denied;

  const checks = await checkNocoDbHealth();
  return NextResponse.json({ checks });
}
