import type { SubmissionCsvField } from './submissionCsvFields';

function isWeightField(field: SubmissionCsvField): boolean {
    return field.kind === 'numeric' && /\(kg\)$/i.test(field.header);
}

function sampleValue(field: SubmissionCsvField, choices: readonly string[]): string {
    if (choices.length) return choices[0];
    switch (field.kind) {
        case 'text': return 'Example';
        case 'numeric': return isWeightField(field) ? '12.34' : '12.50';
        case 'integer': return '1';
        default: return String(field.blankValue);
    }
}

export function spreadsheetText(value: string): string {
    // Configured labels and point names are spreadsheet text, even if they start like formulas.
    return /^['\t\r\n]|^\s*[=+@-]/.test(value) ? "'" + value : value;
}

function encodeCell(value: string): string {
    const text = spreadsheetText(value);
    return /[",\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

/** Supply fields in form order and the readable choices from createCsvCollectionPointLookup. */
export function generateSubmissionCsvTemplate(
    fields: readonly SubmissionCsvField[],
    collectionPointChoices: readonly string[],
): string {
    if (!fields.length) throw new Error('Enable a submission field before downloading a CSV template.');

    const headers = fields.map(field => field.header);
    const choices = fields.map(field =>
        field.kind === 'collection-point' ? collectionPointChoices : field.choices ?? []);
    const empty = fields.map(() => '');
    const rows = [
        [...headers, '', ...fields.map(field =>
            `Example - ${field.header}${isWeightField(field) ? ' (2 decimal places)' : ''}`)],
        [...empty, '', ...fields.map((field, index) => sampleValue(field, choices[index]))],
    ];

    const referenceHeight = choices.reduce((height, list) => Math.max(height, list.length), 0);
    if (referenceHeight) {
        rows.push([...empty, '', ...empty]);
        rows.push([...empty, '', ...headers.map((header, i) => choices[i].length ? `Accepted values - ${header}` : '')]);
        for (let i = 0; i < referenceHeight; i++) {
            rows.push([...empty, '', ...choices.map(list => list[i] ?? '')]);
        }
    }
    return rows.map(row => row.map(encodeCell).join(',')).join('\r\n') + '\r\n';
}
