/** Match every entered word anywhere in a person's searchable fields, in any order. */
export function matchesPersonSearch(query: string, ...fields: (string | null | undefined)[]): boolean {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const text = fields.filter(Boolean).join(" ").toLowerCase();
  return terms.every((term) => text.includes(term));
}
