import { ApplicationError } from '../utils/applicationError.js';

const requestsPerMinute = 10;
const active = new Set<string>();
const attempts = new Map<string, number>();

// Per process, like report requests. Hold the slot until the work actually settles,
// even if the caller disconnects while Gemini or the database is responding.
export async function withAssistantLimit<T>(userId: string, run: () => Promise<T>): Promise<T> {
    const count = attempts.get(userId) ?? 0;
    if (active.has(userId) || count >= requestsPerMinute) {
        throw new ApplicationError('ASSISTANT_RATE_LIMIT', 'Please wait before sending another question.', 429);
    }
    if (!count) setTimeout(() => attempts.delete(userId), 60_000).unref();
    attempts.set(userId, count + 1);
    active.add(userId);
    try {
        return await run();
    } finally {
        active.delete(userId);
    }
}
