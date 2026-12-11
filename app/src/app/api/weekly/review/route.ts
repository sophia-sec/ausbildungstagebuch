import { NextRequest, NextResponse } from "next/server";
import { requireOwnerOrReader } from "@/lib/authz";
import { getReview, setReview, type ReviewStatus } from "@/lib/weeklyReview";
import { notifyReviewChange } from "@/lib/notify";
import { badRequest, serverError, weekMondayFromRequest } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const denied = await requireOwnerOrReader();
  if (denied) return denied;

  const week = weekMondayFromRequest(req);
  if (!week) return badRequest("Ungültiges Datum.");
  const review = await getReview(week);
  return NextResponse.json({ review });
}

/** Freigeben/Ablehnen: nur Owner oder Konten aus READER_EMAILS (z. B. Ausbilder/in). */
export async function POST(req: NextRequest) {
  const denied = await requireOwnerOrReader();
  if (denied) return denied;

  try {
    const week = weekMondayFromRequest(req);
    if (!week) return badRequest("Ungültiges Datum.");
    const body = ((await req.json().catch(() => null)) ?? {}) as {
      action?: unknown;
      feedback?: unknown;
    };
    const feedbackText = typeof body.feedback === "string" ? body.feedback.trim() : "";
    if (feedbackText.length > 2000) return badRequest("Feedback ist zu lang (max. 2000 Zeichen).");

    let status: ReviewStatus;
    let feedback = "";

    if (body.action === "approve") {
      status = "freigegeben";
    } else if (body.action === "reject") {
      if (!feedbackText) {
        return badRequest("Bitte ein Feedback angeben, damit klar ist, was zu überarbeiten ist.");
      }
      status = "abgelehnt";
      feedback = feedbackText;
    } else if (body.action === "reset") {
      status = "offen";
    } else {
      return badRequest("Ungültige Aktion.");
    }

    const review = await setReview(week, status, feedback);
    if (status === "freigegeben" || status === "abgelehnt") {
      void notifyReviewChange(week, status, feedback);
    }
    return NextResponse.json({ review });
  } catch (err) {
    return serverError(err);
  }
}
