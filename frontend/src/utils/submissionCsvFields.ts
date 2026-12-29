import type { ColumnType, FieldConfig } from '../types/FieldConfig';

export interface SubmissionCsvField {
    key: string;
    header: string;
    kind: ColumnType | 'collection-point' | 'disposal-method';
    blankValue: string | number | boolean;
    /** Collection-point choices come from the current collection-point list. */
    choices?: readonly string[];
}

const disposalMethods = ['Composting', 'Anaerobic Digestion', 'Recycling', 'Landfill'] as const;
const booleanChoices = ['True', 'False'] as const;

export function getSubmissionCsvFields(config: readonly FieldConfig[], now = new Date()): SubmissionCsvField[] {
    const today = now.toISOString().slice(0, 10);

    return config.filter(field => field.isInForm).map((field): SubmissionCsvField => {
        const { key, label, unit } = field;
        const base = { key, header: unit ? `${label} (${unit})` : label };

        if (key === 'collection_point_id') {
            return { ...base, header: 'Collection Point', kind: 'collection-point', blankValue: '' };
        }
        if (key === 'main_disposal_method') {
            return { ...base, kind: 'disposal-method', blankValue: '', choices: disposalMethods };
        }
        switch (field.type) {
            case 'integer':
            case 'numeric':
                return { ...base, kind: field.type, blankValue: 0 };
            case 'boolean':
                return { ...base, kind: 'boolean', blankValue: false, choices: booleanChoices };
            case 'date':
                return { ...base, kind: 'date', blankValue: today };
            default:
                return { ...base, kind: 'text', blankValue: '' };
        }
    });
}
