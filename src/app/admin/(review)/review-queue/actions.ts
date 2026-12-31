"use server";

import { revalidatePath } from "next/cache";
import { getPrisma } from "@/lib/db";
import { requireSourceReviewer } from "@/lib/admin-auth";
import { verificationReviewNoteError } from "@/lib/catalogue/lifecycle-service";
import {
  ATTESTATION_BATCH_LIMIT, attestOfficialSources, parseAttestationSelections,
} from "@/lib/catalogue/source-attestation";

export type AttestationState = { status: "idle" | "error" | "success"; message: string };

export async function attestOfficialSourcesAction(
  _previous: AttestationState,
  formData: FormData,
): Promise<AttestationState> {
  const session = await requireSourceReviewer();

  const values = formData.getAll("selection").map(String);
  const note = String(formData.get("note") ?? "").trim();
  if (values.length === 0) return { status: "error", message: "Select at least one API whose links you have opened." };
  if (values.length > ATTESTATION_BATCH_LIMIT) {
    return { status: "error", message: `Attest at most ${ATTESTATION_BATCH_LIMIT} APIs at a time.` };
  }
  const selections = parseAttestationSelections(values);
  if (!selections) return { status: "error", message: "The selection is invalid. Reload the page and try again." };
  if (formData.get("confirmed") !== "yes") {
    return { status: "error", message: "Confirm that you opened the links and they belong to each provider." };
  }
  const noteError = verificationReviewNoteError(note);
  if (noteError) return { status: "error", message: noteError };

  // The revision must show who reviewed the links, not only an opaque ID.
  const reviewer = `${session.user.name || "Unnamed account"} (${session.user.id})`;
  const prisma = getPrisma();
  let attested = 0;
  const failures: string[] = [];
  for (const selection of selections) {
    try {
      const slug = await prisma.$transaction((tx) =>
        attestOfficialSources(tx, selection, reviewer, note));
      revalidatePath(`/admin/apis/${slug}/review`);
      revalidatePath(`/admin/apis/${slug}/history`);
      attested += 1;
    } catch (error) {
      console.error("Source attestation failed for %s:", selection.apiId, error);
      failures.push(error instanceof Error ? error.message : "Attestation failed.");
    }
  }
  revalidatePath("/admin/review-queue");

  if (failures.length > 0) {
    return {
      status: "error",
      message: `${attested} attested, ${failures.length} not saved: ${[...new Set(failures)].slice(0, 3).join(" ")}`,
    };
  }
  return {
    status: "success",
    message: `${attested} API${attested === 1 ? "" : "s"} attested. The next automated verification run checks and publishes the ones that pass.`,
  };
}
