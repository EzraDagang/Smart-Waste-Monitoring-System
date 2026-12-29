// After the backend build, run with the port of a disposable local PostgreSQL cluster owned by ai_fixture.
import assert from 'node:assert/strict';

const port = Number(process.argv[2]);
assert(Number.isInteger(port) && port > 1024 && port < 65536 && port !== 5432);
process.env.DATABASE_URL = 'postgres://ai_fixture@127.0.0.1:' + port + '/postgres';
process.env.SUPABASE_URL = 'http://127.0.0.1:54321';
process.env.SUPABASE_SECRET_KEY = 'local-test-only';

const { db } = await import('../../dist/config/databaseConnection.js');
const { fetchApprovedWasteData, getWasteSummary, compareWaste, rankWaste, getWasteTrend,
    getWasteDistribution, getWasteComposition, filterWasteByThreshold, getKpiPerformance } =
    await import('../../dist/services/wasteAnalyticsService.js');
const sql = db.$client;
const staff = { user: { id: 'fixture' }, userRole: 'admin' };
const faculty = 'Faculty of Computer Science and Information Technology (FCSIT/FSKTM)';
const period = { kind: 'year', year: 2025 };

try {
    await sql`create temporary table waste_submissions (
        id uuid default gen_random_uuid(),
        date date, status text, main_collection_area text, data_resource text, main_disposal_method text,
        wet_waste_mix numeric(10,2), dry_waste_landscape numeric(10,2),
        food_waste_compost_open_air numeric(10,2), food_waste_anaerobic_digestion numeric(10,2),
        green_waste_compost_open_air numeric(10,2), textile_waste_recycled_reused numeric(10,2),
        waste_separated_collected numeric(10,2), used_cooking_oil numeric(10,2) default 100,
        waste_to_landfill numeric(10,2) default 999, waste_composted numeric(10,2) default 999
    )`;
    await sql`insert into pg_temp.waste_submissions (date, status, main_collection_area, data_resource,
        main_disposal_method, wet_waste_mix, dry_waste_landscape, food_waste_compost_open_air,
        food_waste_anaerobic_digestion, green_waste_compost_open_air, textile_waste_recycled_reused,
        waste_separated_collected) values
        ('2024-12-31','Approved',${faculty},'Batch Upload','Landfill',100,0,0,0,0,0,0),
        ('2025-01-01','Approved',${faculty},'Batch Upload','Landfill',0.10,0.20,1,2,3,4,5),
        ('2025-01-01','Approved',${faculty},'Manual Entry','Recycling',0.50,0.10,2,4,6,8,10),
        ('2025-01-01','Approved','Other','Batch Upload','Landfill',12,0,0,0,0,0,0),
        ('2025-01-01','Pending',${faculty},'Batch Upload','Landfill',100,0,0,0,0,0,0),
        ('2025-01-01','Rejected',${faculty},'Batch Upload','Landfill',100,0,0,0,0,0,0),
        ('2025-12-31','Approved',${faculty},'Batch Upload','Landfill',0,0,0,0,0,0,0),
        ('2026-01-01','Approved',${faculty},'Batch Upload','Landfill',100,0,0,0,0,0,0)`;

    const query = { metric: 'landfill', period, collectionArea: 'FSKTM' };
    const data = await fetchApprovedWasteData(staff, query);
    assert.equal(data.filters.collectionArea, faculty);
    assert.equal(data.recordCount, 3);
    assert.deepEqual(data.observations, [
        { date: '2025-01-01', group: null, recordCount: 2, sumHundredths: 90, minHundredths: 30, maxHundredths: 60 },
        { date: '2025-12-31', group: null, recordCount: 1, sumHundredths: 0, minHundredths: 0, maxHundredths: 0 },
    ]);
    const filtered = await fetchApprovedWasteData(staff, {
        ...query, dataResource: 'Batch Upload', disposalMethod: 'Landfill',
    });
    assert.equal(filtered.recordCount, 2);
    assert.equal(filtered.observations[0].sumHundredths, 30);
    const areas = await fetchApprovedWasteData(staff, { metric: 'landfill', period, groupBy: 'collectionArea' });
    assert.equal(areas.recordCount, 4);
    assert.equal(areas.observations.find(row => row.group === 'Other').sumHundredths, 1200);
    const food = await fetchApprovedWasteData(staff, { ...query, metric: 'food waste' });
    assert.equal(food.observations[0].sumHundredths, 900);
    const diverted = await fetchApprovedWasteData(staff, { ...query, metric: 'waste diversion' });
    assert.equal(diverted.observations[0].sumHundredths, 4500);
    const empty = await fetchApprovedWasteData(staff, { ...query, period: { kind: 'month', year: 2025, month: 3 } });
    assert.deepEqual(empty.observations, []);

    const sum = { method: 'sum' };
    const campus = { metric: 'landfill', period };
    const submissions = await getWasteSummary(staff, query, { method: 'average', per: 'submission' });
    assert.equal(submissions.result.value, 0.30);
    const monthly = await getWasteSummary(staff, query, { method: 'average', per: 'month' });
    assert.equal(monthly.result.value, 0.45);
    assert.deepEqual(monthly.coverage.observedMonths, ['2025-01', '2025-12']);
    const perArea = await getWasteSummary(staff, campus, { method: 'average', per: 'collectionArea' });
    assert.equal(perArea.result.value, 6.45);
    const yearly = await compareWaste(staff, { ...query, period: { kind: 'year', year: 2024 } }, query, sum);
    assert.equal(yearly.baseline.result.value, 100);
    assert.equal(yearly.comparison.result.value, 0.90);
    assert.equal(yearly.change.percentageChange, -99.1);
    const byArea = await compareWaste(staff, query, { ...query, collectionArea: 'Other' }, sum);
    assert.equal(byArea.change.absoluteChange, 11.10);
    const byCategory = await compareWaste(staff, query, { ...query, metric: 'food waste' }, sum);
    assert.equal(byCategory.change.percentageChange, 900);
    const top = await rankWaste(staff, campus, {
        aggregation: sum, groupBy: 'collectionArea', sortOrder: 'DESC', limit: 1,
    });
    assert.deepEqual(top.entries.map(entry => [entry.key, entry.value]), [['Other', 12]]);
    const bottom = await rankWaste(staff, query, {
        aggregation: sum, groupBy: 'month', sortOrder: 'ASC', limit: 1,
    });
    assert.deepEqual(bottom.entries.map(entry => [entry.key, entry.value]), [['2025-12', 0]]);
    const trend = await getWasteTrend(staff, query, 'month');
    assert.equal(trend.points[1].result, null);
    assert.equal(trend.points.at(-1).change, null);
    assert.equal(trend.overall.percentageChange, -100);
    const distribution = await getWasteDistribution(staff, campus, 'collectionArea');
    assert.equal(distribution.denominator, 12.90);
    assert.equal(distribution.entries.find(entry => entry.key === faculty).percentage, 9000 / 1290);
    const composition = await getWasteComposition(staff, { period, collectionArea: 'FSKTM' }, ['food waste', 'green waste']);
    assert.equal(composition.denominator, 18);
    assert.deepEqual(composition.entries.map(entry => entry.percentage), [50, 50]);
    const threshold = { operator: 'between', value: 0.30, upper: 0.60 };
    const matches = await filterWasteByThreshold(staff, query, { applyTo: 'submission', threshold });
    assert.equal(matches.recordCount, 3);
    assert.equal(matches.matchedCount, 2);
    assert.deepEqual(matches.entries.map(row => row.value).sort(), [0.30, 0.60]);
    const filteredGroups = await filterWasteByThreshold(staff, query, {
        applyTo: 'group', groupBy: 'month', aggregation: sum, threshold,
    });
    assert.equal(filteredGroups.entries.length, 0);
    const changes = await filterWasteByThreshold(staff, campus, {
        applyTo: 'percentageChange', groupBy: 'collectionArea', baselinePeriod: { kind: 'year', year: 2024 },
        threshold: { operator: 'lt', value: -10 },
    });
    assert.equal(changes.entries[0].percentageChange, -99.1);
    assert.equal(changes.unpairedCount, 1);

    await sql`create temporary table kpi_target (
        id bigint generated by default as identity, created_at timestamptz default now(), title text,
        "targetValue" bigint, unit text, "startDate" date, "endDate" date, category text, metric_key text,
        aggregation text, collection_area text, disposal_method text, status text
    )`;
    await sql`create temporary table waste_columns (column_name text, type text, is_active boolean)`;
    await sql`insert into pg_temp.waste_columns values ('wet_waste_mix','numeric',true)`;
    await sql`insert into pg_temp.kpi_target (title, "targetValue", unit, "startDate", "endDate", metric_key,
        aggregation, collection_area, disposal_method) values
        ('Annual submissions', 3, 'submissions', '2025-01-01', '2025-12-31', null, 'count', ${faculty}, null),
        ('Daily mean', 1, 'kg', '2025-01-01', '2025-12-31', 'wet_waste_mix', 'average', ${faculty}, null),
        ('Landfill wet', 1, 'kg', '2025-01-01', '2025-12-31', 'wet_waste_mix', 'sum', ${faculty}, 'Landfill')`;
    const dec = await getKpiPerformance(staff, 'annual submissions', { kind: 'month', month: 12, year: 2025 });
    assert.equal(dec.entries.length, 1);
    assert.equal(dec.recordCount, 3);
    assert.equal(dec.latest.achieved, true);
    assert.equal(dec.latest.differenceFromTarget, 0);
    const mean = await getKpiPerformance(staff, 'Daily mean');
    assert.ok(Math.abs(mean.latest.value - 0.2) < 1e-10);
    const landfill = await getKpiPerformance(staff, 'Landfill wet');
    assert.equal(landfill.latest.value, 0.1);
    assert.equal(landfill.recordCount, 2);
    const missing = await getKpiPerformance(staff, 'Landfill wet', { kind: 'month', month: 3, year: 2025 });
    assert.equal(missing.status, 'NO_DATA');
    assert.equal(missing.latest, null);
    console.log('Waste analytics PostgreSQL checks passed.');
} finally {
    await sql.end();
}
