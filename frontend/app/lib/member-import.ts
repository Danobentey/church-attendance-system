import { z } from "zod";
import { CreateMemberSchema, MAX_CSV_BYTES } from "./validation";
import { personName } from "./person-name";

export const MEMBER_CSV_HEADER = "first_name,last_name,full_name,phone_number,email,zone_name";
export class MemberImportError extends Error {}
export type CsvRecord = { line: number; cells: string[] };

/** RFC 4180 records, including BOM, escaped quotes, CRLF and quoted multiline fields. */
export function readCsvRecords(source: string): CsvRecord[] {
  const records: CsvRecord[] = [];
  const input = source.replace(/^\uFEFF/, "");
  let cells: string[] = [], field = "", quoted = false, closed = false, line = 1, start = 1;
  function endField() { cells.push(field.trim()); field = ""; closed = false; }
  function endRecord() {
    endField();
    if (cells.some(Boolean)) records.push({ line: start, cells });
    cells = [];
    start = line + 1;
  }
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (quoted) {
      if (char === '"') {
        if (input[i + 1] === '"') { field += '"'; i++; }
        else { quoted = false; closed = true; }
      } else if (char === '\r' || char === '\n') {
        if (char === '\r' && input[i + 1] === '\n') i++;
        field += '\n'; line++;
      } else field += char;
    } else if (char === ',') endField();
    else if (char === '\r' || char === '\n') {
      if (char === '\r' && input[i + 1] === '\n') i++;
      endRecord(); line++;
    } else if (closed) {
      if (!/\s/.test(char)) throw new MemberImportError(`Row ${line}: Unexpected text after a closing quote.`);
    } else if (char === '"') {
      if (field.trim()) throw new MemberImportError(`Row ${line}: Quotes must surround the whole field.`);
      field = ""; quoted = true;
    } else field += char;
  }
  if (quoted) throw new MemberImportError(`Row ${start}: A quoted field was not closed.`);
  if (field || cells.length || closed) endRecord();
  return records;
}

export function normalizedZone(name: string): string {
  return name.normalize("NFKC").trim().replace(/\s+/g, " ").replace(/\s*([/-])\s*/g, "$1").toLowerCase();
}
export function normalizedName(name: string): string {
  return name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

const memberRow = CreateMemberSchema.pick({ firstName: true, lastName: true, phoneNumber: true, email: true })
  .extend({ fullName: z.string().min(1).max(255), zoneName: z.string().min(1, "Zone is required").max(100) });
export type ImportMember = z.infer<typeof memberRow> & { line: number };
export type ParsedMembers = { totalRows: number; members: ImportMember[]; errors: string[] };

export function parseMemberCsv(csvText: string): ParsedMembers {
  if (typeof csvText !== "string" || !csvText.trim()) throw new MemberImportError("Choose a CSV file containing member records.");
  if (new TextEncoder().encode(csvText).byteLength > MAX_CSV_BYTES) throw new MemberImportError("CSV file is too large. Maximum size is 500 KB.");
  const records = readCsvRecords(csvText);
  if (records.length < 2) throw new MemberImportError("CSV has no data rows.");
  const aliases: Record<string, string> = { phone: "phone_number", zone: "zone_name" };
  const headers = records[0].cells.map(cell => {
    const name = cell.toLowerCase().replace(/[\s-]+/g, "_");
    return aliases[name] ?? name;
  });
  if (new Set(headers).size !== headers.length) throw new MemberImportError("CSV contains duplicate column headings.");
  if ((!headers.includes("first_name") && !headers.includes("full_name")) || !headers.includes("zone_name")) {
    throw new MemberImportError("CSV needs first_name or full_name, and zone_name. Last name, phone and email can be blank.");
  }
  const members: ImportMember[] = [], errors: string[] = [];
  for (const record of records.slice(1)) {
    if (record.cells.length !== headers.length) {
      errors.push(`Row ${record.line}: Expected ${headers.length} fields; found ${record.cells.length}.`);
      continue;
    }
    const get = (name: string) => record.cells[headers.indexOf(name)] ?? "";
    let firstName = get("first_name"), lastName = get("last_name");
    const fullName = get("full_name") || personName(firstName, lastName);
    if (!firstName && fullName) {
      const words = fullName.split(/\s+/);
      firstName = words.length > 1 ? words.slice(0, -1).join(" ") : words[0];
      lastName ||= words.length > 1 ? words[words.length - 1] : "";
    }
    const result = memberRow.safeParse({ firstName, lastName, fullName, phoneNumber: get("phone_number"), email: get("email").toLowerCase(), zoneName: get("zone_name") });
    if (!result.success) {
      errors.push(`Row ${record.line}: ${result.error.issues.map(issue => issue.message).join(". ")}`);
    } else members.push({ ...result.data, line: record.line });
  }
  return { totalRows: records.length - 1, members, errors };
}
