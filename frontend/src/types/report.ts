type Graph = { id: string; label: string };
export type Template = {
    id: string; name: string; originalFilename: string | null; graphs: readonly Graph[];
    manifest?: Readonly<Record<string, unknown>>;
};
export type GenerateInput = { templateId: string; year: number };
export type Download = { blob: Blob; filename: string };
export type UploadProps = {
    file: File | null; error: string; pending: boolean;
    onFileChange: (file: File | null) => void;
    onUpload: () => void;
};
export type CaptionProps = {
    graphs: readonly Graph[]; captions: Record<string, string>; maxLength: number; disabled: boolean;
    onCaptionChange: (graphId: string, text: string) => void;
};
export type ReportsState = {
    templates: readonly Pick<Template, 'id' | 'name' | 'originalFilename'>[]; isLoading: boolean; error: string | null;
    loadTemplate: (id: string) => Promise<Template>;
    // A14 owns refreshing the template list after a successful upload.
    uploadTemplate: (file: File, name: string) => Promise<unknown>;
    generateReport: (input: GenerateInput) => Promise<Download>;
    downloadTemplate: (id: string) => Promise<Download>;
};

// Shared service boundary for the HTTP implementation and mock adapter.
export type ReportServices = {
    listReportTemplates: () => Promise<readonly Pick<Template, 'id' | 'name' | 'originalFilename'>[]>;
    listReportYears: () => Promise<readonly number[]>;
    getReportTemplate: (id: string) => Promise<Template>;
    uploadReportTemplate: (file: File, name: string) => Promise<Template>;
    generateReportDocument: (input: GenerateInput) => Promise<Download>;
    downloadReportTemplate: (id: string) => Promise<Download>;
};
