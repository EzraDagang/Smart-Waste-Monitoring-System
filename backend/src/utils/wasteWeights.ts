import { ApplicationError } from './applicationError.js';

export const wasteInputKeys = [
    'wet_waste_mix', 'dry_waste_landscape', 'food_waste_compost_open_air',
    'food_waste_anaerobic_digestion', 'green_waste_compost_open_air',
    'textile_waste_recycled_reused', 'waste_separated_collected', 'used_cooking_oil',
] as const;
export type WasteInputKey = typeof wasteInputKeys[number];
export type WasteWeightInputs = Partial<Record<WasteInputKey, number | string | null>>;

// Shared by the dashboard derivation and database-side assistant queries.
export const foodWasteInputs = ['food_waste_compost_open_air', 'food_waste_anaerobic_digestion'] as const;
export const compostedAndRecycledInputs = [
    ...foodWasteInputs, 'green_waste_compost_open_air', 'textile_waste_recycled_reused', 'waste_separated_collected',
] as const;
export const landfillInputs = ['wet_waste_mix', 'dry_waste_landscape'] as const;

/** Database numeric values can arrive as strings. Missing measurements retain the existing zero default. */
export function weightToHundredths(value: number | string | null | undefined): number {
    if (value == null) return 0;
    if ((typeof value !== 'number' && typeof value !== 'string') ||
        (typeof value === 'string' && !/^\d+(?:\.\d+)?$/.test(value.trim()))) {
        throw new ApplicationError('VALIDATION_ERROR', 'Waste weights must be non-negative finite numbers', 400);
    }
    const number = Number(value);
    const hundredths = Math.round((number + Number.EPSILON) * 100);
    if (!Number.isFinite(number) || number < 0 || !Number.isSafeInteger(hundredths)) {
        throw new ApplicationError('VALIDATION_ERROR', 'Waste weight is outside the supported range', 400);
    }
    return hundredths;
}

/** Pure derivation from the eight recorded streams; stored derived fields are never consulted. */
export function deriveWasteWeights(input: WasteWeightInputs) {
    const c = Object.fromEntries(wasteInputKeys.map(key => [key, weightToHundredths(input[key])])) as Record<WasteInputKey, number>;
    const composted = compostedAndRecycledInputs.reduce((sum, key) => sum + c[key], 0);
    const landfill = landfillInputs.reduce((sum, key) => sum + c[key], 0);
    if (!Number.isSafeInteger(composted + landfill)) {
        throw new ApplicationError('VALIDATION_ERROR', 'Waste total is outside the supported range', 400);
    }
    return {
        inputs: Object.fromEntries(wasteInputKeys.map(key => [key, c[key] / 100])) as Record<WasteInputKey, number>,
        aerobic_composting: c.food_waste_compost_open_air / 100,
        anaerobic_composting: c.food_waste_anaerobic_digestion / 100,
        waste_composted: composted / 100,
        waste_to_landfill: landfill / 100,
    };
}
