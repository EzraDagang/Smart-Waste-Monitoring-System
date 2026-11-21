import { describe, expect, it } from 'vitest';
import { fieldConfigAPIListTODataList, type FieldConfigAPIResponse } from '../types/FieldConfig';

const column: FieldConfigAPIResponse = {
    id: 1,
    column_name: 'wet_waste_mix',
    label: 'Wet Waste',
    type: 'numeric',
    is_active: true,
    is_in_form: true,
    is_deletable: false,
    is_editable: true,
    is_public: true,
};

describe('fieldConfigAPIListTODataList', () => {
    it('maps units from column metadata', () => {
        expect(fieldConfigAPIListTODataList([{ ...column, unit: 'kg' }])[0].unit).toBe('kg');
    });

    it('handles existing fields with no unit', () => {
        expect(fieldConfigAPIListTODataList([column, { ...column, unit: null }]).map(field => field.unit))
            .toEqual(['', '']);
    });
});
