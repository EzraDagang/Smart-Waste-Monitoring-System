export type FilterOperator = '>' | '<' | '=' | '>=' | '<=';

export type Filter = {
    field: string;
    operator?: FilterOperator | string;
    value: any;
};

export type FilterOptions = {
    /** Fields that must ALWAYS perform exact equality matching (`.eq()`). */
    exactFields?: string[];
    /** Map UI filter field names to actual database column names (e.g., `{ date: 'created_at' }`). */
    columnMap?: Record<string, string>;
};

// Default lists used when options are omitted
const DEFAULT_EXACT_FIELDS = ['id'];

/**
 * Robust, adaptable filter builder for Supabase queries.
 * Safe to call with or without the `options` parameter.
 */
export function applyFilters<T>(
    query: T,
    filters?: Filter[],
    options?: FilterOptions
): T {
    if (!filters || filters.length === 0) return query;

    // Gracefully fallback to empty objects/defaults if `options` is undefined
    const exactFields = options?.exactFields ?? DEFAULT_EXACT_FIELDS;
    const columnMap = options?.columnMap ?? {};

    let updatedQuery: any = query;

    filters.forEach(f => {
        // Guard against empty / null / undefined values
        if (!f.field || f.value === undefined || f.value === null || f.value === '') return;

        // Resolve database column name (defaults to f.field if not present in columnMap)
        const targetColumn = columnMap[f.field] || f.field;

        // 1. Exact Equality Fields (UUIDs, Enums, Statuses, IDs)
        if (exactFields.includes(f.field)) {
            updatedQuery = updatedQuery.eq(targetColumn, f.value);
            return;
        }

        // 2. Boolean Value Coercion ("true" / "false")
        if (f.value === 'true' || f.value === 'false') {
            updatedQuery = updatedQuery.eq(targetColumn, f.value === 'true');
            return;
        }

        // 3. Special Date Handling (Expands 'YYYY-MM-DD' into full-day timestamps)
        if (f.field === 'date' || f.field.endsWith('_at')) {
            if (f.field === 'date' && f.operator === '>=') {
                updatedQuery = updatedQuery.gte(targetColumn, f.value);
            } else if (f.field === 'date' && f.operator === '<=') {
                updatedQuery = updatedQuery.lte(targetColumn, f.value);
            } else if (f.operator === '>') {
                updatedQuery = updatedQuery.gt(targetColumn, `${f.value}T23:59:59`);
            } else if (f.operator === '<') {
                updatedQuery = updatedQuery.lt(targetColumn, `${f.value}T00:00:00`);
            } else {
                // Default to full-day range match if no operator or operator is '='
                updatedQuery = updatedQuery
                    .gte(targetColumn, `${f.value}T00:00:00`)
                    .lte(targetColumn, `${f.value}T23:59:59`);
            }
            return;
        }

        // 4. Comparison Operators (>, <, =, >=, <=)
        if (f.operator === '>') updatedQuery = updatedQuery.gt(targetColumn, f.value);
        else if (f.operator === '<') updatedQuery = updatedQuery.lt(targetColumn, f.value);
        else if (f.operator === '>=') updatedQuery = updatedQuery.gte(targetColumn, f.value);
        else if (f.operator === '<=') updatedQuery = updatedQuery.lte(targetColumn, f.value);
        else if (f.operator === '=') updatedQuery = updatedQuery.eq(targetColumn, f.value);

        // 5. Default Fallback: Partial Text Match (ilike)
        else {
            updatedQuery = updatedQuery.ilike(targetColumn, `%${f.value}%`);
        }
    });

    return updatedQuery;
}
