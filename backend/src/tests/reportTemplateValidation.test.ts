import {readFileSync} from 'node:fs';
import JSZip from 'jszip';
import {describe, expect, it, vi} from 'vitest';
import {validateTemplateArchive} from '../validators/reportTemplateValidator.js';
import {inspectTemplatePlaceholders, prepareTemplate, validateTemplateManifest} from '../validators/reportPlaceholderValidator.js';
import {validateGenerateReportRequest} from '../validators/reportRequestValidator.js';
import {authorizeTemplateAccess} from '../services/reportAccessService.js';

vi.mock('../utils/logger.js', () => ({}));
const bytes = readFileSync('../UM Zero Waste Campaign annual report template - updated placeholders.docx');
const main = 'word/document.xml';
const input = {year: 2024, templateId: 'fccdb8f9-3323-49c5-a934-b917f54dba75'};

async function changed(part: string, before: string, after: string) {
    const zip = await JSZip.loadAsync(bytes);
    const original = await zip.file(part)!.async('string');
    expect(original.includes(before)).toBe(true);
    zip.file(part, original.replace(before, after));
    const pkg = await validateTemplateArchive(await zip.generateAsync({type: 'nodebuffer'}));
    validateTemplateManifest(inspectTemplatePlaceholders(pkg));
    return pkg;
}

describe('report input validation', () => {
    it('rejects unsupported inputs and roles', () => {
        expect(validateGenerateReportRequest(input)).toEqual(input);
        for (const fields of [{templateId: '../x'}, {year: '2024'}, {year: 1999}, {year: 9999},
            {captions: {x: 'text'}}, {sql: 'query'}, {storageKey: 'annual/x'}])
            expect(() => validateGenerateReportRequest({...input, ...fields})).toThrow();
        expect(() => authorizeTemplateAccess({id: 'user', role: 'ptj' as 'admin'})).toThrow();
    });
    it('joins Word runs and rewrites only the in-memory row tokens', async () => {
        const pkg = await changed(main, '{{diversion_row_month}}', '{{diversion_</w:t></w:r><w:r><w:t>row_month}}');
        prepareTemplate(pkg, 2024);
        const result = pkg.parts.get(main)!.toString();
        expect(result.includes('{{diversion.month}}')).toBe(true);
        expect(result.includes('{{table_monthly_waste_diversion}}')).toBe(false);
    });
    it.each([
        ['{{graph_recyclables}}','{{unknown}}'],
        ['{{year}}','{year}'],
        ['{{diversion_row_month}}','{{diversion_row_total}}'],
        ['{{table_monthly_waste_diversion}}',''],
        ['{{diversion_total_total}}',''],
        ['{{graph_textile_waste}}','{{graph_recyclables}}'],
        ['{{graph_textile_waste}}','title {{graph_textile_waste}}'],
        ['<w:document ', '<!DOCTYPE test><w:document '],
        ['{{year}}', '<w:altChunk/>'],
    ])('rejects invalid template content %s -> %s', async (before, after) => {
        await expect(changed(main, before, after)).rejects.toMatchObject({errorType: 'INVALID_TEMPLATE'});
    });
    it('rejects external resources, malicious paths, macros and excessive compression', async () => {
        await expect(changed('_rels/.rels', 'Target="word/document.xml"', 'Target="https://example.invalid/file" TargetMode="External"'))
            .rejects.toMatchObject({errorType: 'INVALID_TEMPLATE'});
        for (const name of ['../escape.xml', 'word/vbaProject.bin', 'word/oversized.xml']) {
            const zip = await JSZip.loadAsync(bytes);
            zip.file(name, name.includes('oversized') ? 'A'.repeat(1_000_000) : 'content', {compression: 'DEFLATE'});
            await expect(validateTemplateArchive(await zip.generateAsync({type: 'nodebuffer'})))
                .rejects.toMatchObject({errorType: 'INVALID_TEMPLATE'});
        }
    });
});
