import { useState, useEffect } from 'react';
import { X, Copy, Check, FileSpreadsheet, AlertCircle } from 'lucide-react';
import { type SheetSyncConfig } from '../types/report';
import { buildAppsScriptTemplate, saveSheetConfig } from '../services/apiClient';

interface SheetSyncModalProps {
  open: boolean;
  config: SheetSyncConfig;
  canConfigure: boolean;
  showConnectionGuide?: boolean;
  schoolId?: string;
  onSaved: (next: SheetSyncConfig) => void;
  onClose: () => void;
}

export function SheetSyncModal({
  open,
  config,
  canConfigure,
  showConnectionGuide = false,
  schoolId,
  onSaved,
  onClose,
}: SheetSyncModalProps) {
  const [title, setTitle] = useState(config.spreadsheetTitle || '');
  const [sheetUrl, setSheetUrl] = useState(config.spreadsheetUrl || '');
  const [webAppUrl, setWebAppUrl] = useState(config.webAppUrl || '');
  const [copied, setCopied] = useState(false);
  const [showScript, setShowScript] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTitle(config.spreadsheetTitle || 'Database Laporan Bulanan Satuan Pendidikan');
      setSheetUrl(config.spreadsheetUrl || '');
      setWebAppUrl(config.webAppUrl || '');
      setShowScript(false);
      setError(null);
    }
  }, [open, config]);

  if (!open) return null;

  const scriptCode = buildAppsScriptTemplate(sheetUrl);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(scriptCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback ignored
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canConfigure) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await saveSheetConfig({
        spreadsheetTitle: title,
        spreadsheetUrl: sheetUrl,
        webAppUrl,
        schoolId,
      });
      onSaved(saved);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Gagal menyimpan pengaturan Google Sheets.');
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-50';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-blue-700" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Pengaturan Sinkronisasi Google Sheets
              </h2>
              <p className="text-xs text-slate-500">
                Tarik &amp; kirim data ke Google Sheets menggunakan Google Apps Script tanpa login Google.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5">
          {error && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nama Database Spreadsheet
              </label>
              <input
                type="text"
                disabled={!canConfigure}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Database Laporan Bulanan SDN 01"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                URL Google Apps Script Web App (Wajib untuk Tarik/Kirim Data)
              </label>
              <input
                type="url"
                disabled={!canConfigure}
                value={webAppUrl}
                onChange={(e) => setWebAppUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                className={`${inputClass} font-mono text-xs`}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tautan Google Spreadsheet (Opsional — untuk membuka langsung dari Dashboard)
              </label>
              <input
                type="url"
                disabled={!canConfigure}
                value={sheetUrl}
                onChange={(e) => setSheetUrl(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className={`${inputClass} font-mono text-xs`}
              />
            </div>
          </div>

          {showConnectionGuide && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-slate-900">
                  Panduan Koneksi Google Sheets (3 Langkah Singkat)
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowScript((v) => !v)}
                    className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md cursor-pointer"
                  >
                    {showScript ? 'Sembunyikan Kode' : 'Lihat Kode Script'}
                  </button>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Kode Disalin' : 'Salin Kode Apps Script'}
                  </button>
                </div>
              </div>
              <ol className="list-decimal list-inside text-xs text-slate-600 space-y-1">
                <li>Buka Google Spreadsheet sekolah Anda, lalu pilih menu <strong>Ekstensi → Apps Script</strong>.</li>
                <li>Hapus seluruh isi lama di <span className="font-mono">Code.gs</span> (<strong>Ctrl+A</strong> lalu <strong>Delete</strong>), salin &amp; tempel kode Apps Script SIMLAPOR, pilih fungsi <span className="font-mono font-semibold text-slate-800">setupSheets</span> lalu klik <strong>Jalankan (Run)</strong> sekali untuk otorisasi dan membuat seluruh tab otomatis.</li>
                <li>Klik <strong>Terapkan (Deploy) → Deployment Baru → Aplikasi Web</strong> (Jalankan sebagai: <em>Saya</em>, Akses: <em>Siapa saja / Anyone</em>), lalu tempelkan URL Web App (<span className="font-mono">https://script.google.com/macros/s/.../exec</span>) di kolom atas dan simpan. Jika memperbarui kode lama, pilih <strong>Terapkan → Kelola deployment → Edit → Versi baru</strong> agar pembaruan langsung aktif.</li>
              </ol>
              <p className="text-[11px] text-slate-600 bg-white border border-slate-200 rounded-md px-3 py-2">
                Pembaruan <span className="font-mono">Code.gs</span> juga mengaktifkan penyimpanan kata sandi terenkripsi akun operator di Google Sheet agar sekolah dapat langsung melakukan <strong>Registrasi Sekolah &amp; Tarik Data</strong>. Setelah memperbarui deployment, klik <strong>Sinkronkan Akun ke Sheet</strong> pada menu <strong>Manajemen Pengguna</strong>.
              </p>

              {showScript && (
                <pre className="p-3 bg-slate-900 text-slate-100 rounded-lg text-[11px] font-mono overflow-x-auto max-h-56">
                  {scriptCode}
                </pre>
              )}
            </div>
          )}

          <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              Tutup
            </button>
            {canConfigure && (
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Menyimpan...' : 'Simpan Koneksi Sheet'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
