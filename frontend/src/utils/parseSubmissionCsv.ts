import type { SubmissionCsvField } from './submissionCsvFields';
import { spreadsheetText } from './submissionCsvTemplate';

/** Rows are numbered as displayed in a spreadsheet, including multiline cells. */
function* readRecords(text: string) {
    let cells: string[] = [];
    let cell = '';
    let quoted = false;
    let closed = false;
    let row = 1;
    for (let i = text.startsWith('\uFEFF') ? 1 : 0; i < text.length; i++) {
        const char = text[i];
        if (quoted) {
            if (char !== '"') cell += char;
            else if (text[i + 1] === '"') {
                cell += '"';
                i++;
            } else {
                quoted = false;
                closed = true;
            }
            continue;
        }
        if (char === ',') {
            cells.push(cell);
            cell = '';
            closed = false;
        } else if (char === '\r' || char === '\n') {
            if (char === '\r' && text[i + 1] === '\n') i++;
            yield [...cells, cell];
            row++;
            cells = [];
            cell = '';
            closed = false;
        } else if (char === '"' && !cell && !closed) {
            quoted = true;
        } else if (closed || char === '"') {
            throw new Error(`Invalid CSV quoting in row ${row}, column ${cells.length + 1}.`);
        } else {
            cell += char;
        }
    }
    if (quoted) throw new Error(`Unclosed quoted cell in row ${row}, column ${cells.length + 1}.`);
    if (cells.length || cell || closed) yield [...cells, cell];
}

export function parseSubmissionCsv(text: string, fields: readonly SubmissionCsvField[]) {
    const records = readRecords(text);
    const first = records.next();
    if (first.done || !fields.length) throw new Error('Missing submission headers. Download the current template.');
    const separator = first.value.findIndex(header => !header.trim());
    const headers = separator < 0 ? first.value : first.value.slice(0, separator);
    const expected = new Map(fields.map(field => [spreadsheetText(field.header), field.key]));
    if (expected.size !== fields.length) throw new Error('The form has duplicate CSV headers. Each enabled field needs a distinct header.');
    const seen = new Set<string>();
    const errors: string[] = [];
    for (const header of headers) {
        if (seen.has(header)) errors.push(`Duplicate header "${header}".`);
        if (!expected.has(header)) errors.push(`Unknown header "${header}".`);
        seen.add(header);
    }
    for (const header of expected.keys()) {
        if (!seen.has(header)) errors.push(`Missing header "${header}".`);
    }
    if (errors.length) throw new Error(errors.join(' ') + ' Download the current template.');

    const keys = headers.map(header => expected.get(header)!);
    const rows: { line: number; data: Record<string, string> }[] = [];
    let line = 1;
    for (const cells of records) {
        line++;
        if (separator < 0 && cells.slice(keys.length).some(value => value.trim())) {
            throw new Error(`Row ${line} contains an extra value without a column header.`);
        }
        const entries = cells.slice(0, keys.length);
        if (entries.some(value => value.trim())) {
            rows.push({ line, data: Object.fromEntries(keys.map((key, i) => [key, entries[i] ?? ''])) });
        }
    }
    return rows;
}
