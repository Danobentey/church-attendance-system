export function resolveServiceId(options: readonly { id: string }[], remembered: string, preferred?: string | null): string {
  if (options.some((s) => s.id === remembered)) return remembered;
  if (preferred && options.some((s) => s.id === preferred)) return preferred;
  return options[0]?.id ?? "";
}
