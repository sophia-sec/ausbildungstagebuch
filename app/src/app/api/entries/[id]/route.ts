import { NextRequest, NextResponse } from "next/server";
import { deleteEntry, updateEntry } from "@/lib/nocodb";
import { requireOwner } from "@/lib/authz";
import { badRequest, parseEntryFields, serverError } from "@/lib/validate";

interface RouteParams {
  params: Promise<{ id: string }>;
}

async function parseId(params: RouteParams["params"]): Promise<number | null> {
  const { id } = await params;
  const n = Number(id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  const denied = await requireOwner();
  if (denied) return denied;

  try {
    const id = await parseId(params);
    if (id === null) return badRequest("Ungültige Id.");

    const parsed = parseEntryFields(await req.json().catch(() => null));
    if (!parsed.ok) return badRequest(parsed.error);
    if (Object.keys(parsed.value).length === 0) return badRequest("Keine Änderungen übergeben.");

    const entry = await updateEntry(id, parsed.value);
    return NextResponse.json({ entry });
  } catch (err) {
    return serverError(err);
  }
}

export async function DELETE(_req: NextRequest, { params }: RouteParams) {
  const denied = await requireOwner();
  if (denied) return denied;

  try {
    const id = await parseId(params);
    if (id === null) return badRequest("Ungültige Id.");

    await deleteEntry(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return serverError(err);
  }
}
