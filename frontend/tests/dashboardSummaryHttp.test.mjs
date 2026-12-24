import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';

function harness() {
    const requests = [];
    const response = { months: [{ month: 'January', totalWeight: 12.34 }], totals: { categories: { textileWaste: 12.34 }, grandTotal: 12.34 } };
    const source = readFileSync(new URL('../src/services/dataManagementService.ts', import.meta.url), 'utf8');
    const { outputText } = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2023 },
    });
    const exports = {};
    runInNewContext(outputText, { exports, URLSearchParams, require: id => {
        if (id === '../utils/dashboardCache') return {};
        assert.equal(id, './apiFetch.ts');
        return { apiFetch: async url => { requests.push(url); return response; } };
    } });
    return { service: exports, requests, response };
}

test('dashboard service sends the year and category subset, preserving backend totals', async () => {
    const { service, requests, response } = harness();
    const actual = await service.getSummaryByYear('2025', ['textileWaste', 'recyclables']);
    const url = new URL(requests[0], 'http://localhost');
    assert.equal(url.searchParams.get('year'), '2025');
    assert.equal(url.searchParams.get('categories'), 'textileWaste,recyclables');
    assert.equal(actual, response);
});

test('an empty public selection is explicit; omitted categories use backend defaults', async () => {
    const { service, requests } = harness();
    await service.getSummaryByYear('2025', []);
    await service.getSummaryByYear('2025');
    assert.equal(new URL(requests[0], 'http://localhost').searchParams.get('categories'), '');
    assert.equal(new URL(requests[1], 'http://localhost').searchParams.has('categories'), false);
});

test('preloads all public tab selections in one yearly request', async () => {
    const { service, requests } = harness();
    const groups = { diversion: ['foodWaste'], recycled: ['textileWaste'], breakdown: [] };
    await service.getSummaryByYear('2025', undefined, groups);
    assert.equal(requests.length, 1);
    const url = new URL(requests[0], 'http://localhost');
    assert.deepEqual(JSON.parse(url.searchParams.get('breakdowns')), groups);
    assert.equal(url.searchParams.has('categories'), false);
});

function loadSelector() {
    const source = readFileSync(new URL('../src/utils/dashboardSummary.ts', import.meta.url), 'utf8');
    const { outputText } = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2023 },
    });
    const exports = {};
    runInNewContext(outputText, { exports, require: () => { throw new Error('Local selection must not access services'); } });
    return exports.selectDashboardSummary;
}

test('switches tabs and individual categories using preloaded backend values only', () => {
    const select = loadSelector();
    const summary = {
        months: [{ month: 'January', textileWaste: 2.5, recyclables: 3.5, totalWeight: 500 }],
        categoryTotals: { textileWaste: 10, recyclables: 20 },
        breakdowns: {
            diversion: { monthlyTotals: [6], grandTotal: 30 },
            recycled: { monthlyTotals: [2.5], grandTotal: 10 },
            breakdown: { monthlyTotals: [0], grandTotal: 0 },
        },
    };
    const before = JSON.stringify(summary);
    assert.equal(select(summary, 'diversion', 'all').months[0].totalWeight, 6);
    assert.equal(select(summary, 'recycled', 'all').grandTotal, 10);
    assert.equal(select(summary, 'breakdown', 'all').months[0].totalWeight, 0);
    const category = select(summary, 'diversion', 'recyclables');
    assert.equal(category.months[0].totalWeight, 3.5);
    assert.equal(category.grandTotal, 20);
    assert.equal(category.categories, summary.categoryTotals);
    assert.equal(JSON.stringify(summary), before);
});

test('local selection is empty while the yearly data is loading', () => {
    const select = loadSelector();
    const view = select(null, 'diversion', 'all');
    assert.equal(view.months.length, 0);
    assert.equal(view.grandTotal, 0);
});
