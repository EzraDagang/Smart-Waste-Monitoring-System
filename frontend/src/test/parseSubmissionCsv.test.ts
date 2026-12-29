import { describe, expect, it } from 'vitest';
import { parseSubmissionCsv } from '../utils/parseSubmissionCsv';
import { getSubmissionCsvFields } from '../utils/submissionCsvFields';
import { generateSubmissionCsvTemplate } from '../utils/submissionCsvTemplate';

const fields = getSubmissionCsvFields([
    { key: 'point', label: 'Note', type: 'text', isInForm: true },
    { key: 'sorted', label: 'Sorted', type: 'boolean', isInForm: true },
]);

describe('submission CSV entry area', () => {
    it('ignores the sample and references, even if users edit their contents', () => {
        const template = generateSubmissionCsvTemplate(fields, []);
        expect(parseSubmissionCsv(template, fields)).toEqual([]);
        const filled = template.replace(',,,Example,True', 'Example,True,,changed,False');
        expect(parseSubmissionCsv(filled + ',,,extra reference\r\n', fields)).toEqual([
            { line: 2, data: { point: 'Example', sorted: 'True' } },
        ]);
    });

    it('maps reordered headers, handles BOM and quoted cells, and retains spreadsheet row numbers', () => {
        const csv = '\uFEFFSorted,Note\r\nFalse,"Line 1,\n""Line 2"""\r\n,\r\nTrue';
        expect(parseSubmissionCsv(csv, fields)).toEqual([
            { line: 2, data: { sorted: 'False', point: 'Line 1,\n"Line 2"' } },
            { line: 4, data: { sorted: 'True', point: '' } },
        ]);
    });

    it('reads spreadsheet-safe headers written by the template generator', () => {
        const custom = [{ ...fields[0], header: '=Measurement, "A"' }];
        const csv = generateSubmissionCsvTemplate(custom, []) + '42\r\n';
        expect(parseSubmissionCsv(csv, custom)).toEqual([{ line: 3, data: { point: '42' } }]);
    });

    it('identifies duplicate, stale and missing headers before reading data', () => {
        expect(() => parseSubmissionCsv('Note,Note,Old field,,Example - Sorted', fields))
            .toThrow(/Duplicate header "Note".*Unknown header "Old field".*Missing header "Sorted".*Download/);
    });

    it.each(['"unterminated', '"ok"x', 'mis"placed'])('rejects malformed quoting in %s', value => {
        expect(() => parseSubmissionCsv('Note,Sorted\n' + value, fields)).toThrow(/row 2, column 1/);
    });

    it('flags extra values in an entry-only file', () => {
        expect(() => parseSubmissionCsv('Note,Sorted\nX,True,extra', fields)).toThrow(/Row 2/);
    });
});
