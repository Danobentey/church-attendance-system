"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { importMembersAction, previewMembersImportAction } from "@/app/lib/import-actions";
import type { ImportMembersResult } from "@/app/lib/import-actions";
import type { ImportPreview } from "@/app/lib/member-import-store";
import { MAX_CSV_BYTES } from "@/app/lib/validation";
import { primaryButton, secondaryButton } from "../../_components/ui/PageHeader";

function RowErrors({ errors }: { errors: string[] }) {
  if (!errors.length) return null;
  return <details className="mt-3"><summary className="cursor-pointer py-2 font-medium">{errors.length} rows need attention</summary>
    <div className="max-h-64 overflow-auto rounded-lg border border-amber-200 bg-amber-50 p-3" role="region" aria-label="Import row errors" tabIndex={0}>
      <ul className="list-inside list-disc space-y-2 text-sm text-amber-900">{errors.map((error, i) => <li key={i}>{error}</li>)}</ul>
    </div></details>;
}

export default function MemberCsvImport({ canCreateZones }: { canCreateZones: boolean }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [busy, setBusy] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [createMissingZones, setCreateMissingZones] = useState(canCreateZones);
  const [result, setResult] = useState<ImportMembersResult | null>(null);
  useEffect(() => { if (preview) headingRef.current?.focus(); }, [preview]);

  async function review() {
    const file = fileRef.current?.files?.[0];
    if (!file) { setResult({ ok: false, error: "Choose a CSV file first." }); fileRef.current?.focus(); return; }
    if (file.size > MAX_CSV_BYTES) { setResult({ ok: false, error: "CSV file is too large. Maximum size is 500 KB." }); return; }
    setBusy(true); setResult(null);
    try {
      const text = await file.text();
      const response = await previewMembersImportAction(text);
      if (response.ok) { setCsvText(text); setPreview(response); }
      else setResult(response);
    } catch { setResult({ ok: false, error: "Could not read this file. Choose a UTF-8 CSV and try again." }); }
    finally { setBusy(false); }
  }

  async function save() {
    setBusy(true); setResult(null);
    try {
      const response = await importMembersAction(csvText, { createMissingZones: canCreateZones && createMissingZones });
      setResult(response);
      if (response.ok) {
        setPreview(null); setCsvText("");
        if (fileRef.current) fileRef.current.value = "";
        router.refresh();
      }
    } catch { setResult({ ok: false, error: "Import could not be completed. Review the file and try again." }); }
    finally { setBusy(false); }
  }

  return <section className="surface p-5 sm:p-6" aria-labelledby="members-import-heading">
    <h2 id="members-import-heading" className="text-base font-semibold">Import members</h2>
    <p className="mt-2 text-sm leading-6 text-zinc-600">Upload member names, contact details, and zones. Last names, phone numbers, and emails can be blank.</p>
    <a href="/api/export/members-template" className={`${secondaryButton} mt-4`}>Download template</a>
    <form method="post" aria-labelledby="members-import-heading" className="mt-5" onSubmit={event => { event.preventDefault(); void (preview ? save() : review()); }}>
      <fieldset disabled={busy} className="grid gap-4"><legend className="sr-only">Member CSV import</legend>
        <div><label htmlFor="members-csv" className="field-label">Member CSV file (required)</label>
          <p id="import-file-help" className="field-help mb-2">UTF-8 CSV, up to 500 KB. Use first_name, last_name, full_name, phone_number, email, and zone_name. First or full name and zone are required.</p>
          <input ref={fileRef} id="members-csv" name="members_csv" type="file" accept=".csv,text/csv" required aria-describedby="import-file-help"
            onChange={() => { setPreview(null); setCsvText(""); setResult(null); }} className="w-full min-w-0 rounded-lg border border-zinc-400 bg-white p-3 text-sm" />
        </div>
        {preview && <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4">
          <h3 ref={headingRef} tabIndex={-1} className="font-semibold">Review {preview.totalRows} member rows</h3>
          <p className="mt-2 text-sm text-zinc-600">{preview.validRows} rows have valid data. Existing members with the same name and zone are skipped. Conflicting contacts are reported.</p>
          <p className="mt-2 text-sm text-zinc-600">{preview.withoutPhone} without a phone, {preview.withoutEmail} without an email, and {preview.singleNames} without a last name. Missing values stay blank.</p>
          {preview.missingZones.length > 0 && <div className="mt-4">
            <details><summary className="cursor-pointer py-2 text-sm font-medium">{preview.missingZones.length} zones are not set up</summary><ul className="mt-1 list-inside list-disc space-y-1 text-sm text-zinc-600">{preview.missingZones.map(zone => <li key={zone}>{zone}</li>)}</ul></details>
            {canCreateZones ? <div className="mt-2 flex min-h-12 items-start gap-3"><input id="import-create-zones" name="create_missing_zones" type="checkbox" checked={createMissingZones} onChange={event => setCreateMissingZones(event.target.checked)} className="mt-1 h-5 w-5 shrink-0" /><label htmlFor="import-create-zones" className="text-sm leading-6">Create these missing zones during import. Unique zone abbreviations and member IDs will be assigned.</label></div> : <p className="mt-2 text-sm text-amber-800">An admin must create these zones before this file can be imported.</p>}
          </div>}
          {preview.sample.length > 0 && <details className="mt-3"><summary className="cursor-pointer py-2 text-sm font-medium">Preview the first {preview.sample.length} valid rows</summary><div className="table-scroll mt-2" tabIndex={0} role="region" aria-label="Member import preview"><table className="data-table"><caption className="sr-only">Member import sample</caption><thead><tr><th scope="col">Name</th><th scope="col">Zone</th></tr></thead><tbody>{preview.sample.map(row => <tr key={row.line}><td>{row.name}</td><td>{row.zone}</td></tr>)}</tbody></table></div></details>}
          <RowErrors errors={preview.errors} />
        </div>}
        <div className="flex flex-wrap gap-3">
          {(!preview || preview.validRows > 0) && <button type="submit" className={primaryButton}>{busy ? (preview ? "Importing…" : "Reviewing…") : preview ? `Import ${preview.validRows} valid rows` : "Review file"}</button>}
          {preview && <button type="button" className={secondaryButton} onClick={() => { setPreview(null); setCsvText(""); setResult(null); fileRef.current?.focus(); }}>Choose another file</button>}
        </div>
      </fieldset>
    </form>
    <div className="mt-4" aria-live="polite" aria-atomic="true">
      {result && (result.ok ? <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-sm"><p className="font-semibold">Created {result.created} members. Skipped {result.skipped} existing members.</p>{result.createdZones.length > 0 && <p className="mt-2 text-zinc-600">Created {result.createdZones.length} zones: {result.createdZones.join(", ")}.</p>}<RowErrors errors={result.errors} /></div> : <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{result.error}</p>)}
    </div>
  </section>;
}
