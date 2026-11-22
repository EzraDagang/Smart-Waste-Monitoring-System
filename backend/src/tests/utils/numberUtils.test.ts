import { describe, expect, it, vi } from 'vitest';
import { NumberUtils } from '../../utils/numberUtils.js';
import { logService } from '../../utils/logger.js';

vi.mock('../../utils/logger.js', () => ({
    LogLevels: { WARN: 'WARN', DEBUG: 'DEBUG' },
    logService: vi.fn(),
}));

describe('NumberUtils', () => {
    it('converts decimal strings and numbers in both directions', () => {
        expect(NumberUtils.toNumber(' 7.00 ')).toBe(7);
        expect(NumberUtils.toNumber(7)).toBe(7);
        expect(NumberUtils.toString('7.00')).toBe('7');
        expect(NumberUtils.toString(7)).toBe('7');
        expect(logService).toHaveBeenCalled();
    });

    it('compares numeric strings and numbers without treating missing values as zero', () => {
        expect(NumberUtils.equalsNotTypeSensitive('7.00', 7)).toBe(true);
        expect(NumberUtils.equalsNotTypeSensitive(7, '7')).toBe(true);
        expect(NumberUtils.equalsNotTypeSensitive(null, 0)).toBe(false);
        expect(NumberUtils.equalsNotTypeSensitive('', 0)).toBe(false);
        expect(NumberUtils.equalsNotTypeSensitive('7.00', 8)).toBe(false);
    });

    it.each(['', ' ', '0x10', 'Infinity', 'NaN', 'seven'])('rejects invalid numeric string %j', value => {
        expect(NumberUtils.isValidNumberString(value)).toBe(false);
        expect(() => NumberUtils.toNumber(value)).toThrowError(
            expect.objectContaining({ errorType: 'VALIDATION_ERROR', statusCode: 400 }),
        );
    });

    it('rejects booleans and non-finite numbers but leaves integer validation to callers', () => {
        expect(() => NumberUtils.toNumber(false)).toThrow();
        expect(() => NumberUtils.toNumber(Infinity)).toThrow();
        expect(NumberUtils.toNumber('7.5')).toBe(7.5);
    });
});
