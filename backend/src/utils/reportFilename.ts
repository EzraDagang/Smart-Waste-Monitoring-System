export function buildReportFilename(year?: number) {
    return year === undefined ? 'Annual-Report-Template.docx' : 'Annual-Report-' + year + '.docx';
}
