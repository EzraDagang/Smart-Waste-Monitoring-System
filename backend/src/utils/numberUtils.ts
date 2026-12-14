import { ApplicationError } from './applicationError.js';
import { LogLevels, logService } from './logger.js';

/** Utilities for decimal values returned as strings by PostgreSQL numeric columns. */
export class NumberUtils {
    static isValidNumberString(value: string): boolean {
        const text = value.trim();
        return /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(text) &&
            Number.isFinite(Number(text));
    }

    static toNumber(value: unknown): number {
        const valid = (typeof value === 'number' && Number.isFinite(value)) ||
            (typeof value === 'string' && NumberUtils.isValidNumberString(value));
        const number = valid ? Number(value) : NaN;
        if (!valid) {
            logService('NumberUtils', 'toNumber', LogLevels.WARN, 'Invalid numeric value');
            throw new ApplicationError('VALIDATION_ERROR', 'Invalid numeric value', 400);
        }
        if (typeof value === 'string') {
            logService('NumberUtils', 'toNumber', LogLevels.DEBUG, `Converted numeric string: ${value}`);
        }
        return number;
    }

    static toString(value: unknown): string {
        return String(NumberUtils.toNumber(value));
    }

    static equalsNotTypeSensitive(previous: unknown, next: unknown): boolean {
        const number = NumberUtils.toNumber(next);
        if (previous == null || previous === '') return false;
        return NumberUtils.toNumber(previous) === number;
    }
}
