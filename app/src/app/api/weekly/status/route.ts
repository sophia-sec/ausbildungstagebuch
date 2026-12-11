import { NextResponse } from "next/server";
import { requireOwnerOrReader } from "@/lib/authz";
import { listSignedWeeks } from "@/lib/signedStorage";
import { listReviews, type WeeklyReview } from "@/lib/weeklyReview";
import { serverError } from "@/lib/validate";

export const dynamic = "force-dynamic";

/** Unterschrift- und Freigabe-Status ALLER Wochen in einer Anfrage (Wochenuebersicht). */
export async function GET() {
  const denied = await requireOwnerOrReader();
  if (denied) return denied;

  try {
    const [signed, reviews] = await Promise.all([
      listSignedWeeks(),
      listReviews().catch((err): WeeklyReview[] => {
        console.error("Konnte Freigaben nicht laden:", err);
        return [];
      }),
    ]);
    return NextResponse.json({ signed, reviews });
  } catch (err) {
    return serverError(err);
  }
}
