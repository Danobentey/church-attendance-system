import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { db } from "./db";
import { auditLog, users, zones } from "./db/schema";
import { MemberImportError, normalizedName, normalizedZone, parseMemberCsv } from "./member-import";
import { personName } from "./person-name";

type ImportDatabase = Pick<typeof db, "select" | "transaction">;
type Importer = { id: string; role: string };
type Zone = { id: string; name: string; abbreviation: string };
export type ImportSummary = { created: number; skipped: number; errors: string[]; createdZones: string[] };
export type ImportPreview = {
  totalRows: number; validRows: number; withoutPhone: number; withoutEmail: number;
  singleNames: number; missingZones: string[]; errors: string[];
  sample: { line: number; name: string; zone: string }[];
};

function authorize(profile: Importer) {
  if (!["admin", "secretariat"].includes(profile.role)) throw new MemberImportError("Only admin or secretariat can import members.");
}
function zoneLookup(rows: Zone[]) {
  const result = new Map<string, Zone[]>();
  for (const row of rows) {
    const key = normalizedZone(row.name);
    result.set(key, [...(result.get(key) ?? []), row]);
  }
  return result;
}
function missingZones(names: string[], known: Map<string, Zone[]>) {
  return [...new Map(names.filter(name => !known.has(normalizedZone(name))).map(name => [normalizedZone(name), name])).values()];
}
function abbreviationFor(name: string, used: Set<string>) {
  const words = name.normalize("NFKD").replace(/[^a-zA-Z0-9]+/g, " ").trim().split(/\s+/).filter(Boolean);
  const base = (words.length > 1 ? words.map(word => word[0]).join("") : words[0]?.slice(0, 3))?.toUpperCase().slice(0, 7) || "ZONE";
  let candidate = base, suffix = 1;
  while (used.has(candidate)) {
    const number = String(++suffix);
    candidate = `${base.slice(0, 10 - number.length)}${number}`;
  }
  return candidate;
}

export async function previewMemberCsv(database: ImportDatabase, profile: Importer, csvText: string): Promise<ImportPreview> {
  authorize(profile);
  const parsed = parseMemberCsv(csvText);
  const known = zoneLookup(await database.select().from(zones));
  return {
    totalRows: parsed.totalRows, validRows: parsed.members.length,
    withoutPhone: parsed.members.filter(row => !row.phoneNumber).length,
    withoutEmail: parsed.members.filter(row => !row.email).length,
    singleNames: parsed.members.filter(row => !row.lastName).length,
    missingZones: missingZones(parsed.members.map(row => row.zoneName), known), errors: parsed.errors,
    sample: parsed.members.slice(0, 8).map(row => ({ line: row.line, name: row.fullName, zone: row.zoneName })),
  };
}

/** A transaction prevents unreported partial imports; serialized imports cannot allocate duplicate IDs. */
export async function importMemberCsv(database: ImportDatabase, profile: Importer, csvText: string, createMissingZones = false): Promise<ImportSummary> {
  authorize(profile);
  if (createMissingZones && profile.role !== "admin") throw new MemberImportError("Only admins can create missing zones.");
  const parsed = parseMemberCsv(csvText);
  if (!parsed.members.length) throw new MemberImportError(parsed.errors[0] ?? "No valid member rows were found.");
  return database.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('member-csv-import'))`);
    const knownZones = await tx.select().from(zones);
    const zoneMap = zoneLookup(knownZones);
    const missing = missingZones(parsed.members.map(row => row.zoneName), zoneMap);
    if (missing.length && !createMissingZones) throw new MemberImportError(`This file contains ${missing.length} zones that are not set up. An admin can enable creating missing zones, or create them first.`);
    const summary: ImportSummary = { created: 0, skipped: 0, errors: [...parsed.errors], createdZones: [] };
    const usedAbbreviations = new Set(knownZones.map(zone => zone.abbreviation.toUpperCase()));
    for (const name of missing) {
      let resolved: Zone | undefined;
      for (let attempt = 0; attempt < 100 && !resolved; attempt++) {
        const abbreviation = abbreviationFor(name, usedAbbreviations);
        usedAbbreviations.add(abbreviation);
        const [created] = await tx.insert(zones).values({ name, abbreviation }).onConflictDoNothing().returning();
        if (created) {
          resolved = created;
          summary.createdZones.push(created.name);
          await tx.insert(auditLog).values({ userId: profile.id, action: "zone_created", targetType: "zone", targetId: created.id, metadata: { source: "member_csv_import" } });
        } else {
          const refreshed = await tx.select().from(zones);
          for (const zone of refreshed) usedAbbreviations.add(zone.abbreviation.toUpperCase());
          const matches = refreshed.filter(zone => normalizedZone(zone.name) === normalizedZone(name));
          if (matches.length === 1) resolved = matches[0];
        }
      }
      if (!resolved) throw new MemberImportError(`Could not create zone "${name}". No rows were imported.`);
      zoneMap.set(normalizedZone(name), [resolved]);
    }

    const existing = await tx.select({ id: users.id, role: users.role, firstName: users.firstName,
      lastName: users.lastName, fullName: users.fullName, phoneNumber: users.phoneNumber,
      email: users.email, zoneId: users.zoneId, zoneIdentifier: users.zoneIdentifier }).from(users);
    const memberKey = (name: string, zoneId: string | null) => JSON.stringify([normalizedName(name), zoneId]);
    const members = new Map<string, { phoneNumber: string | null; email: string | null }[]>();
    for (const member of existing.filter(row => row.role === "member")) {
      const key = memberKey(personName(member.firstName, member.lastName, member.fullName), member.zoneId);
      members.set(key, [...(members.get(key) ?? []), member]);
    }
    const emails = new Set(existing.map(row => row.email?.toLowerCase()).filter(Boolean));
    const usedIds = new Set(existing.map(row => row.zoneIdentifier).filter(Boolean));
    const sequence = new Map<string, number>();
    const createdAudit: (typeof auditLog.$inferInsert)[] = [];
    for (const row of parsed.members) {
      const matches = zoneMap.get(normalizedZone(row.zoneName)) ?? [];
      if (matches.length !== 1) {
        summary.errors.push(`Row ${row.line}: Zone name matches multiple existing zones; resolve their names first.`);
        continue;
      }
      const zone = matches[0], key = memberKey(row.fullName, zone.id);
      const previous = members.get(key) ?? [];
      if (previous.length) {
        const conflict = previous.length > 1 || previous.some(member =>
          (member.email && row.email && member.email.toLowerCase() !== row.email.toLowerCase()) ||
          (member.phoneNumber && row.phoneNumber && member.phoneNumber !== row.phoneNumber));
        if (conflict) summary.errors.push(`Row ${row.line}: A member with this name and zone has different contact details or multiple matches. Review the existing record.`);
        else summary.skipped++;
        continue;
      }
      if (row.email && emails.has(row.email)) {
        summary.errors.push(`Row ${row.line}: Email is already used by another record. No existing record was changed.`);
        continue;
      }
      if (!sequence.has(zone.id)) {
        const suffixes = existing.filter(member => member.zoneId === zone.id && member.zoneIdentifier?.startsWith(zone.abbreviation))
          .map(member => member.zoneIdentifier!.slice(zone.abbreviation.length)).filter(suffix => /^\d+$/.test(suffix)).map(Number);
        sequence.set(zone.id, Math.max(0, ...suffixes) + 1);
      }
      let next = sequence.get(zone.id)!;
      let identifier = `${zone.abbreviation}${String(next).padStart(3, "0")}`;
      while (usedIds.has(identifier)) identifier = `${zone.abbreviation}${String(++next).padStart(3, "0")}`;
      sequence.set(zone.id, next + 1);
      const id = randomUUID();
      const [created] = await tx.insert(users).values({ id, firstName: row.firstName, lastName: row.lastName || null,
        fullName: row.fullName, phoneNumber: row.phoneNumber || null, email: row.email || null,
        zoneId: zone.id, zoneIdentifier: identifier, role: "member", status: "active" }).onConflictDoNothing().returning({ id: users.id });
      if (!created) {
        summary.errors.push(`Row ${row.line}: Email or member ID was added by another request. Review this row before retrying.`);
        continue;
      }
      summary.created++;
      usedIds.add(identifier);
      if (row.email) emails.add(row.email);
      members.set(key, [{ phoneNumber: row.phoneNumber || null, email: row.email || null }]);
      createdAudit.push({ userId: profile.id, action: "member_created", targetType: "member", targetId: id, metadata: { source: "csv_import", row: row.line } });
    }
    if (createdAudit.length) await tx.insert(auditLog).values(createdAudit);
    return summary;
  });
}
