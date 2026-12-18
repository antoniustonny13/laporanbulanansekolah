export interface MinimalOperatorStatus {
  peran: string;
  aktif: boolean;
}

export interface BootstrapAuthStatus {
  needsSetup: boolean;
  hasAdmin: boolean;
  hasAnyOperator: boolean;
  hasSheetConnection: boolean;
  allowCustomSheetUrlOnRegister: boolean;
}

export function resolveBootstrapAuthStatus(
  operators: readonly MinimalOperatorStatus[],
  hasSheetConnection: boolean
): BootstrapAuthStatus {
  const activeOps = operators.filter((o) => o.aktif !== false);
  const hasAdmin = activeOps.some((o) => o.peran === 'admin_dinas');
  const hasAnyOperator = activeOps.length > 0;
  return {
    needsSetup: !hasAnyOperator,
    hasAdmin,
    hasAnyOperator,
    hasSheetConnection,
    // Allow supplying/updating the Google Apps Script URL during registration on:
    // 1) A fresh desktop install / server with no URL configured yet, OR
    // 2) A school-only desktop install (no local admin_dinas account).
    // Strictly disallow overriding an already-configured URL on a multi-tenant Admin server.
    allowCustomSheetUrlOnRegister: !hasSheetConnection || !hasAdmin,
  };
}

/**
 * Determines which authentication card is displayed first.
 * Admin first-run sign-up form is removed: when no accounts exist yet (needsSetup),
 * go directly to the Operator Registration form; otherwise show the Login form.
 */
export function resolveInitialAuthCardMode(needsSetup: boolean): 'register' | 'login' {
  return needsSetup ? 'register' : 'login';
}

export type RegisterSheetUrlResolution =
  | {
      ok: true;
      webAppUrl: string;
      shouldPersistGlobal: boolean;
      shouldPersistSchool: boolean;
    }
  | {
      ok: false;
      status: number;
      error: string;
    };

export function resolveRegisterSheetUrl(params: {
  configuredUrl: string;
  requestedUrl?: string;
  hasAdmin: boolean;
  validateUrlFn: (rawUrl: string) => string;
}): RegisterSheetUrlResolution {
  const cleanConfigured = String(params.configuredUrl || '').trim();
  const cleanRequested = String(params.requestedUrl || '').trim();

  if (cleanRequested) {
    // On a multi-tenant server managed by Admin Dinas with an existing Sheet URL,
    // do not allow an unauthenticated registration call to redirect to another Apps Script URL.
    if (params.hasAdmin && cleanConfigured && cleanRequested !== cleanConfigured) {
      return {
        ok: false,
        status: 403,
        error:
          'URL Google Apps Script sudah dikunci oleh Admin Dinas pada server ini dan tidak dapat diubah dari halaman registrasi.',
      };
    }

    let validated: string;
    try {
      validated = params.validateUrlFn(cleanRequested);
    } catch (err: any) {
      return {
        ok: false,
        status: 400,
        error:
          err?.message ||
          'URL Google Apps Script tidak valid. Pastikan memakai tautan resmi https://script.google.com/macros/s/.../exec.',
      };
    }

    const changed = validated !== cleanConfigured;
    return {
      ok: true,
      webAppUrl: validated,
      shouldPersistGlobal: !cleanConfigured || (!params.hasAdmin && changed),
      shouldPersistSchool: true,
    };
  }

  if (cleanConfigured) {
    let validated: string;
    try {
      validated = params.validateUrlFn(cleanConfigured);
    } catch (err: any) {
      return {
        ok: false,
        status: 400,
        error:
          err?.message ||
          'URL Google Apps Script yang tersimpan tidak valid. Perbarui URL koneksi Google Sheet terlebih dahulu.',
      };
    }
    return {
      ok: true,
      webAppUrl: validated,
      shouldPersistGlobal: false,
      shouldPersistSchool: true,
    };
  }

  return {
    ok: false,
    status: 400,
    error:
      'URL Google Apps Script belum diatur di laptop ini. Tempel URL Web App Google Apps Script dari Admin Dinas pada kolom koneksi di formulir registrasi, lalu coba tarik data lagi.',
  };
}
