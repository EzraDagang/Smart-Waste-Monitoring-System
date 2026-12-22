import { describe, expect, it } from 'vitest';
import { deriveWasteWeights, weightToHundredths } from '../../utils/wasteWeights.js';

describe('deriveWasteWeights', () => {
    it('applies the confirmed formulas and excludes oil from waste totals', () => {
        const result = deriveWasteWeights({
            wet_waste_mix: '10.10', dry_waste_landscape: '2.20',
            food_waste_compost_open_air: '3.30', food_waste_anaerobic_digestion: '4.40',
            green_waste_compost_open_air: '5.50', textile_waste_recycled_reused: '6.60',
            waste_separated_collected: '7.70', used_cooking_oil: 999,
        });
        expect(result).toMatchObject({ aerobic_composting: 3.3, anaerobic_composting: 4.4,
            waste_composted: 27.5, waste_to_landfill: 12.3 });
        expect(result.inputs.used_cooking_oil).toBe(999);
    });

    it('uses zero for missing and null inputs without mutating the source', () => {
        const input = Object.freeze({ food_waste_compost_open_air: null });
        expect(deriveWasteWeights(input)).toMatchObject({ aerobic_composting: 0,
            anaerobic_composting: 0, waste_composted: 0, waste_to_landfill: 0 });
    });

    it('avoids floating-point addition drift', () => {
        expect(deriveWasteWeights({ wet_waste_mix: 0.1, dry_waste_landscape: 0.2 }).waste_to_landfill).toBe(0.3);
    });

    it.each(['12abc', '', ' ', '-1', 'Infinity', 'NaN', -1, Infinity, NaN, true])('rejects invalid input %j', value => {
        expect(() => weightToHundredths(value as number)).toThrow();
    });
});
