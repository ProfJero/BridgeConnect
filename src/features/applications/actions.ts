"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { failure, success, validationFailure, type ActionResult } from "@/lib/action-result";
import { guardActiveViewer } from "@/lib/auth/action-guard";
import { can } from "@/lib/auth/permissions";
import { dbFailure } from "@/lib/errors";
import { VERIFICATION_BUCKET } from "@/lib/storage";
import { createClient } from "@/lib/supabase/server";

import { applicationSchema, attachDocumentSchema, updateApplicationSchema } from "./schemas";

export async function submitApplicationAction(
  input: unknown,
): Promise<ActionResult<{ id: string; entityId?: string }>> {
  const parsed = applicationSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);
  const auth = await guardActiveViewer();
  if (!auth.ok) return auth.result;
  const v = parsed.data;
  const own = `users/${auth.viewer.id}/`;
  if ((v.logoPath && !v.logoPath.startsWith(own)) || (v.coverPath && !v.coverPath.startsWith(own))) return failure("Invalid photo.");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("entity_applications")
    .insert({
      entity_type: v.entityType,
      proposed_name: v.proposedName,
      sector: v.sector,
      community_id: v.communityId,
      description: v.description,
      address: v.address || null,
      contact_phone: v.contactPhone,
      contact_email: v.contactEmail || null,
      whatsapp: v.whatsapp || null,
      website: v.website || null,
      social_links: v.socialLinks ?? {},
      latitude: v.location?.lat ?? null,
      longitude: v.location?.lng ?? null,
      registration_number: v.registrationNumber || null,
      applicant_position: v.applicantPosition || null,
      logo_path: v.logoPath ?? null,
      cover_path: v.coverPath ?? null,
    })
    .select("id")
    .single();
  if (error) return dbFailure(error, "applications.submit");
  revalidatePath("/apply");

  // Platform owners can't be reviewed by anyone above them: set the organisation
  // up immediately (the database re-checks platform.owner and audits it).
  if (can(auth.viewer.grants, "platform.owner")) {
    const { data: entityId, error: ftError } = await supabase.rpc("fast_track_entity_application", { p_application: data.id });
    if (ftError) return dbFailure(ftError, "applications.fastTrack");
    revalidatePath("/profile");
    return success(`${v.proposedName} is live. Your workspace is ready.`, { id: data.id, entityId });
  }
  return autoReview(data.id, v.proposedName);
}

/**
 * Run the database's automatic approval check. Low-risk applications are approved at once; the rest stay in
 * the staff queue and the applicant sees tips to improve their score. The decision is made entirely in the
 * database (auto_review_entity_application), never here.
 */
async function autoReview(applicationId: string, name: string): Promise<ActionResult<{ id: string; entityId?: string }>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("auto_review_entity_application", { p_application: applicationId });
  revalidatePath("/apply");
  if (error) return success("Application submitted. Our team will review it soon.", { id: applicationId });
  const result = data as { approved?: boolean; entity_id?: string } | null;
  if (result?.approved && result.entity_id) {
    revalidatePath("/profile");
    revalidatePath("/dashboards");
    return success(`${name} is approved! Your dashboard is ready.`, { id: applicationId, entityId: result.entity_id });
  }
  return success("Application submitted. See the tips to get approved faster.", { id: applicationId });
}

/** Applicant asks the system to check again after improving their application. */
export async function recheckApplicationAction(applicationId: string): Promise<ActionResult<{ id: string; entityId?: string }>> {
  if (!z.uuid().safeParse(applicationId).success) return failure("Invalid application.");
  const auth = await guardActiveViewer();
  if (!auth.ok) return auth.result;
  const supabase = await createClient();
  const { data: app } = await supabase.from("entity_applications").select("proposed_name, status").eq("id", applicationId).maybeSingle();
  if (!app) return failure("Application not found.");
  if (app.status !== "submitted") return failure("This application is already with our team.");
  return autoReview(applicationId, app.proposed_name);
}

/** Owner fast-track for an application submitted earlier (e.g. before the owner role was granted). */
export async function fastTrackApplicationAction(applicationId: string): Promise<ActionResult<{ entityId: string }>> {
  if (!z.uuid().safeParse(applicationId).success) return failure("Invalid application.");
  const auth = await guardActiveViewer();
  if (!auth.ok) return auth.result;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("fast_track_entity_application", { p_application: applicationId });
  if (error) return dbFailure(error, "applications.fastTrack");
  revalidatePath("/apply");
  revalidatePath(`/apply/${applicationId}`);
  return success("Approved. Your workspace is ready.", { entityId: data });
}

export async function updateApplicationAction(input: unknown): Promise<ActionResult> {
  const parsed = updateApplicationSchema.safeParse(input);
  if (!parsed.success) return validationFailure(parsed.error);
  const auth = await guardActiveViewer();
  if (!auth.ok) return auth.result;
  const v = parsed.data;
  const own = `users/${auth.viewer.id}/`;
  if ((v.logoPath && !v.logoPath.startsWith(own)) || (v.coverPath && !v.coverPath.startsWith(own))) return failure("Invalid photo.");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("entity_applications")
    .update({
      proposed_name: v.proposedName,
      whatsapp: v.whatsapp || null,
      website: v.website || null,
      ...(v.socialLinks !== undefined ? { social_links: v.socialLinks ?? {} } : {}),
      ...(v.location !== undefined ? { latitude: v.location?.lat ?? null, longitude: v.location?.lng ?? null } : {}),
      ...(v.logoPath !== undefined ? { logo_path: v.logoPath } : {}),
      ...(v.coverPath !== undefined ? { cover_path: v.coverPath } : {}),
      sector: v.sector,
      description: v.description,
      address: v.address || null,
      contact_phone: v.contactPhone,
      contact_email: v.contactEmail || null,
      registration_number: v.registrationNumber || null,
      applicant_position: v.applicantPosition || null,
    })
    .eq("id", v.applicationId)
    .select("id");
  if (error) return dbFailure(error, "applications.update");
  if (!data?.length) return failure("This application can no longer be edited.");
  revalidatePath(`/apply/${v.applicationId}`);
  return success("Changes saved.");
}

export async function attachDocumentAction(input: unknown): Promise<ActionResult> {
  const parsed = attachDocumentSchema.safeParse(input);
  if (!parsed.success) return failure("Invalid document.");
  const auth = await guardActiveViewer();
  if (!auth.ok) return auth.result;
  const v = parsed.data;
  if (!v.storagePath.startsWith(`${auth.viewer.id}/${v.applicationId}/`)) return failure("Invalid upload location.");
  const supabase = await createClient();
  const { error } = await supabase.from("application_documents").insert({
    application_id: v.applicationId,
    document_type: v.documentType,
    storage_path: v.storagePath,
    file_name: v.fileName,
    mime_type: v.mimeType,
    size_bytes: v.sizeBytes,
  });
  if (error) {
    await supabase.storage.from(VERIFICATION_BUCKET).remove([v.storagePath]);
    return dbFailure(error, "applications.attachDocument");
  }
  revalidatePath(`/apply/${v.applicationId}`);
  return success("Document uploaded.");
}

export async function removeDocumentAction(documentId: string, applicationId: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(documentId).success || !z.uuid().safeParse(applicationId).success) {
    return failure("Invalid document.");
  }
  const auth = await guardActiveViewer();
  if (!auth.ok) return auth.result;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("application_documents")
    .delete()
    .eq("id", documentId)
    .select("storage_path");
  if (error) return dbFailure(error, "applications.removeDocument");
  if (!data?.length) return failure("This document can no longer be removed.");
  await supabase.storage.from(VERIFICATION_BUCKET).remove(data.map((d) => d.storage_path));
  revalidatePath(`/apply/${applicationId}`);
  return success("Document removed.");
}

const noteSchema = z.object({ applicationId: z.uuid(), note: z.string().trim().max(2000).optional() });

export async function resubmitApplicationAction(input: unknown): Promise<ActionResult> {
  const parsed = noteSchema.safeParse(input);
  if (!parsed.success) return failure("Invalid request.");
  const auth = await guardActiveViewer();
  if (!auth.ok) return auth.result;
  const supabase = await createClient();
  const { error } = await supabase.rpc("resubmit_entity_application", {
    p_application: parsed.data.applicationId,
    p_note: parsed.data.note || undefined,
  });
  if (error) return dbFailure(error, "applications.resubmit");
  revalidatePath(`/apply/${parsed.data.applicationId}`);
  const { data: app } = await supabase.from("entity_applications").select("proposed_name, status").eq("id", parsed.data.applicationId).maybeSingle();
  if (app?.status === "submitted") {
    const review = await autoReview(parsed.data.applicationId, app.proposed_name);
    if (review.ok && review.data?.entityId) return success(review.message);
  }
  return success("Resubmitted for review.");
}

export async function withdrawApplicationAction(applicationId: string): Promise<ActionResult> {
  if (!z.uuid().safeParse(applicationId).success) return failure("Invalid application.");
  const auth = await guardActiveViewer();
  if (!auth.ok) return auth.result;
  const supabase = await createClient();
  const { error } = await supabase.rpc("withdraw_entity_application", { p_application: applicationId });
  if (error) return dbFailure(error, "applications.withdraw");
  revalidatePath(`/apply/${applicationId}`);
  return success("Application withdrawn.");
}
