import type { createCsvCollectionPointLookup } from './csvCollectionPoints';
import type { SubmissionCsvField } from './submissionCsvFields';
import { spreadsheetText } from './submissionCsvTemplate';
import type { CsvUploadRow } from './uploadCsvChunks';

type PointLookup = ReturnType<typeof createCsvCollectionPointLookup>;
interface CellError {
    line: number;
    column: string;
    message: string;
}

function convertCell(raw: string, field: SubmissionCsvField, points: PointLookup) {
    const value = raw.trim();
    if (!value) return field.blankValue;
    switch (field.kind) {
        case 'text':
            return raw;
        case 'collection-point': {
            const original = value.slice(1);
            if (value.startsWith("'") && spreadsheetText(original) === value) return points.resolve(original);
            return points.resolve(value);
        }
        case 'boolean':
            if (value.toLowerCase() === 'true') return true;
            if (value.toLowerCase() === 'false') return false;
            throw new Error('Enter True or False.');
        case 'disposal-method': {
            const choice = field.choices?.find(option => option.toLowerCase() === value.toLowerCase());
            if (choice) return choice;
            throw new Error(`Choose one of: ${field.choices?.join(', ')}.`);
        }
        case 'date': {
            const date = new Date(value + 'T00:00:00Z');
            if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000') ||
                !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
                throw new Error('Enter a valid date in YYYY-MM-DD format.');
            }
            return value;
        }
        case 'numeric':
        case 'integer': {
            const number = Number(value);
            if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value) || !Number.isFinite(number) || number < 0) {
                throw new Error('Enter a non-negative number.');
            }
            if (field.kind === 'integer' && !Number.isSafeInteger(number)) {
                throw new Error('Enter a non-negative whole number within the supported integer range.');
            }
            return number;
        }
    }
}

export function validateSubmissionCsv(
    rows: readonly { line: number; data: Record<string, string> }[],
    fields: readonly SubmissionCsvField[],
    points: PointLookup,
): { rows: CsvUploadRow[]; errors: CellError[] } {
    const converted: CsvUploadRow[] = [];
    const errors: CellError[] = [];
    for (const row of rows) {
        const entries: [string, string | number | boolean][] = [];
        for (const field of fields) {
            try {
                entries.push([field.key, convertCell(row.data[field.key] ?? '', field, points)]);
            } catch (error) {
                errors.push({ line: row.line, column: field.header, message: error instanceof Error ? error.message : String(error) });
            }
        }
        if (entries.length === fields.length) converted.push({ line: row.line, data: Object.fromEntries(entries) });
    }
    return { rows: errors.length ? [] : converted, errors };
}
