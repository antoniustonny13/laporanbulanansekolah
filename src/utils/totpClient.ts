import type { NavSection, UserRole } from '../types/report';

export function formatSecretForManualEntry(secret: string): string {
  const clean = String(secret || '')
    .toUpperCase()
    .replace(/[\s-]+/g, '');
  return clean.replace(/(.{4})(?=.)/g, '$1 ');
}

export function normalizeTotpCodeInput(raw: string): string {
  return String(raw || '').replace(/[\s-]+/g, '').trim();
}

/**
 * Determines the immediate post-login landing section so verified school operators
 * go straight to their data entry page.
 */
export function resolvePostLoginSection(peran: UserRole): NavSection {
  if (peran === 'operator_sarpras') {
    return 'sapras';
  }
  if (peran === 'operator_sekolah' || peran === 'kepala_sekolah') {
    return 'identitas';
  }
  return 'dashboard';
}
