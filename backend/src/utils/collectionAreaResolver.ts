import { ApplicationError } from './applicationError.js';

function normalize(name: string) {
    return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

function aliases(area: string) {
    // Submission options include e.g. "Faculty ... (FCSIT/FSKTM)" and "UM Arena Complex / Varsity Stadium".
    const match = /^(.+?)\s*\(([^()]+)\)$/.exec(area.trim());
    const parts = match ? [match[1]!, match[2]!] : [area];
    return [area, ...parts, ...parts.flatMap(part => part.split('/'))].map(normalize);
}

/** Return the exact database value, including its original case and spacing. */
export function resolveCollectionArea(name: string, areas: readonly string[]) {
    const requested = typeof name === 'string' ? normalize(name) : '';
    if (!requested) {
        throw new ApplicationError('VALIDATION_ERROR', 'Provide a collection area.', 400);
    }
    const matches = [...new Set(areas)].filter(area => aliases(area).includes(requested));
    if (matches.length > 1) {
        throw new ApplicationError('CLARIFICATION_REQUIRED', 'Which collection area do you mean?', 400, { matches });
    }
    if (!matches.length) {
        throw new ApplicationError('UNKNOWN_COLLECTION_AREA', 'No approved collection area matches that name.', 400);
    }
    return matches[0]!;
}
