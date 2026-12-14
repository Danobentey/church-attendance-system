const phoneLike = /^[\d\s+\-()]+$/;

export function csvCell(value: string | number | null | undefined): string {
  let s = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(s) && !phoneLike.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}
