"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/app/lib/db";
import { getProfile } from "@/app/lib/auth";
import { MemberImportError } from "./member-import";
import { importMemberCsv, previewMemberCsv } from "./member-import-store";
import type { ImportPreview, ImportSummary } from "./member-import-store";

export type ImportMembersResult = ({ ok: true } & ImportSummary) | { ok: false; error: string };
export type PreviewMembersResult = ({ ok: true } & ImportPreview) | { ok: false; error: string };

export async function previewMembersImportAction(csvText: string): Promise<PreviewMembersResult> {
  try {
    const profile = await getProfile();
    if (!profile) return { ok: false, error: "You must be logged in to import members." };
    return { ok: true, ...await previewMemberCsv(db, profile, csvText) };
  } catch (error) {
    if (error instanceof MemberImportError) return { ok: false, error: error.message };
    console.error("Member import preview failed", error);
    return { ok: false, error: "Could not review this CSV. Please try again." };
  }
}

export async function importMembersAction(csvText: string, options: { createMissingZones?: boolean } = {}): Promise<ImportMembersResult> {
  try {
    const profile = await getProfile();
    if (!profile) return { ok: false, error: "You must be logged in to import members." };
    const result = await importMemberCsv(db, profile, csvText, options.createMissingZones === true);
    for (const path of ["/members", "/people/new", "/dashboard", "/import-export"]) revalidatePath(path);
    return { ok: true, ...result };
  } catch (error) {
    if (error instanceof MemberImportError) return { ok: false, error: error.message };
    console.error("Member import failed", error);
    return { ok: false, error: "Import could not be completed. No changes from this import were saved." };
  }
}
