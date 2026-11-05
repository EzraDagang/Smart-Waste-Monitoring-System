type Graph = { id: string; label: string };
type Template = { id: string; name: string; graphs: readonly Graph[] };
type GenerateInput = { templateId: string; year: number; captions: Record<string, string> };
type Download = { blob: Blob; filename: string };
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
