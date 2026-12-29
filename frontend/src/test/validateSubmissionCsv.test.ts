import { describe, expect, it } from 'vitest';
import { createCsvCollectionPointLookup } from '../utils/csvCollectionPoints';
import { parseSubmissionCsv } from '../utils/parseSubmissionCsv';
import { getSubmissionCsvFields } from '../utils/submissionCsvFields';
import { validateSubmissionCsv } from '../utils/validateSubmissionCsv';
import { spreadsheetText } from '../utils/submissionCsvTemplate';

const fields = getSubmissionCsvFields([
    { key: 'collection_point_id', label: 'Point', isInForm: true },
    { key: 'weight', label: 'Weight', type: 'numeric', isInForm: true },
    { key: 'count', label: 'Count', type: 'integer', isInForm: true },
    { key: 'sorted', label: 'Sorted', type: 'boolean', isInForm: true },
    { key: 'date', label: 'Date', type: 'date', isInForm: true },
    { key: 'main_disposal_method', label: 'Method', isInForm: true },
    { key: 'note', label: 'Note', type: 'text', isInForm: true },
    { key: 'hidden', label: 'Hidden', type: 'numeric', isInForm: false },
], new Date('2026-12-28T10:00:00Z'));
const points = createCsvCollectionPointLookup([
    { id: '12', label: 'Main Gate', name: 'North', isActive: true },
    { id: '13', label: '=Depot', name: 'South', isActive: true },
    { id: '14', label: "'=Depot", name: 'East', isActive: true },
]);

describe('CSV cell validation', () => {
    it('converts a parsed row to form values and defaults blank enabled cells', () => {
        const csv = 'Collection Point,Weight,Count,Sorted,Date,Method,Note\n' +
            ' north ,12.50,0,False,2024-02-29,recycling,"  measured  "\n,,,,,,checked';
        expect(validateSubmissionCsv(parseSubmissionCsv(csv, fields), fields, points)).toEqual({
            rows: [
                { line: 2, data: { collection_point_id: '12', weight: 12.5, count: 0, sorted: false,
                    date: '2024-02-29', main_disposal_method: 'Recycling', note: '  measured  ' } },
                { line: 3, data: { collection_point_id: '', weight: 0, count: 0, sorted: false,
                    date: '2026-12-28', main_disposal_method: '', note: 'checked' } },
            ], errors: [],
        });
    });

    it('reports every bad cell with its location and releases no partial payload', () => {
        const csv = 'Collection Point,Weight,Count,Sorted,Date,Method,Note\nNorth,0,1,true,,,ok\n\n' +
            'Unknown,2kg,1.2,yes,2025-02-29,Other,';
        const result = validateSubmissionCsv(parseSubmissionCsv(csv, fields), fields, points);
        expect(result.rows).toEqual([]);
        expect(result.errors.map(({ line, column }) => [line, column])).toEqual(
            ['Collection Point', 'Weight', 'Count', 'Sorted', 'Date', 'Method'].map(column => [4, column]));
    });

    it.each([['=Depot', '13'], ["'=Depot", '14']])('resolves copied spreadsheet-safe choice %s', (label, id) => {
        const result = validateSubmissionCsv([{ line: 2, data: { collection_point_id: spreadsheetText(label) } }], fields, points);
        expect(result.errors).toEqual([]);
        expect(result.rows[0].data.collection_point_id).toBe(id);
    });
});
