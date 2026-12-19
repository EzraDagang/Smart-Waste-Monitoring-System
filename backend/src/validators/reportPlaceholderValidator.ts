import {XMLSerializer, type Element} from '@xmldom/xmldom';
import {graphs, rowTokens, scalars, tableMarker, totalTokens} from '../config/reportPlaceholderCatalog.js';
import type {TemplateManifest} from '../types/report.js';
import {invalid, type ReportPackage} from './reportTemplateValidator.js';

const graphIds = graphs.map(g => g.id);
const tableFields = [tableMarker, ...rowTokens, ...totalTokens];
const allowed = new Set([...tableFields, ...graphIds, ...scalars]);
const token = (key: string) => '{{' + key + '}}';

function textOf(element: Element) {
    return Array.from(element.getElementsByTagName('w:t')).map(t => t.textContent).join('');
}

function checkRow(row: Element, expected: string[]) {
    const cells = Array.from(row.getElementsByTagName('w:tc'));
    if (cells.length !== expected.length || cells.some((cell, i) =>
        textOf(cell).replace(/\s/g, '') !== expected[i]))
        invalid('Use the original seven columns and placeholder order in the diversion table.');
}

// Consolidate only the characters belonging to each token. Leave adjacent runs and styles intact.
function normalizeRuns(p: Element, text: string) {
    const nodes = Array.from(p.getElementsByTagName('w:t'));
    let offset = 0;
    const runs = nodes.map(node => {
        const start = offset;
        offset += node.textContent?.length ?? 0;
        return {node, start, end: offset};
    });
    for (const match of [...text.matchAll(/\{\{([a-z][a-z0-9_]*)\}\}/g)].reverse()) {
        const key = match[1]!;
        const from = match.index, to = from + match[0].length;
        const replacement = key === tableMarker ? '' : token(key.replace(/^diversion_row_/, 'diversion.'));
        for (const {node, start, end} of runs) {
            if (end <= from || start >= to) continue;
            const value = node.textContent ?? '';
            node.textContent = value.slice(0, Math.max(0, from - start)) +
                (start <= from ? replacement : '') + value.slice(to - start);
        }
    }
}

export function inspectTemplatePlaceholders(pkg: ReportPackage): TemplateManifest {
    const fields: Record<string, number> = {};
    for (const [name, doc] of pkg.xml) {
        const supported = /^word\/(document|header\d+|footer\d+)\.xml$/.test(name);
        if (!supported) {
            if (/\{\{|\}\}/.test(doc.documentElement?.textContent ?? '')) invalid('Unsupported placeholder location.');
            continue;
        }
        for (const p of Array.from(doc.getElementsByTagName('w:p'))) {
            const text = textOf(p);
            if (!/[{}]/.test(text)) continue;
            if (/[{}]/.test(text.replace(/\{\{[a-z][a-z0-9_]*\}\}/g, ''))) invalid('Malformed placeholder. Use {{lower_snake_case}}.');
            for (const match of text.matchAll(/\{\{([a-z][a-z0-9_]*)\}\}/g)) {
                const key = match[1]!;
                if (!allowed.has(key)) invalid('Unknown placeholder. Use the Annual Report catalogue.');
                if (name !== 'word/document.xml' && !scalars.includes(key)) invalid('Only scalar fields are allowed in headers and footers.');
                if (graphIds.includes(key) && (text.trim() !== match[0] || p.getElementsByTagName('w:drawing').length))
                    invalid('Each graph needs its own paragraph.');
                fields[key] = (fields[key] ?? 0) + 1;
            }
        }
        if (name === 'word/document.xml' && fields[tableMarker]) {
            const rows = Array.from(doc.getElementsByTagName('w:tr'));
            const index = rows.findIndex(row => textOf(row).includes(token(tableMarker)));
            const row = rows[index], footer = rows[index + 1];
            if (!row || !footer || row.parentNode !== footer.parentNode) invalid('Missing monthly row or TOTAL footer.');
            const cells = rowTokens.map(token);
            cells[0] = token(tableMarker) + cells[0];
            checkRow(row, cells);
            checkRow(footer, ['TOTAL', ...totalTokens.map(token)]);
        }
    }
    return {
        fields,
        graphs: graphIds.filter(id => fields[id]),
        table: fields[tableMarker] ? tableMarker : null,
    };
}

export function validateTemplateManifest(manifest: TemplateManifest) {
    for (const key of graphIds) {
        if ((manifest.fields[key] ?? 0) > 1)
            invalid('Repeated graph placeholder ' + token(key) + '. Each graph may appear once.');
    }
    if (tableFields.some(key => manifest.fields[key])) {
        for (const key of tableFields) {
            if (manifest.fields[key] !== 1)
                invalid('The monthly diversion table must contain every table placeholder exactly once. Missing or repeated ' + token(key) + '.');
        }
    }
    return manifest;
}

export function prepareTemplate(pkg: ReportPackage, year: number) {
    for (const [name, doc] of pkg.xml) {
        if (/^word\/(document|header\d+|footer\d+)\.xml$/.test(name)) {
            for (const p of Array.from(doc.getElementsByTagName('w:p'))) {
                const value = textOf(p);
                if (value.includes('{{')) normalizeRuns(p, value);
            }
            // Word caches TOC entries in hyperlinks which patchDocument skips.
            for (const link of Array.from(doc.getElementsByTagName('w:hyperlink'))) {
                for (const node of Array.from(link.getElementsByTagName('w:t'))) {
                    node.textContent = (node.textContent ?? '').replace(/\{\{year(?:_plus_([12]))?\}\}/g,
                        (_, offset) => String(year + Number(offset ?? 0)));
                }
            }
        } else if (name === 'word/settings.xml') {
            const update = doc.getElementsByTagName('w:updateFields')[0] ??
                doc.documentElement!.appendChild(doc.createElementNS(doc.documentElement!.namespaceURI, 'w:updateFields'));
            (update as Element).setAttribute('w:val', 'true');
        } else continue;
        pkg.parts.set(name, Buffer.from(new XMLSerializer().serializeToString(doc)));
    }
}

export function validateGeneratedPlaceholders(pkg: ReportPackage) {
    for (const doc of pkg.xml.values()) {
        if (/\{\{|\}\}/.test(doc.documentElement?.textContent ?? ''))
            invalid('The document has unresolved placeholders.');
    }
}
