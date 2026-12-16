import { useEffect } from 'react';
import { CheckCircle2, X, ArrowRight } from 'lucide-react';
import type { LoginSuccessPopupData } from '../utils/loginPopup';

interface LoginSuccessPopupProps {
  data: LoginSuccessPopupData | null;
  onClose: () => void;
}

export function LoginSuccessPopup({ data, onClose }: LoginSuccessPopupProps) {
  useEffect(() => {
    if (!data) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [data, onClose]);

  if (!data) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#0b192e]/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-success-popup-title"
      data-testid="login-success-popup"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden animate-[popupIn_180ms_cubic-bezier(0.16,1,0.3,1)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Institutional Header Strip */}
        <div className="bg-gradient-to-r from-[#0F2544] to-[#163B6B] px-6 py-5 text-white flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-teal-400/15 border border-teal-300/30 text-teal-300 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="login-success-popup-title"
                className="text-base font-bold tracking-tight text-white"
              >
                {data.title}
              </h2>
              <p className="text-xs text-slate-200 mt-0.5 leading-relaxed">
                {data.greeting}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup popup login berhasil"
            className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body Details */}
        <div className="px-6 py-5 space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">{data.subtitle}</p>

          <dl className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl bg-[#f7f9fc] px-4">
            <div className="py-2.5 flex items-center justify-between gap-4 text-xs">
              <dt className="text-slate-500 shrink-0">Peran Akses</dt>
              <dd className="font-semibold text-[#0F2544] text-right truncate">
                {data.roleLabel}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4 text-xs">
              <dt className="text-slate-500 shrink-0">Username</dt>
              <dd className="font-mono font-medium text-slate-800 text-right truncate">
                @{data.username}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4 text-xs">
              <dt className="text-slate-500 shrink-0">Satuan Pendidikan</dt>
              <dd className="font-medium text-slate-800 text-right truncate">
                {data.schoolLabel}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4 text-xs">
              <dt className="text-slate-500 shrink-0">Periode Aktif</dt>
              <dd className="font-mono font-medium text-teal-800 text-right whitespace-nowrap">
                {data.periodeLabel}
              </dd>
            </div>
          </dl>

          {data.extraNote && (
            <p className="text-xs text-teal-900 bg-teal-50/80 border border-teal-200/80 rounded-lg px-3.5 py-2.5 leading-relaxed">
              {data.extraNote}
            </p>
          )}
        </div>

        {/* Footer Action */}
        <div className="px-6 py-4 bg-slate-50/80 border-t border-slate-100 flex items-center justify-end">
          <button
            type="button"
            autoFocus
            onClick={onClose}
            data-testid="login-success-continue-btn"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#154c8a] hover:bg-[#103b6d] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <span>Mulai Bekerja</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
