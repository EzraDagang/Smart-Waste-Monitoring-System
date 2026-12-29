import { describe, expect, it } from 'vitest';
import { getSubmissionCsvFields } from '../utils/submissionCsvFields';
import { generateSubmissionCsvTemplate } from '../utils/submissionCsvTemplate';

describe('submission CSV template', () => {
    it('leaves entries blank and places choices under a single copyable example', () => {
        const fields = getSubmissionCsvFields([
            { key: 'collection_point_id', label: 'Point', isInForm: true },
            { key: 'mass', label: 'Mass', type: 'numeric', unit: 'kg', isInForm: true },
            { key: 'sorted', label: 'Sorted', type: 'boolean', isInForm: true },
            { key: 'private_note', label: 'Private note', isInForm: false },
        ]);
        const csv = generateSubmissionCsvTemplate(fields, ['Gate, "West"', 'Park']);
        expect(csv.split('\r\n')).toEqual([
            'Collection Point,Mass (kg),Sorted,,Example - Collection Point,Example - Mass (kg) (2 decimal places),Example - Sorted',
            ',,,,"Gate, ""West""",12.34,True',
            ',,,,,,',
            ',,,,Accepted values - Collection Point,,Accepted values - Sorted',
            ',,,,"Gate, ""West""",,True',
            ',,,,Park,,False',
            '',
        ]);
    });

    it('uses the configured date and omits the reference section when no choices exist', () => {
        const fields = getSubmissionCsvFields([
            { key: 'date', label: 'Date', type: 'date', isInForm: true },
            { key: 'collection_point_id', label: 'Point', isInForm: true },
        ], new Date('2026-12-28T05:00:00Z'));
        expect(generateSubmissionCsvTemplate(fields, [])).toBe(
            'Date,Collection Point,,Example - Date,Example - Collection Point\r\n,,,2026-12-28,\r\n');
    });

    it('quotes multiline cells and writes formula-like point names as spreadsheet text', () => {
        const fields = getSubmissionCsvFields([{ key: 'collection_point_id', label: 'Point', isInForm: true }]);
        const csv = generateSubmissionCsvTemplate(fields, ['West\nGate', '=1+2']);
        expect(csv).toContain(',,"West\nGate"\r\n');
        expect(csv).toContain(",,\u0027=1+2\r\n");
    });

    it('rejects an empty field configuration', () => {
        expect(() => generateSubmissionCsvTemplate([], [])).toThrow(/Enable a submission field/);
    });
});
