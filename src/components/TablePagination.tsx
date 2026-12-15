import { useEffect, useId, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  PAGE_SIZE_OPTIONS,
  type PageSizeOption,
  type PaginationResult,
  getVisiblePageNumbers,
  paginateItems,
  parsePageSizeOption,
} from '../utils/pagination';

export interface TablePaginationState<T> extends PaginationResult<T> {
  setPage: (page: number) => void;
  setPageSize: (size: PageSizeOption) => void;
  goToLastPageForCount: (nextCount: number) => void;
}

export function useTablePagination<T>(
  items: readonly T[],
  initialPageSize: PageSizeOption = 10
): TablePaginationState<T> {
  const [page, setPageState] = useState<number>(1);
  const [pageSize, setPageSizeState] = useState<PageSizeOption>(initialPageSize);

  const result = useMemo(
    () => paginateItems(items, page, pageSize),
    [items, page, pageSize]
  );

  useEffect(() => {
    if (result.page !== page) {
      setPageState(result.page);
    }
  }, [result.page, page]);

  const setPage = (nextPage: number) => {
    const clamped = Math.min(Math.max(1, Math.floor(nextPage) || 1), result.totalPages);
    setPageState(clamped);
  };

  const setPageSize = (nextSize: PageSizeOption) => {
    setPageSizeState(nextSize);
    setPageState(1);
  };

  const goToLastPageForCount = (nextCount: number) => {
    if (pageSize === 'all') {
      setPageState(1);
      return;
    }
    const nextTotalPages = Math.max(1, Math.ceil(nextCount / pageSize));
    setPageState(nextTotalPages);
  };

  return {
    ...result,
    setPage,
    setPageSize,
    goToLastPageForCount,
  };
}

interface TablePaginationProps {
  page: number;
  pageSize: PageSizeOption;
  totalItems: number;
  totalPages: number;
  startItem: number;
  endItem: number;
  hasPrev: boolean;
  hasNext: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: PageSizeOption) => void;
  itemLabel?: string;
}

export function TablePagination({
  page,
  pageSize,
  totalItems,
  totalPages,
  startItem,
  endItem,
  hasPrev,
  hasNext,
  onPageChange,
  onPageSizeChange,
  itemLabel = 'data',
}: TablePaginationProps) {
  const selectId = useId();
  const visiblePages = useMemo(
    () => getVisiblePageNumbers(page, totalPages),
    [page, totalPages]
  );

  return (
    <div className="px-4 sm:px-5 py-3 border-t border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
      {/* Left: Page size filter + item range summary */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="inline-flex items-center gap-2">
          <label
            htmlFor={selectId}
            className="text-xs font-medium text-slate-600 whitespace-nowrap shrink-0"
          >
            Tampilkan
          </label>
          <select
            id={selectId}
            aria-label="Jumlah data per halaman"
            value={String(pageSize)}
            onChange={(e) => onPageSizeChange(parsePageSizeOption(e.target.value))}
            className="px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 font-mono tabular-nums cursor-pointer"
          >
            {PAGE_SIZE_OPTIONS.map((opt) => (
              <option key={String(opt)} value={String(opt)}>
                {opt === 'all' ? 'Semua' : String(opt)}
              </option>
            ))}
          </select>
        </div>

        <span aria-hidden="true" className="text-slate-300 hidden sm:inline">
          ·
        </span>

        <p className="text-xs text-slate-600 tabular-nums whitespace-nowrap">
          {totalItems === 0 ? (
            <>Menampilkan 0 {itemLabel}</>
          ) : (
            <>
              Menampilkan{' '}
              <span className="font-mono font-semibold text-slate-900">
                {startItem.toLocaleString('id-ID')}–{endItem.toLocaleString('id-ID')}
              </span>{' '}
              dari{' '}
              <span className="font-mono font-semibold text-slate-900">
                {totalItems.toLocaleString('id-ID')}
              </span>{' '}
              {itemLabel}
            </>
          )}
        </p>
      </div>

      {/* Right: Page navigation */}
      <nav
        aria-label="Navigasi halaman tabel"
        className="flex items-center gap-1 self-start sm:self-auto"
      >
        <button
          type="button"
          disabled={!hasPrev}
          onClick={() => onPageChange(page - 1)}
          aria-label="Halaman sebelumnya"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 disabled:opacity-45 disabled:hover:bg-white disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Sebelumnya</span>
        </button>

        <div className="inline-flex items-center gap-1">
          {visiblePages.map((token, idx) =>
            token === 'ellipsis' ? (
              <span
                key={`ellipsis-${idx}`}
                aria-hidden="true"
                className="px-1.5 text-slate-400 select-none font-mono"
              >
                …
              </span>
            ) : (
              <button
                key={token}
                type="button"
                onClick={() => onPageChange(token)}
                aria-label={`Halaman ${token}`}
                aria-current={token === page ? 'page' : undefined}
                className={`min-w-8 px-2 py-1.5 text-xs font-mono tabular-nums font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  token === page
                    ? 'bg-blue-700 text-white border-blue-700'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                {token}
              </button>
            )
          )}
        </div>

        <button
          type="button"
          disabled={!hasNext}
          onClick={() => onPageChange(page + 1)}
          aria-label="Halaman berikutnya"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 disabled:opacity-45 disabled:hover:bg-white disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span className="hidden md:inline">Berikutnya</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </nav>
    </div>
  );
}
