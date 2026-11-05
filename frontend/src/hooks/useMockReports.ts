import {useState} from 'react';
import type {ReportsState} from '../types/report';

const samples = [
    {id: 'sample-annual', name: 'Annual Waste Summary', graphs: [{id: 'monthly-waste', label: 'Monthly waste'}]},
    {id: 'sample-recycling', name: 'Recycling Summary', graphs: [{id: 'recycling', label: 'Recycling'}, {id: 'composition', label: 'Waste composition'}]},
];

export default function useMockReports(): ReportsState {
    const [templates, setTemplates] = useState(samples);
    return {
        templates, isLoading: false, error: null,
        async loadTemplate(id) {
            const template = templates.find(item => item.id === id);
            if (!template) throw new Error('Sample template not found.');
            return template;
        },
        async uploadTemplate(_file, name) {
            setTemplates(previous => [...previous, {id: crypto.randomUUID(), name, graphs: samples[0].graphs}]);
        },
        async generateReport() {throw new Error('Report generation is not connected yet. No file was created.');},
    };
}

