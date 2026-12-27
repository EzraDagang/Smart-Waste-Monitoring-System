import { describe, expect, it } from 'vitest';
import { createCsvCollectionPointLookup } from '../utils/csvCollectionPoints';

const point = (id: string, label: string, name: string, isActive = true) => ({ id, label, name, isActive });

describe('CSV collection-point lookup', () => {
    it('accepts the dropdown label, unique name, and stored ID', () => {
        const lookup = createCsvCollectionPointLookup([
            point('12', 'Main Gate', 'North Entrance'),
            point('27', 'Old Gate', 'South, Campus', false),
        ]);
        expect(lookup.choices).toEqual(['Main Gate', 'Old Gate(Deactivated)']);
        for (const input of [' MAIN Gate ', ' north entrance ', '12']) expect(lookup.resolve(input)).toBe('12');
        for (const input of ['old gate', 'South, Campus', lookup.choices[1]]) expect(lookup.resolve(input)).toBe('27');
        expect(lookup.resolve('  ')).toBe('');
        expect(() => lookup.resolve('Closed Gate')).toThrow(/Unknown collection point/);
    });

    it('gives copyable alternatives for ambiguous labels and names', () => {
        const lookup = createCsvCollectionPointLookup([
            point('1', 'Gate', 'North'), point('2', 'Gate', 'South'), point('3', 'Depot', 'South'),
        ]);
        expect(lookup.choices).toEqual(['Gate (North)', 'Gate (South)', 'Depot']);
        expect(() => lookup.resolve('gate')).toThrow(/Ambiguous.*Gate \(North\).*Gate \(South\)/);
        expect(() => lookup.resolve('south')).toThrow(/Ambiguous.*Gate \(South\).*Depot/);
        expect(lookup.choices.map(lookup.resolve)).toEqual(['1', '2', '3']);
    });

    it('keeps every generated choice usable when labels resemble disambiguation suffixes', () => {
        const points = [
            point('1', 'Gate', 'North'), point('2', 'gate', 'north'),
            point('3', 'Gate (North) [1]', 'Annex'), point('4', 'North', 'Other'),
        ];
        const lookup = createCsvCollectionPointLookup(points);
        expect(lookup.choices.map(lookup.resolve)).toEqual(points.map(item => item.id));
        expect(lookup.choices[1]).toBe('gate (north) [2]');
    });
});
