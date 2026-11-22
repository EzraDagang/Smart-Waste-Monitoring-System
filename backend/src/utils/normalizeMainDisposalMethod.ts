//Change empty string to null because disposal method enum in db doesnt allow empty strings
export function normalizeMainDisposalMethod(value: string | null | undefined): string | null | undefined {
    return typeof value === 'string' && value.trim() === '' ? null : value;
}
