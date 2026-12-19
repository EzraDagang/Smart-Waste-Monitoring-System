import type {ReportServices, Template} from '../types/report';

const annualTemplate: Template = {
    id: 'sample-annual', name: 'Annual Report',
    originalFilename: 'annual-report.docx',
    graphs: [{id: 'monthly-waste', label: 'Monthly waste'}],
};

export default function createMockReportServices(): ReportServices {
    let current = annualTemplate;
    // Keep immutable originals in memory only; reload restores the bundled sample.
    const originals = new Map<string, File>();
    return {
        async listReportTemplates() {return [current];},
        async listReportYears() {return [2024, 2023];},
        async getReportTemplate(id) {
            if (current.id !== id) throw new Error('The current Annual Report template has changed. Please try again.');
            return current;
        },
        async uploadReportTemplate(file) {
            const revision = {...annualTemplate, id: crypto.randomUUID(), originalFilename: file.name};
            originals.set(revision.id, file);
            current = revision;
            return revision;
        },
        async downloadReportTemplate(id) {
            const uploaded = originals.get(id);
            if (uploaded) return {blob: uploaded, filename: uploaded.name};
            if (id !== annualTemplate.id) throw new Error('Annual Report template not found.');
            const response = await fetch(`${import.meta.env.BASE_URL}report-templates/annual-report.docx`);
            if (!response.ok) throw new Error('Unable to download the sample Annual Report template.');
            return {blob: await response.blob(), filename: 'annual-report.docx'};
        },
        async generateReportDocument() {
            throw new Error('Report generation is not connected yet. No file was created.');
        },
    };
}
