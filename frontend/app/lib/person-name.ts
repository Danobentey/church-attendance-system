/** Missing family names stay blank; never render the literal "null" in a person's name. */
export function personName(firstName: string | null | undefined, lastName?: string | null, fullName?: string | null): string {
  return fullName?.trim() || [firstName?.trim(), lastName?.trim()].filter(Boolean).join(" ");
}
