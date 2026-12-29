import { ApplicationError } from './applicationError.js';
import { compostedAndRecycledInputs, foodWasteInputs, landfillInputs } from './wasteWeights.js';
import type { WasteInputKey } from './wasteWeights.js';

// UMZWC tracks cooking oil separately from waste (instructions/response.txt).
export type WasteStream = Exclude<WasteInputKey, 'used_cooking_oil'>;

function metric(name: string, fields: readonly WasteStream[], aliases: string[]) {
    return {
        name, fields, aliases, unit: 'kg',
        calculation: fields.length === 1 ? 'recorded' : 'sum',
        operations: ['summary', 'comparison', 'ranking', 'trend', 'distribution', 'threshold'],
        dimensions: ['date', 'collectionArea', 'dataResource', 'disposalMethod'],
    } as const;
}

// Keys follow the dashboard. Aliases of the same measurement share a single definition.
export const wasteMetrics = {
    wetWaste: metric('Wet waste mix', ['wet_waste_mix'], ['wet waste']),
    dryWaste: metric('Dry landscape waste', ['dry_waste_landscape'], ['dry waste']),
    foodWasteOpenAir: metric('Open-air food waste compost', ['food_waste_compost_open_air'],
        ['aerobic composting', 'open air food waste', 'food waste compost (open air piles)']),
    foodWasteAnaerobic: metric('Food waste digested (anaerobic digestion)', ['food_waste_anaerobic_digestion'],
        ['anaerobic composting', 'anaerobic food waste', 'food waste digestion']),
    greenWaste: metric('Green waste compost (open air piles)', ['green_waste_compost_open_air'],
        ['green waste', 'greenWasteOpenAir']),
    textileWaste: metric('Textile waste recycled/reused', ['textile_waste_recycled_reused'],
        ['textile waste', 'recycled textile', 'textile recycling', 'recycled textiles']),
    recyclables: metric('Waste/material separated & collected', ['waste_separated_collected'],
        ['separated recyclables', 'waste separated and collected']),
    foodWaste: metric('Food waste', foodWasteInputs, ['total food waste']),
    wasteToLandfill: metric('Waste sent to landfill', landfillInputs,
        ['landfill waste', 'waste to landfill', 'landfill']),
    wasteComposted: metric('Waste composted and recycled', compostedAndRecycledInputs,
        ['waste_composted', 'waste composted/recycled', 'waste diversion', 'diverted waste']),
};

export type WasteMetric = keyof typeof wasteMetrics;

function normalize(value: string) {
    return value.trim().toLowerCase().replace(/[_\s-]+/g, ' ');
}

export function resolveWasteMetric(value: string): WasteMetric {
    const input = typeof value === 'string' ? normalize(value) : '';
    if (['waste', 'total waste', 'total weight', 'recycling', 'composting'].includes(input)) {
        throw new ApplicationError('CLARIFICATION_REQUIRED', 'Specify the waste stream or dashboard total to use.', 400);
    }
    for (const id of Object.keys(wasteMetrics) as WasteMetric[]) {
        const { name, aliases, fields, calculation } = wasteMetrics[id];
        const names = [id, name, ...aliases];
        if (calculation === 'recorded') names.push(...fields);
        if (names.some(alias => normalize(alias) === input)) return id;
    }
    throw new ApplicationError('VALIDATION_ERROR', 'Unknown waste metric.', 400);
}

/** Composition and combined weights must use disjoint recorded streams. */
export function assertDisjointMetrics(metrics: readonly WasteMetric[]) {
    const seen = new Set<WasteStream>();
    for (const metric of metrics) {
        for (const field of wasteMetrics[metric].fields) {
            if (seen.has(field)) {
                throw new ApplicationError('VALIDATION_ERROR', 'Selected waste categories overlap.', 400);
            }
            seen.add(field);
        }
    }
}
