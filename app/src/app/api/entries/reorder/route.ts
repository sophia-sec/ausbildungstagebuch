import { NextRequest, NextResponse } from "next/server";
import { requireOwner } from "@/lib/authz";
import { reorderEntries } from "@/lib/nocodb";
import { serverError } from "@/lib/validate";

export const dynamic = "force-dynamic";

/**
 * Speichert die Reihenfolge der Taetigkeiten eines Tages.
 * Body: { ids: number[] } - die Eintrags-Ids in der gewuenschten Reihenfolge.
 * Nur der Owner darf umsortieren.
 */
export async function POST(req: NextRequest) {
  const denied = await requireOwner();
  if (denied) return denied;

  try {
    const body = ((await req.json().catch(() => ({}))) ?? {}) as { ids?: unknown };
    const ids = Array.isArray(body.ids) ? body.ids : [];
    const valid =
      ids.length >= 2 &&
      ids.length <= 20 &&
      ids.every((i) => Number.isInteger(i) && (i as number) > 0) &&
      new Set(ids).size === ids.length;
    if (!valid) {
      return NextResponse.json({ error: "Ungültige Anfrage." }, { status: 400 });
    }

    await reorderEntries(ids as number[]);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return serverError(err);
  }
}
