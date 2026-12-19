import type {Metric, metrics} from '../config/reportPlaceholderCatalog.js';
export type ReportActor = {id: string, role: 'admin' | 'super_admin'};
export type ReportFilters = {year: number};
export type ReportGenerateInput = ReportFilters & {templateId: string};
export type TemplateManifest = {fields: Record<string, number>, graphs: string[], table: string | null};
export type TemplateMetadata = {
    id: string, name: string, originalFilename: string | null, storageKey: string, sha256: string, manifest: TemplateManifest,
    contract: number, generator: string, createdBy: string | null
};
export type ReportRecord = {date: string} & Record<typeof metrics[Metric]['column'], string | null>;
export type Weights = Record<Metric | 'total', number>;
export type Month = Weights & {month: string};
export type ReportDataset = {
    year: number, months: Month[], totals: Weights, rows: Record<keyof Month, string>[],
    count: number, fetchedAt: string
};
export type ChartAsset = {id: string, data: Buffer, transformation: {width: number, height: number}};
export type GenerationMetadata = Pick<TemplateMetadata, 'sha256'|'contract'|'generator'> &
    Pick<ReportDataset, 'count'|'fetchedAt'> & {bytes: number};
export type ReportOutput = {buffer: Buffer, filename: string, metadata: GenerationMetadata};
export type ReportJob = {kind: 'inspect', buffer: Uint8Array} |
    {kind: 'generate', input: ReportGenerateInput, actor: ReportActor};
