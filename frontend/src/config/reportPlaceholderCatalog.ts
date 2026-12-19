export const scalarPlaceholders = [
    {key: 'year', description: 'Selected reporting year.'},
    {key: 'year_plus_1', description: 'Selected reporting year plus one.'},
    {key: 'year_plus_2', description: 'Selected reporting year plus two.'},
    {key: 'month_year', description: 'Month and year when the report is generated (Malaysia time).'},
    {key: 'food_waste', description: 'Annual open-air and anaerobic food waste combined (kg).'},
    {key: 'green_waste', description: 'Annual green waste composted in open-air piles (kg).'},
    {key: 'textile_waste', description: 'Annual textile waste recycled or reused (kg).'},
    {key: 'recyclables', description: 'Annual recyclable materials collected (kg).'},
    {key: 'total_waste_diversion', description: 'For normal text. Annual waste diversion grand total across all five categories (kg).'},
];

export const graphPlaceholders = [
    {key: 'graph_waste_diversion', description: 'Monthly waste diversion across all five categories.'},
    {key: 'graph_food_waste_open_air', description: 'Monthly food waste composted in open-air piles.'},
    {key: 'graph_food_waste_anaerobic', description: 'Monthly food waste treated by anaerobic digestion.'},
    {key: 'graph_green_waste_open_air', description: 'Monthly green waste composted in open-air piles.'},
    {key: 'graph_textile_waste', description: 'Monthly textile waste recycled or reused.'},
    {key: 'graph_recyclables', description: 'Monthly recyclable materials collected.'},
];

export const diversionColumns = [
    {key: 'month', label: 'Month'},
    {key: 'recyclables', label: 'Recyclables (kg)'},
    {key: 'textile_waste', label: 'Textile waste (kg)'},
    {key: 'green_waste', label: 'Green waste (kg)'},
    {key: 'food_waste_anaerobic', label: 'Food waste anaerobic (kg)'},
    {key: 'food_waste_open_air', label: 'Food waste open air (kg)'},
    {key: 'total', label: 'Total (kg)'},
];

export const tablePlaceholders = [
    {key: 'table_monthly_waste_diversion', description: 'Repeating row marker in the first cell, alongside the month placeholder.'},
    ...diversionColumns.map(({key, label}) => ({
        key: 'diversion_row_' + key, description: 'Monthly row — ' + label + '.',
    })),
    ...diversionColumns.slice(1).map(({key, label}) => ({
        key: 'diversion_total_' + key,
        description: key === 'total'
            ? 'For table only. Annual waste diversion grand total (kg). Use {{total_waste_diversion}} for normal text.'
            : 'For table only. TOTAL row — ' + label + '.',
    })),
];

export function reportPlaceholder(key: string) {
    return '{{' + key + '}}';
}

export const diversionTableRows = [
    diversionColumns.map(({label}, index) => index === 0 ? label + ' (' + reportPlaceholder('year') + ')' : label),
    diversionColumns.map(({key}, index) =>
        (index === 0 ? reportPlaceholder('table_monthly_waste_diversion') + ' ' : '') + reportPlaceholder('diversion_row_' + key)),
    diversionColumns.map(({key}, index) => index === 0 ? 'TOTAL' : reportPlaceholder('diversion_total_' + key)),
];
