import { Building2, Filter, PenSquare, Plus, RotateCcw } from 'lucide-react';
import {
  JENJANG_OPTIONS,
  type JenjangFilter,
  type SchoolSummaryItem,
} from '../types/report';

interface AdminFilterBarProps {
  activeJenjang: JenjangFilter;
  activeSchoolId: string;
  allSchools: SchoolSummaryItem[];
  filteredSchools: SchoolSummaryItem[];
  onChangeJenjang: (jenjang: JenjangFilter) => void;
  onChangeSchool: (schoolId: string) => void;
  onOpenNewSchool?: () => void;
  onOpenDataEntry?: () => void;
}

export function AdminFilterBar({
  activeJenjang,
  activeSchoolId,
  allSchools,
  filteredSchools,
  onChangeJenjang,
  onChangeSchool,
  onOpenNewSchool,
  onOpenDataEntry,
}: AdminFilterBarProps) {
  const jenjangTabs: { id: JenjangFilter; label: string; count: number }[] = [
    { id: 'ALL', label: 'Semua Jenjang', count: allSchools.length },
    ...JENJANG_OPTIONS.map((j) => ({
      id: j as JenjangFilter,
      label: j,
      count: allSchools.filter((s) => s.jenjang === j).length,
    })),
  ];

  const submittedCount = filteredSchools.filter((s) => s.hasDataForPeriode).length;
  const selectedSchool =
    activeSchoolId !== 'ALL'
      ? allSchools.find((s) => s.schoolId === activeSchoolId) ?? null
      : null;

  return (
    <div
      data-testid="admin-filter-bar"
      className="bg-white border border-slate-200/90 rounded-xl p-4 space-y-3 shadow-2xs"
    >
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F2544] mr-1 whitespace-nowrap">
            <Filter className="w-3.5 h-3.5 text-[#154c8a]" />
            Filter Jenjang:
          </span>
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#f0f4fa] rounded-lg border border-slate-200/80">
            {jenjangTabs.map((tab) => {
              const active = activeJenjang === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`jenjang-filter-${tab.id}`}
                  onClick={() => onChangeJenjang(tab.id)}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#0F2544] text-white shadow-xs'
                      : 'text-slate-600 hover:text-[#0F2544] hover:bg-white/90'
                  }`}
                >
                  {tab.label}{' '}
                  <span
                    className={`font-mono text-[11px] ml-0.5 ${
                      active ? 'text-teal-300' : 'text-slate-400'
                    }`}
                  >
                    ({tab.count})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-1 xl:flex-none">
            <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
            <select
              aria-label="Pilih Sekolah"
              data-testid="admin-school-select"
              value={activeSchoolId}
              onChange={(e) => onChangeSchool(e.target.value)}
              className="w-full xl:w-60 px-3 py-1.5 text-xs font-medium bg-[#f7f9fc] border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#154c8a] truncate"
            >
              <option value="ALL">
                Semua Sekolah {activeJenjang === 'ALL' ? '(Rekap)' : `${activeJenjang} (Rekap)`} ({filteredSchools.length})
              </option>
              {filteredSchools.map((s) => (
                <option key={s.schoolId} value={s.schoolId}>
                  [{s.jenjang}] {s.namaSekolah} {s.npsn ? `· ${s.npsn}` : ''} (
                  {s.hasDataForPeriode ? 'Sudah Input' : 'Belum Input'})
                </option>
              ))}
            </select>
          </div>

          {!selectedSchool && onOpenDataEntry && (
            <button
              type="button"
              data-testid="btn-buka-pengisian"
              onClick={onOpenDataEntry}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#154c8a] hover:bg-[#103b6d] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <PenSquare className="w-3.5 h-3.5" />
              Buka Pengisian Data
            </button>
          )}

          {onOpenNewSchool && (
            <button
              type="button"
              data-testid="btn-tambah-sekolah"
              onClick={onOpenNewSchool}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0d7a6c] bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Sekolah
            </button>
          )}

          {selectedSchool && (
            <button
              type="button"
              onClick={() => onChangeSchool('ALL')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Rekap
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px] text-slate-600">
        <div>
          {selectedSchool ? (
            <span>
              Mode input aktif untuk:{' '}
              <strong className="text-[#0F2544]">{selectedSchool.namaSekolah}</strong>{' '}
              <span className="font-mono text-slate-500">
                (Jenjang {selectedSchool.jenjang} · NPSN: {selectedSchool.npsn || '-'} · ID:{' '}
                {selectedSchool.schoolId})
              </span>
            </span>
          ) : (
            <span>
              Mode rekap gabungan{' '}
              <strong className="text-[#0F2544]">
                {activeJenjang === 'ALL' ? 'Seluruh Jenjang (SD, SMP, SMA, SMK)' : `Jenjang ${activeJenjang}`}
              </strong>{' '}
              — klik <strong>Buka Pengisian Data</strong> atau pilih sekolah untuk langsung mengisi laporan.
            </span>
          )}
        </div>
        <div className="font-mono tabular-nums text-slate-700">
          Status Input Periode Ini:{' '}
          <strong className="text-[#0d7a6c]">{submittedCount}</strong> / {filteredSchools.length}{' '}
          sekolah
        </div>
      </div>
    </div>
  );
}
