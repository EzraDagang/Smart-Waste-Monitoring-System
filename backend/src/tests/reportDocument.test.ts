import {readFileSync} from 'node:fs';
import {XMLSerializer} from '@xmldom/xmldom';
import {describe, expect, it, vi} from 'vitest';
import {aggregateMonthlyMetrics, buildReportTableRows, calculateReportTotals, normalizeReportRecords} from '../utils/reportCalculations.js';
import {validateTemplateArchive} from '../validators/reportTemplateValidator.js';
import {inspectTemplatePlaceholders, validateTemplateManifest} from '../validators/reportPlaceholderValidator.js';
import {renderReportCharts} from '../services/reportChartService.js';
import {patchReportTemplate, validateGeneratedDocument} from '../services/reportDocumentService.js';

vi.mock('../utils/logger.js', () => ({}));
const source = readFileSync('../UM Zero Waste Campaign annual report template - updated placeholders.docx');
const record = {date: '2024-02-29', wasteSeparatedCollected: '10.32', greenWasteCompostOpenAir: '5',
    textileWasteRecycledReused: '0.07', foodWasteAnaerobicDigestion: '4.11', foodWasteCompostOpenAir: '0.10'};

describe('Annual Report', () => {
    it('fills the campaign template, preserving sections and mapping every graph and table field', async () => {
        const pkg = await validateTemplateArchive(source);
        const main = pkg.xml.get('word/document.xml')!;
        const body = main.getElementsByTagName('w:body')[0]!;
        const paragraph = main.createElement('w:p');
        const run = main.createElement('w:r');
        const total = main.createElement('w:t');
        total.textContent = 'Annual diversion: {{total_waste_diversion}} kg';
        run.appendChild(total);
        paragraph.appendChild(run);
        body.insertBefore(paragraph, body.lastChild);
        const manifest = validateTemplateManifest(inspectTemplatePlaceholders(pkg));
        const months = aggregateMonthlyMetrics(normalizeReportRecords([record, record]));
        const data = {months, year: 2024, totals: calculateReportTotals(months), rows: buildReportTableRows(months),
            count: 2, fetchedAt: '2025-03-31T17:00:00Z'};
        expect(data.rows[1]?.total).toBe('39.20');
        expect(data.rows[0]?.total).toBe('0.00');
        const charts = renderReportCharts(data, manifest);
        expect(charts.length).toBe(6);
        const result = await patchReportTemplate(pkg, data, charts, manifest);
        await validateGeneratedDocument(result, pkg, manifest);
        const output = (await validateTemplateArchive(result)).xml.get('word/document.xml')!;
        const content = output.documentElement!.textContent!;
        expect(content).toContain('Annual diversion: 39.20 kg');
        for (const value of ['April 2025', '2024', '2025', '2026', '8.42', '39.20', ...months.map(m => m.month)])
            expect(content.includes(value), value).toBe(true);
        expect(output.getElementsByTagName('w:sectPr').length).toBe(pkg.xml.get('word/document.xml')!.getElementsByTagName('w:sectPr').length);
    }, 30000);

    it('generates with optional graphs and table, including templates with every placeholder removed', async () => {
        const months = aggregateMonthlyMetrics(normalizeReportRecords([record]));
        const data = {months, year: 2024, totals: calculateReportTotals(months), rows: buildReportTableRows(months),
            count: 1, fetchedAt: '2025-03-31T17:00:00Z'};

        for (const [restoreGraph, restoreTable, restoreTotal] of [
            [false, false, false], [true, false, false], [false, true, false], [true, true, false], [false, false, true],
        ]) {
            const pkg = await validateTemplateArchive(source);
            const main = pkg.xml.get('word/document.xml')!;
            const table = Array.from(main.getElementsByTagName('w:tbl')).find(element =>
                element.textContent?.includes('{{table_monthly_waste_diversion}}'))!;
            const savedTable = table.cloneNode(true);
            const parent = table.parentNode!;
            parent.removeChild(table);
            for (const [name, doc] of pkg.xml) {
                if (!/^word\/(document|header\d+|footer\d+)\.xml$/.test(name)) continue;
                for (const node of Array.from(doc.getElementsByTagName('w:t')))
                    node.textContent = (node.textContent ?? '').replace(/\{\{[a-z0-9_]+\}\}/g, '');
                pkg.parts.set(name, Buffer.from(new XMLSerializer().serializeToString(doc)));
            }
            if (restoreGraph) {
                const paragraph = main.createElement('w:p');
                const run = main.createElement('w:r');
                const text = main.createElement('w:t');
                text.textContent = '{{graph_recyclables}}';
                run.appendChild(text);
                paragraph.appendChild(run);
                parent.insertBefore(paragraph, parent.lastChild);
            }
            if (restoreTotal) {
                const paragraph = main.createElement('w:p');
                const run = main.createElement('w:r');
                const total = main.createElement('w:t');
                total.textContent = 'Annual diversion: {{total_waste_diversion}} kg';
                run.appendChild(total);
                paragraph.appendChild(run);
                parent.insertBefore(paragraph, parent.lastChild);
            }
            if (restoreTable) parent.insertBefore(savedTable, parent.lastChild);
            pkg.parts.set('word/document.xml', Buffer.from(new XMLSerializer().serializeToString(main)));
            const manifest = validateTemplateManifest(inspectTemplatePlaceholders(pkg));
            expect(manifest.graphs).toEqual(restoreGraph ? ['graph_recyclables'] : []);
            expect(Boolean(manifest.table)).toBe(restoreTable);
            expect(manifest.fields.total_waste_diversion ?? 0).toBe(restoreTotal ? 1 : 0);
            const charts = renderReportCharts(data, manifest);
            const result = await patchReportTemplate(pkg, data, charts, manifest);
            await validateGeneratedDocument(result, pkg, manifest);
            if (restoreTable || restoreTotal) {
                const output = (await validateTemplateArchive(result)).xml.get('word/document.xml')!;
                expect(output.documentElement!.textContent).toContain('19.60');
                if (restoreTotal) expect(output.documentElement!.textContent).toContain('Annual diversion: 19.60 kg');
            }
        }
    }, 30000);
});
