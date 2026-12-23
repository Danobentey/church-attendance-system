"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "./db";
import { churchConfig, recurringServices } from "./db/schema";
import { getProfile } from "./auth";
import { RecurringServiceSchema, formatZodError } from "./validation";

type Result = { ok: true } | { ok: false; error: string };

function refreshServices() {
  revalidatePath("/", "layout");
}

export async function saveRecurringService(input: z.input<typeof RecurringServiceSchema>): Promise<Result> {
  const profile = await getProfile();
  if (!profile || profile.role !== "admin") return { ok: false, error: "Only admin can manage services." };
  const parsed = RecurringServiceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: formatZodError(parsed.error) };
  const { id, ...values } = parsed.data;
  try {
    return await db.transaction(async (tx): Promise<Result> => {
      if (id) {
        const rows = await tx.update(recurringServices).set(values).where(eq(recurringServices.id, id)).returning();
        if (!rows.length) return { ok: false, error: "Service no longer exists." };
        if (!values.active) {
          await tx.update(churchConfig).set({ defaultServiceId: null, defaultServiceName: null })
            .where(eq(churchConfig.defaultServiceId, id));
        }
      } else {
        await tx.insert(recurringServices).values(values);
      }
      refreshServices();
      return { ok: true };
    });
  } catch (error) {
    const e = error as { code?: string; cause?: { code?: string } };
    if ((e.cause?.code ?? e.code) === "23505") return { ok: false, error: "A service with that name already exists." };
    console.error("Saving service failed", error);
    return { ok: false, error: "Could not save the service. Please try again." };
  }
}

export async function setDefaultService(id: string): Promise<Result> {
  const profile = await getProfile();
  if (!profile || profile.role !== "admin") return { ok: false, error: "Only admin can manage services." };
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Invalid service." };
  const [service] = await db.select().from(recurringServices).where(eq(recurringServices.id, id));
  if (!service?.active) return { ok: false, error: "Choose an active service." };
  const [config] = await db.select().from(churchConfig).limit(1);
  const values = { defaultServiceId: id, defaultServiceName: service.name };
  if (config) await db.update(churchConfig).set(values).where(eq(churchConfig.id, config.id));
  else await db.insert(churchConfig).values(values);
  refreshServices();
  return { ok: true };
}
