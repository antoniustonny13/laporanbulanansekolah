export type NullableNumber = number | null;

export function toNum(val: number | null | undefined): number {
  return typeof val === 'number' && Number.isFinite(val) ? val : 0;
}

export function formatNumericInputValue(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) {
    return '';
  }
  return String(val);
}

export function parseBlankInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  const parsed = parseInt(trimmed, 10);
  if (Number.isNaN(parsed)) return null;
  return parsed < 0 ? 0 : parsed;
}

export function parseBlankFloat(raw: string, max?: number): number | null {
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  const parsed = parseFloat(trimmed);
  if (Number.isNaN(parsed)) return null;
  const nonNeg = parsed < 0 ? 0 : parsed;
  if (typeof max === 'number') {
    return Math.min(max, nonNeg);
  }
  return nonNeg;
}

export function formatNullableCell(val: number | null | undefined, emptyPlaceholder = '-'): string {
  if (val === null || val === undefined || !Number.isFinite(val)) {
    return emptyPlaceholder;
  }
  return String(val);
}
