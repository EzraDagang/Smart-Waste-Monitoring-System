import { describe, expect, it } from 'vitest';
import type { FieldConfig } from '../types/FieldConfig';
import { getSubmissionCsvFields } from '../utils/submissionCsvFields';

describe('CSV submission fields', () => {
    it('follows form order and reflects configuration changes for custom fields', () => {
        const config: FieldConfig[] = [
            { key: 'note', label: 'Note', isInForm: true },
            { key: 'hidden', label: 'Hidden' },
            { key: 'weight', label: 'Weight', type: 'numeric', unit: 'kg', isInForm: false },
        ];
        expect(getSubmissionCsvFields(config).map(field => field.key)).toEqual(['note']);
        config[2].isInForm = true;
        expect(getSubmissionCsvFields(config)).toEqual([
            { key: 'note', header: 'Note', kind: 'text', blankValue: '' },
            { key: 'weight', header: 'Weight (kg)', kind: 'numeric', blankValue: 0 },
        ]);
    });

    it('describes blank values and dropdown choices independently of the manual form', () => {
        const config: FieldConfig[] = [
            { key: 'count', label: 'Count', type: 'integer' },
            { key: 'flag', label: 'Flag', type: 'boolean' },
            { key: 'date', label: 'Date', type: 'date' },
            { key: 'collection_point_id', label: 'Point ID', type: 'integer' },
            { key: 'main_disposal_method', label: 'Method', type: 'text' },
        ];
        const fields = getSubmissionCsvFields(config.map(field => ({ ...field, isInForm: true })),
            new Date('2026-12-28T00:30:00+08:00'));
        expect(fields.map(field => field.blankValue)).toEqual([0, false, '2026-12-27', '', '']);
        expect(fields[1].choices).toEqual(['True', 'False']);
        expect(fields[3]).toMatchObject({ header: 'Collection Point', kind: 'collection-point' });
        expect(fields[4].choices).toEqual(['Composting', 'Anaerobic Digestion', 'Recycling', 'Landfill']);
    });
});
