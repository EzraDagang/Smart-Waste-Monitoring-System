import JSZip from 'jszip';
import {ImageRun, patchDocument, PatchType, TextRun, type IPatch, type TableRowsPatch} from 'docx';
import {reportConfig} from '../config/reportConfig.js';
import {rowKeys, totalKeys} from '../config/reportPlaceholderCatalog.js';
import type {ChartAsset, ReportDataset, TemplateManifest} from '../types/report.js';
import {formatReportValue} from '../utils/reportCalculations.js';
import {ApplicationError} from '../utils/applicationError.js';
import {validateTemplateArchive, type ReportPackage} from '../validators/reportTemplateValidator.js';
import {prepareTemplate, validateGeneratedPlaceholders} from '../validators/reportPlaceholderValidator.js';

function text(value: string | number) {
    return {type: PatchType.PARAGRAPH, children: [new TextRun(String(value))]} as const;
}

export function buildScalarPatches({year, totals, fetchedAt}: ReportDataset) {
    return {
        year: text(year), year_plus_1: text(year + 1), year_plus_2: text(year + 2),
        month_year: text(new Intl.DateTimeFormat('en-GB', {timeZone: 'Asia/Kuala_Lumpur', month: 'long', year: 'numeric'})
            .format(new Date(fetchedAt))),
        food_waste: text(formatReportValue(totals.food_waste_anaerobic + totals.food_waste_open_air)),
        green_waste: text(formatReportValue(totals.green_waste)),
        textile_waste: text(formatReportValue(totals.textile_waste)),
        recyclables: text(formatReportValue(totals.recyclables)),
        total_waste_diversion: text(formatReportValue(totals.total)),
    };
}

export function buildTableRowPatches({rows, totals}: ReportDataset) {
    const patches: Record<string, IPatch | TableRowsPatch> = {
        diversion: {type: PatchType.TABLE_ROWS, rows: rows.map(row =>
            Object.fromEntries(rowKeys.map(key => [key, text(row[key])])))},
    };
    for (const key of totalKeys) patches['diversion_total_' + key] = text(formatReportValue(totals[key]));
    return patches;
}

export function buildGraphPatches(charts: ChartAsset[]): Record<string, IPatch> {
    return Object.fromEntries(charts.map(({id, data, transformation}) => [id, {
        type: PatchType.PARAGRAPH, children: [new ImageRun({type: 'png', data, transformation})],
    }]));
}

export async function patchReportTemplate(pkg: ReportPackage, dataset: ReportDataset, charts: ChartAsset[], manifest: TemplateManifest) {
    prepareTemplate(pkg, dataset.year);
    const zip = new JSZip();
    for (const [name, bytes] of pkg.parts) zip.file(name, bytes, {createFolders: false});
    const data = await zip.generateAsync({type: 'nodebuffer'});
    return patchDocument({
        data, keepOriginalStyles: true, outputType: 'nodebuffer',
        patches: {
            ...Object.fromEntries(Object.entries(buildScalarPatches(dataset)).filter(([key]) => manifest.fields[key])),
            ...(manifest.table ? buildTableRowPatches(dataset) : {}),
            ...buildGraphPatches(charts),
        },
    });
}

export async function validateGeneratedDocument(buffer: Buffer, original: ReportPackage, manifest: TemplateManifest) {
    const pkg = await validateTemplateArchive(buffer, reportConfig.outputBytes);
    validateGeneratedPlaceholders(pkg);
    const images = (p: ReportPackage) => p.xml.get('word/document.xml')!.getElementsByTagNameNS('*', 'blip').length;
    const rows = (p: ReportPackage) => p.xml.get('word/document.xml')!.getElementsByTagName('w:tr').length;
    if (images(pkg) !== images(original) + manifest.graphs.length || rows(pkg) !== rows(original) + (manifest.table ? 11 : 0))
        throw new ApplicationError('INCOMPLETE_REPORT', 'The report does not match the template chart or monthly row counts.');
}
