export type PaginatedData <T>= {
    data: T[]
    total: number;
}

const DEFAULT_MAX_PAGE_SIZE = 100;

/**
 * Applies 1-indexed range pagination to a Supabase query builder
 * with a safety cap on maximum page size.
 */
export function applyPagination<T>(
    query: T,
    page?: number,
    pageSize?: number,
    maxPageSize = DEFAULT_MAX_PAGE_SIZE
): T {
    if (page === undefined || pageSize === undefined) return query;

    // Convert potential string/numeric inputs and fallback if NaN
    const numPage = Number(page);
    const numSize = Number(pageSize);

    if (Number.isNaN(numPage) || Number.isNaN(numSize)) return query;

    // Safety guards: clamp page >= 1, clamp 1 <= pageSize <= maxPageSize
    const safePage = Math.max(1, numPage);
    const safePageSize = Math.min(Math.max(1, numSize), maxPageSize);

    const from = (safePage - 1) * safePageSize;
    const to = from + safePageSize - 1;

    return (query as any).range(from, to);
}
