import {apiFetch, apiFetchBlob, apiFetchMultipart} from './apiFetch';
import type {Download, GenerateInput, ReportServices, Template} from '../types/report';

// B01: return staff-visible template metadata only.
export async function listReportTemplates(): Promise<readonly Pick<Template, 'id' | 'name' | 'originalFilename'>[]> {
    return apiFetch('/reports/templates');
}

export async function listReportYears(): Promise<readonly number[]> {
    return apiFetch('/reports/years');
}

// B02: the response retains the server's metadata and placeholder manifest.
export async function getReportTemplate(id: string): Promise<Template> {
    return apiFetch(`/reports/templates/${encodeURIComponent(id)}`);
}

// B03: no Content-Type override; apiFetchMultipart supplies authentication.
export async function uploadReportTemplate(file: File, name: string): Promise<Template> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('name', name);
    return apiFetchMultipart<Template>('/reports/templates', formData);
}

// B04: calculation and DOCX generation belong to the server.
export async function generateReportDocument(input: GenerateInput): Promise<Download> {
    return apiFetchBlob('/reports/generate', {method: 'POST', body: JSON.stringify(input)});
}

// B08: retrieve the original immutable DOCX through the authenticated API.
export async function downloadReportTemplate(id: string): Promise<Download> {
    return apiFetchBlob(`/reports/templates/${encodeURIComponent(id)}/download`, {method: 'GET'});
}

export const reportServices: ReportServices = {
    listReportTemplates, listReportYears, getReportTemplate, uploadReportTemplate, generateReportDocument, downloadReportTemplate,
};
