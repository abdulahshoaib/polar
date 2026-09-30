export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** Cloudflare timestamps are UTC but some omit the trailing "Z". */
export function parseCfDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/.test(value);
  const date = new Date(hasZone ? value : `${value}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}
