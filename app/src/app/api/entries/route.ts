import { NextRequest, NextResponse } from "next/server";
import { createEntry, listEntries } from "@/lib/nocodb";
import { requireOwner, requireOwnerOrReader } from "@/lib/authz";
import { badRequest, parseEntryFields, serverError } from "@/lib/validate";
import type { DiaryEntryInput } from "@/types/entry";

export const dynamic = "force-dynamic";

export async function GET() {
  const denied = await requireOwnerOrReader();
  if (denied) return denied;

  try {
    const entries = await listEntries();
    return NextResponse.json({ entries });
  } catch (err) {
    return serverError(err);
  }
}

export async function POST(req: NextRequest) {
  const denied = await requireOwner();
  if (denied) return denied;

  try {
    const parsed = parseEntryFields(await req.json().catch(() => null));
    if (!parsed.ok) return badRequest(parsed.error);
    const body = parsed.value;

    if (!body.Datum || !body["Finale Version"]?.trim()) {
      return badRequest("Datum und Finale Version sind Pflichtfelder.");
    }

    const input: DiaryEntryInput = {
      Datum: body.Datum,
      Stichpunkte: body.Stichpunkte ?? "",
      "Finale Version": body["Finale Version"],
      "Workflow-Status": body["Workflow-Status"] ?? "neu",
      Häkchen: body.Häkchen ?? false,
      Stunden: body.Stunden ?? 0,
      ...(body.Reihenfolge !== undefined ? { Reihenfolge: body.Reihenfolge } : {}),
    };

    const entry = await createEntry(input);
    return NextResponse.json({ entry }, { status: 201 });
  } catch (err) {
    return serverError(err);
  }
}
