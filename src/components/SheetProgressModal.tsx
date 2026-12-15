import { useState, useRef, useCallback, useEffect } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Loader2,
  DownloadCloud,
  UploadCloud,
  X,
  Circle,
  ArrowLeft,
} from 'lucide-react';
import {
  type SheetSyncBreakdown,
  type SheetSyncMode,
  type SyncProgressStep,
  buildPendingSyncSteps,
  computeStepPercent,
} from '../utils/sheetSyncProgress';

export type SyncModalPhase = 'idle' | 'running' | 'animating' | 'success' | 'error';

export interface SheetSyncProgressState {
  open: boolean;
  mode: SheetSyncMode;
  phase: SyncModalPhase;
  progress: number;
  steps: SyncProgressStep[];
  subtitle: string;
  breakdown: SheetSyncBreakdown | null;
  successMessage: string;
  errorMessage: string | null;
}

export function useSheetSyncProgress() {
  const [state, setState] = useState<SheetSyncProgressState>({
    open: false,
    mode: 'pull',
    phase: 'idle',
    progress: 0,
    steps: [],
    subtitle: '',
    breakdown: null,
    successMessage: '',
    errorMessage: null,
  });

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearTimer();
  }, [clearTimer]);

  const start = useCallback(
    (mode: SheetSyncMode, subtitle = '') => {
      clearTimer();
      const initialSteps = buildPendingSyncSteps(mode);
      setState({
        open: true,
        mode,
        phase: 'running',
        progress: 8,
        steps: initialSteps,
        subtitle,
        breakdown: null,
        successMessage: '',
        errorMessage: null,
      });

      timerRef.current = setInterval(() => {
        setState((prev) => {
          if (prev.phase !== 'running') return prev;
          const nextProg = Math.min(28, prev.progress + 3);
          return { ...prev, progress: nextProg };
        });
      }, 350);
    },
    [clearTimer]
  );

  const fail = useCallback(
    (message: string) => {
      clearTimer();
      setState((prev) => ({
        ...prev,
        phase: 'error',
        errorMessage: message,
        steps: prev.steps.map((s) => (s.status === 'active' ? { ...s, status: 'error' } : s)),
      }));
    },
    [clearTimer]
  );

  const complete = useCallback(
    (breakdown: SheetSyncBreakdown, customSuccessMessage?: string) => {
      clearTimer();
      const firstLabel =
        breakdown.mode === 'register_pull'
          ? 'Verifikasi Akun, NPSN & ID Sekolah'
          : breakdown.mode === 'pull'
            ? 'Menghubungkan ke Google Sheets'
            : 'Menyiapkan & Mengirim ke Google Sheets';

      const firstStep: SyncProgressStep = {
        key: 'init',
        label: firstLabel,
        tabName: breakdown.mode === 'register_pull' ? 'Terverifikasi' : 'Apps Script',
        detail: breakdown.spreadsheetTitle
          ? `Terhubung: ${breakdown.spreadsheetTitle}`
          : 'Koneksi Google Sheet berhasil',
        status: 'done',
      };

      const itemSteps: SyncProgressStep[] = breakdown.items.map((item, idx) => ({
        key: item.key,
        label: item.label,
        tabName: item.tabName,
        detail: item.detail,
        status: idx === 0 ? 'active' : 'pending',
      }));

      const fullSteps = [firstStep, ...itemSteps];
      const total = fullSteps.length;

      const defaultSuccessMsg =
        breakdown.mode === 'push'
          ? `Seluruh data laporan ${breakdown.schoolName} (${breakdown.periodeLabel}) berhasil dikirim ke Google Sheets.`
          : breakdown.pulledSchoolsCount && breakdown.pulledSchoolsCount > 1
            ? `Data ${breakdown.pulledSchoolsCount} satuan pendidikan (${breakdown.periodeLabel}) berhasil ditarik 100% dari Google Sheets.`
            : `Seluruh data ${breakdown.schoolName} (${breakdown.periodeLabel}) berhasil ditarik 100% dari Google Sheets.`;

      setState((prev) => ({
        ...prev,
        open: true,
        mode: breakdown.mode,
        phase: 'animating',
        progress: computeStepPercent(1, total),
        steps: fullSteps,
        breakdown,
        successMessage: customSuccessMessage || defaultSuccessMsg,
        errorMessage: null,
      }));

      let completedIdx = 1; // index 0 is already done
      timerRef.current = setInterval(() => {
        completedIdx += 1;
        if (completedIdx >= total) {
          clearTimer();
          setState((prev) => ({
            ...prev,
            phase: 'success',
            progress: 100,
            steps: prev.steps.map((s) => ({ ...s, status: 'done' })),
          }));
          return;
        }
        setState((prev) => ({
          ...prev,
          progress: computeStepPercent(completedIdx, total),
          steps: prev.steps.map((s, idx) => {
            if (idx < completedIdx) return { ...s, status: 'done' };
            if (idx === completedIdx) return { ...s, status: 'active' };
            return { ...s, status: 'pending' };
          }),
        }));
      }, 130);
    },
    [clearTimer]
  );

  const close = useCallback(() => {
    clearTimer();
    setState((prev) => ({ ...prev, open: false, phase: 'idle' }));
  }, [clearTimer]);

  return { state, start, fail, complete, close };
}

interface SheetProgressModalProps {
  state: SheetSyncProgressState;
  confirmLabel?: string;
  onConfirmClose: () => void;
}

export function SheetProgressModal({
  state,
  confirmLabel,
  onConfirmClose,
}: SheetProgressModalProps) {
  if (!state.open) return null;

  const isPush = state.mode === 'push';
  const isRegister = state.mode === 'register_pull';
  const isBusy = state.phase === 'running' || state.phase === 'animating';
  const isSuccess = state.phase === 'success';
  const isError = state.phase === 'error';

  const headingTitle = isPush
    ? isSuccess
      ? 'Pengiriman Data ke Google Sheet Selesai'
      : isError
        ? 'Pengiriman Data Gagal'
        : 'Mengirim Data ke Google Sheet...'
    : isRegister
      ? isSuccess
        ? 'Registrasi & Penarikan Data Selesai'
        : isError
          ? 'Registrasi & Penarikan Data Gagal'
          : 'Menarik Data Sekolah dari Google Sheet...'
      : isSuccess
        ? 'Penarikan Data dari Google Sheet Selesai'
        : isError
          ? 'Penarikan Data Gagal'
          : 'Menarik Data dari Google Sheet...';

  const actionButtonLabel =
    confirmLabel ||
    (isRegister && isSuccess
      ? 'Kembali ke Halaman Login'
      : isSuccess
        ? 'Selesai & Tutup'
        : 'Tutup');

  const completedSteps = state.steps.filter((s) => s.status === 'done').length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-progress-modal-title"
      data-testid="sheet-progress-modal"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                isSuccess
                  ? 'bg-emerald-50 text-emerald-700'
                  : isError
                    ? 'bg-red-50 text-red-700'
                    : 'bg-blue-50 text-blue-700'
              }`}
            >
              {isSuccess ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : isError ? (
                <AlertCircle className="w-5 h-5" />
              ) : isPush ? (
                <UploadCloud className="w-5 h-5" />
              ) : (
                <DownloadCloud className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 id="sheet-progress-modal-title" className="text-base font-bold text-slate-900">
                {headingTitle}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {state.subtitle ||
                  (state.breakdown
                    ? `${state.breakdown.schoolName} · Periode ${state.breakdown.periodeLabel}`
                    : isPush
                      ? 'Menyinkronkan seluruh tab laporan ke Google Sheets'
                      : 'Membaca data resmi dari tab Google Sheets')}
              </p>
            </div>
          </div>
          {!isBusy && (
            <button
              type="button"
              onClick={onConfirmClose}
              aria-label="Tutup jendela progres"
              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Progress Bar */}
        <div className="px-6 pt-5 pb-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700">
              {isSuccess
                ? isPush
                  ? 'Seluruh data berhasil dikirim'
                  : 'Seluruh data berhasil ditarik'
                : isError
                  ? 'Proses terhenti'
                  : isPush
                    ? 'Progres pengiriman data'
                    : 'Progres penarikan data'}
            </span>
            <span
              data-testid="sheet-progress-percent"
              className={`font-mono font-bold tabular-nums text-sm ${
                isSuccess
                  ? 'text-emerald-700'
                  : isError
                    ? 'text-red-700'
                    : 'text-blue-700'
              }`}
            >
              {state.progress}%
            </span>
          </div>
          <div
            className="w-full h-3 bg-slate-100 rounded-full overflow-hidden border border-slate-200"
            role="progressbar"
            aria-valuenow={state.progress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className={`h-full rounded-full transition-all duration-200 ${
                isSuccess
                  ? 'bg-emerald-600'
                  : isError
                    ? 'bg-red-600'
                    : 'bg-blue-700'
              }`}
              style={{ width: `${state.progress}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>
              {completedSteps} dari {state.steps.length} bagian data{' '}
              {isPush ? 'dikirim' : 'ditarik'}
            </span>
            {state.breakdown?.spreadsheetTitle && (
              <span className="font-mono truncate max-w-[240px]">
                {state.breakdown.spreadsheetTitle}
              </span>
            )}
          </div>
        </div>

        {/* Itemized Data List */}
        <div className="px-6 py-2 overflow-y-auto flex-1">
          <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 bg-slate-50/40">
            {state.steps.map((step) => (
              <div
                key={step.key}
                className={`px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs transition-colors ${
                  step.status === 'active'
                    ? 'bg-blue-50/70'
                    : step.status === 'error'
                      ? 'bg-red-50/70'
                      : ''
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {step.status === 'done' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : step.status === 'active' ? (
                    <Loader2 className="w-4 h-4 text-blue-700 animate-spin shrink-0" />
                  ) : step.status === 'error' ? (
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  ) : (
                    <Circle className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div
                      className={`font-medium truncate ${
                        step.status === 'done'
                          ? 'text-slate-900'
                          : step.status === 'active'
                            ? 'text-blue-900 font-semibold'
                            : step.status === 'error'
                              ? 'text-red-800 font-semibold'
                              : 'text-slate-500'
                      }`}
                    >
                      {step.label}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">{step.tabName}</div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  {step.detail ? (
                    <span
                      className={`text-[11px] font-mono tabular-nums ${
                        step.status === 'done'
                          ? 'text-emerald-800 font-semibold'
                          : step.status === 'active'
                            ? 'text-blue-700'
                            : 'text-slate-500'
                      }`}
                    >
                      {step.detail}
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-400">
                      {step.status === 'pending'
                        ? 'Menunggu'
                        : step.status === 'active'
                          ? isPush
                            ? 'Mengirim...'
                            : 'Menarik...'
                          : '-'}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Popup Message Banner (Success at 100% or Error) */}
        <div className="px-6 py-4 border-t border-slate-200 space-y-3 bg-white">
          {isSuccess && (
            <div
              role="status"
              data-testid="sheet-sync-success-popup"
              className="flex items-start gap-2.5 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-bold text-emerald-900">
                  {isPush
                    ? 'Data Berhasil Dikirim ke Google Sheet!'
                    : 'Data Berhasil Ditarik dari Google Sheet!'}
                </p>
                <p className="text-emerald-800 leading-relaxed">{state.successMessage}</p>
              </div>
            </div>
          )}

          {isError && state.errorMessage && (
            <div
              role="alert"
              data-testid="sheet-sync-error-popup"
              className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-bold text-red-900">
                  {isPush ? 'Gagal Mengirim Data' : 'Gagal Menarik Data'}
                </p>
                <p className="text-red-800 leading-relaxed">{state.errorMessage}</p>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            {isBusy ? (
              <span className="inline-flex items-center gap-2 text-xs text-slate-500 py-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-700" />
                Mohon tunggu hingga proses mencapai 100%...
              </span>
            ) : (
              <button
                type="button"
                onClick={onConfirmClose}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  isSuccess
                    ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                    : 'bg-slate-800 hover:bg-slate-900 text-white'
                }`}
              >
                {isRegister && isSuccess && <ArrowLeft className="w-3.5 h-3.5" />}
                <span>{actionButtonLabel}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
