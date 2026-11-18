import type {ReportServices} from '../types/report';

const samples = [
    {id: 'sample-annual', name: 'Annual Waste Summary', graphs: [{id: 'monthly-waste', label: 'Monthly waste'}]},
    {id: 'sample-recycling', name: 'Recycling Summary', graphs: [{id: 'recycling', label: 'Recycling'}, {id: 'composition', label: 'Waste composition'}]},
];

export default function createMockReportServices(): ReportServices {
        let templates = [...samples];
        return {
            async listReportTemplates() {
                return [...templates];
            },
            async getReportTemplate(id) {
                const template = templates.find(item => item.id === id);
                if (!template) throw new Error('Sample template not found.');
                return template;
            },
            async uploadReportTemplate(_file, name) {
                const template = {id: crypto.randomUUID(), name, graphs: samples[0].graphs};
                templates = [...templates, template];
                return template;
            },
            async generateReportDocument() {
                throw new Error('Report generation is not connected yet. No file was created.');
            },
        };
}

