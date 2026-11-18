import { describe, expect, it } from 'vitest';
import { buildKpiHistory } from '../../utils/kpiHistory.js';

describe('buildKpiHistory', () => {
    it('includes every day through the end date without inventing actual values', () => {
        const history = buildKpiHistory('2020-01-01', '2020-01-05', 100, [
            { date: '2020-01-02', value: 0 },
            { date: '2020-01-04', value: 40 },
        ]);

        expect(history).toEqual([
            { date: '2020-01-01', target: 0 },
            { date: '2020-01-02', target: 25, value: 0 },
            { date: '2020-01-03', target: 50 },
            { date: '2020-01-04', target: 75, value: 40 },
            { date: '2020-01-05', target: 100 },
        ]);
    });

    it('includes leap days and handles a period with no observations', () => {
        const history = buildKpiHistory('2020-02-28', '2020-03-01', 20, []);
        expect(history.map(point => point.date)).toEqual(['2020-02-28', '2020-02-29', '2020-03-01']);
        expect(history.every(point => !('value' in point))).toBe(true);
    });

    it('keeps the target constant for averages, including dates without observations', () => {
        expect(buildKpiHistory('2020-01-01', '2020-01-03', 50, [
            { date: '2020-01-02', value: 42 },
        ], 'average')).toEqual([
            { date: '2020-01-01', target: 50 },
            { date: '2020-01-02', target: 50, value: 42 },
            { date: '2020-01-03', target: 50 },
        ]);
    });
});
