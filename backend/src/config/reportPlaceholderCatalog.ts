export const metrics = {
    recyclables: {column: 'wasteSeparatedCollected', label: 'Recyclables', colour: '#1663ac'},
    textile_waste: {column: 'textileWasteRecycledReused', label: 'Textiles', colour: '#884db3'},
    green_waste: {column: 'greenWasteCompostOpenAir', label: 'Green waste (open air)', colour: '#147d57'},
    food_waste_anaerobic: {column: 'foodWasteAnaerobicDigestion', label: 'Food (anaerobic)', colour: '#b65415'},
    food_waste_open_air: {column: 'foodWasteCompostOpenAir', label: 'Food (open air)', colour: '#e1ac30'},
} as const;
export type Metric = keyof typeof metrics;
export const categories = Object.keys(metrics) as Metric[];
export const graphs = [
    {id: 'graph_waste_diversion', label: 'Monthly waste diversion'},
    ...categories.map(key => ({id: 'graph_' + (key === 'green_waste' ? 'green_waste_open_air' : key),
        label: metrics[key].label, metric: key})),
];
export const scalars = ['year', 'month_year', 'year_plus_1', 'year_plus_2',
    'food_waste', 'green_waste', 'textile_waste', 'recyclables', 'total_waste_diversion'];
export const tableMarker = 'table_monthly_waste_diversion';
export const totalKeys = [...categories, 'total'] as const;
export const rowKeys = ['month', ...totalKeys] as const;
export const rowTokens = rowKeys.map(key => 'diversion_row_' + key);
export const totalTokens = totalKeys.map(key => 'diversion_total_' + key);
