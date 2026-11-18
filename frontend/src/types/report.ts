type Graph = { id: string; label: string };
export type Template = { id: string; name: string; graphs: readonly Graph[] };
export type GenerateInput = { templateId: string; year: number; captions: Record<string, string> };
export type Download = { blob: Blob; filename: string };
export type UploadProps = {
    file: File | null; name: string; error: string; pending: boolean;
    onFileChange: (file: File | null) => void;
    onNameChange: (name: string) => void;
    onUpload: () => void;
};
export type CaptionProps = {
    graphs: readonly Graph[]; captions: Record<string, string>; maxLength: number; disabled: boolean;
    onCaptionChange: (graphId: string, text: string) => void;
};
export type ReportsState = {
    templates: readonly Pick<Template, 'id' | 'name'>[]; isLoading: boolean; error: string | null;
    loadTemplate: (id: string) => Promise<Template>;
    // A14 owns refreshing the template list after a successful upload.
    uploadTemplate: (file: File, name: string) => Promise<unknown>;
    generateReport: (input: GenerateInput) => Promise<Download>;
};

// Service boundary for B01-B04; implementations are supplied separately.
export type ReportServices = {
    listReportTemplates: () => Promise<readonly Pick<Template, 'id' | 'name'>[]>;
    getReportTemplate: (id: string) => Promise<Template>;
    uploadReportTemplate: (file: File, name: string) => Promise<Template>;
    generateReportDocument: (input: GenerateInput) => Promise<Download>;
};
