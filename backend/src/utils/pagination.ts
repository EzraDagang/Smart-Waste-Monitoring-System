export type PaginatedData <T>= {
    data: T[]
    total: number;
}

const DEFAULT_MAX_PAGE_SIZE = 100;

/**
 * Applies 1-indexed range pagination to a Supabase query builder
 * with safety guards against invalid numbers, non-finite values, decimals, and excessive page sizes.
 */
export function applyPagination<T>(
    query: T,
    page?: number,
    pageSize?: number,
    maxPageSize = DEFAULT_MAX_PAGE_SIZE
): T {
    if (page === undefined || pageSize === undefined) return query;

    // Convert potential string/numeric inputs
    const numPage = Number(page);
    const numSize = Number(pageSize);

    // Guard against NaN, Infinity, and -Infinity
    if (!Number.isFinite(numPage) || !Number.isFinite(numSize)) return query;

    // Truncate decimals, clamp page >= 1, clamp 1 <= pageSize <= maxPageSize
    const safePage = Math.max(1, Math.trunc(numPage));
    const safePageSize = Math.min(Math.max(1, Math.trunc(numSize)), maxPageSize);

    const from = (safePage - 1) * safePageSize;
    const to = from + safePageSize - 1;

    return (query as any).range(from, to);
}