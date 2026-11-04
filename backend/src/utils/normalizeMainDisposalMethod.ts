/** Preserve omitted values; store blank or whitespace-only disposal methods as SQL NULL. */
export function normalizeMainDisposalMethod(value: string | null | undefined): string | null | undefined {
    return typeof value === 'string' && value.trim() === '' ? null : value;
}
