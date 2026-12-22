import {createCanvas} from '@napi-rs/canvas';
import {reportConfig as config} from '../config/reportConfig.js';
import {categories, graphs, metrics} from '../config/reportPlaceholderCatalog.js';
import type {ChartAsset, ReportDataset, TemplateManifest} from '../types/report.js';
import {ApplicationError} from '../utils/applicationError.js';

export function buildChartConfiguration(id: string, dataset: ReportDataset) {
    const graph = graphs.find(g => g.id === id);
    if (!graph) throw new ApplicationError('UNKNOWN_GRAPH', 'Unsupported chart.', 422);
    const series = 'metric' in graph ? [graph.metric] : categories;
    return {title: graph.label + ' (kg)  /  ' + dataset.year, series, months: dataset.months, count: dataset.count};
}

export function getGraphImageDimensions() {
    return {width: config.displayWidth, height: config.displayWidth * config.chartHeight / config.chartWidth};
}

export function renderChartPng({title, series, months, count}: ReturnType<typeof buildChartConfiguration>) {
    const {chartWidth: width, chartHeight: height} = config;
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');
    try {
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = '#173d38';
        ctx.font = 'bold 38px Arial, sans-serif';
        ctx.fillText(title, 32, 54);
        ctx.font = '24px Arial, sans-serif';
        if (series.length > 1) {
            let x = 32;
            for (const key of series) {
                ctx.fillStyle = metrics[key].colour;
                ctx.fillRect(x, 86, 22, 22);
                ctx.fillStyle = '#183338';
                ctx.fillText(metrics[key].label, x + 32, 106);
                x += ctx.measureText(metrics[key].label).width + 62;
            }
        }
        const peak = Math.max(...months.map(m => series.reduce((sum, key) => sum + m[key], 0))) / 100;
        const scale = 10 ** Math.floor(Math.log10((peak || 1) / 5));
        const step = Math.ceil((peak || 1) / 5 / scale) * scale;
        const left = 200, bottom = height - 72, plot = bottom - 156, spacing = (width - left - 30) / 12;
        ctx.textAlign = 'right';
        for (let i = 0; i <= 5; i++) {
            const y = bottom - i * plot / 5;
            ctx.fillStyle = '#d1dedd';
            ctx.fillRect(left, y, width - left - 30, 2);
            ctx.fillStyle = '#324b50';
            ctx.fillText((step * i).toLocaleString('en-US', {maximumFractionDigits: 3}), left - 16, y + 8, left - 24);
        }
        ctx.textAlign = 'center';
        months.forEach((month, index) => {
            const x = left + (index + 0.5) * spacing;
            let y = bottom;
            for (const key of series) {
                const h = month[key] / 100 / (step * 5) * plot;
                ctx.fillStyle = metrics[key].colour;
                ctx.fillRect(x - spacing * 0.32, y - h, spacing * 0.64, h);
                y -= h;
            }
            ctx.fillStyle = '#324b50';
            ctx.fillText(month.month.slice(0, 3), x, bottom + 38);
        });
        if (!count) ctx.fillText('No approved submissions for this year', width / 2, bottom - plot / 2);
        const bytes = canvas.toBuffer('image/png');
        if (bytes.length > config.pngBytes) throw new ApplicationError('CHART_LIMIT', 'Chart exceeds size limit.');
        return bytes;
    } finally {
        canvas.width = canvas.height = 1;
    }
}

export function renderReportCharts(dataset: ReportDataset, manifest: TemplateManifest): ChartAsset[] {
    return graphs.filter(graph => manifest.graphs.includes(graph.id)).map(({id}) => ({
        id, data: renderChartPng(buildChartConfiguration(id, dataset)), transformation: getGraphImageDimensions(),
    }));
}
