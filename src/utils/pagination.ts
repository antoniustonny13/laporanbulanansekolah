export const PAGE_SIZE_OPTIONS = ['all', 10, 25, 50, 100, 150, 200] as const;

export type PageSizeOption = (typeof PAGE_SIZE_OPTIONS)[number];

export interface PaginationResult<T> {
  items: T[];
  page: number;
  pageSize: PageSizeOption;
  totalItems: number;
  totalPages: number;
  startIndex: number;
  startItem: number;
  endItem: number;
  hasPrev: boolean;
  hasNext: boolean;
}

export function parsePageSizeOption(value: string): PageSizeOption {
  if (value === 'all') return 'all';
  const parsed = Number(value);
  if (
    parsed === 10 ||
    parsed === 25 ||
    parsed === 50 ||
    parsed === 100 ||
    parsed === 150 ||
    parsed === 200
  ) {
    return parsed;
  }
  return 10;
}

export function paginateItems<T>(
  allItems: readonly T[],
  requestedPage: number,
  pageSize: PageSizeOption
): PaginationResult<T> {
  const totalItems = allItems.length;

  if (totalItems === 0) {
    return {
      items: [],
      page: 1,
      pageSize,
      totalItems: 0,
      totalPages: 1,
      startIndex: 0,
      startItem: 0,
      endItem: 0,
      hasPrev: false,
      hasNext: false,
    };
  }

  if (pageSize === 'all') {
    return {
      items: [...allItems],
      page: 1,
      pageSize,
      totalItems,
      totalPages: 1,
      startIndex: 0,
      startItem: 1,
      endItem: totalItems,
      hasPrev: false,
      hasNext: false,
    };
  }

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, Math.floor(requestedPage) || 1), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);

  return {
    items: allItems.slice(startIndex, endIndex),
    page: safePage,
    pageSize,
    totalItems,
    totalPages,
    startIndex,
    startItem: startIndex + 1,
    endItem: endIndex,
    hasPrev: safePage > 1,
    hasNext: safePage < totalPages,
  };
}

export type PageToken = number | 'ellipsis';

export function getVisiblePageNumbers(currentPage: number, totalPages: number): PageToken[] {
  if (totalPages <= 1) return [1];
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const safeCurrent = Math.min(Math.max(1, Math.floor(currentPage) || 1), totalPages);
  const pages: PageToken[] = [1];

  const left = Math.max(2, safeCurrent - 1);
  const right = Math.min(totalPages - 1, safeCurrent + 1);

  if (left > 2) {
    pages.push('ellipsis');
  }

  for (let p = left; p <= right; p += 1) {
    pages.push(p);
  }

  if (right < totalPages - 1) {
    pages.push('ellipsis');
  }

  pages.push(totalPages);
  return pages;
}
