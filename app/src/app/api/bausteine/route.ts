import { NextRequest, NextResponse } from "next/server";
import { requireOwner, requireOwnerOrReader } from "@/lib/authz";
import { getBausteine, saveBausteine } from "@/lib/bausteine";
import { badRequest, serverError } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function GET() {
  const denied = await requireOwnerOrReader();
  if (denied) return denied;

  const bausteine = await getBausteine();
  return NextResponse.json({ bausteine });
}

/** Body: { bausteine: string[] } - ersetzt die eigene Baustein-Liste. Nur Owner. */
export async function PUT(req: NextRequest) {
  const denied = await requireOwner();
  if (denied) return denied;

  try {
    const body = ((await req.json().catch(() => null)) ?? {}) as { bausteine?: unknown };
    if (!Array.isArray(body.bausteine) || body.bausteine.length > 200) return badRequest();
    const saved = await saveBausteine(body.bausteine as string[]);
    return NextResponse.json({ bausteine: saved });
  } catch (err) {
    return serverError(err);
  }
}
