/*
 * NFR002: the system shall process waste data submissions within 2 seconds.
 *
 * Pass criteria (k6 exits non-zero if any is missed):
 *   - p95 response time < 2000 ms for single submissions
 *   - p95 response time < 2000 ms for bulk submissions
 *   - fewer than 1% of requests fail, and every planned request was sent
 *
 * WARNING: this inserts real rows. Use a separate test Supabase project.
 * Usage instructions are in load-tests/README.md.
 */
import http from 'k6/http';
import { check, fail, sleep } from 'k6';

const env = (name, fallback) => __ENV[name] || fallback;
const count = (name, fallback) => {
    const value = Number(env(name, fallback));
    if (!Number.isInteger(value) || value < 1) throw new Error(`${name} must be a positive whole number`);
    return value;
};

const API_URL = env('API_URL', 'http://localhost:5000/api').replace(/\/+$/, '');
const SINGLE_USERS = count('SINGLE_USERS', 10);
const SINGLE_REQUESTS = count('SINGLE_REQUESTS', 200);
const BULK_USERS = count('BULK_USERS', 3);
const BULK_REQUESTS = count('BULK_REQUESTS', 50);
// The frontend splits CSV uploads into requests of at most 100 rows.
const BULK_ROWS = count('BULK_ROWS', 100);
const LIMIT_MS = 2000;

const thresholds = {};
for (const [type, planned] of [['single', SINGLE_REQUESTS], ['bulk', BULK_REQUESTS]]) {
    thresholds[`http_req_duration{type:${type}}`] = [`p(95)<${LIMIT_MS}`];
    // Failed requests can be fast, so latency only counts if requests succeed.
    thresholds[`http_req_failed{type:${type}}`] = ['rate<0.01'];
    thresholds[`http_reqs{type:${type}}`] = [`count>=${planned}`];
}

export const options = {
    scenarios: {
        single: {
            executor: 'shared-iterations',
            exec: 'single',
            vus: SINGLE_USERS,
            iterations: SINGLE_REQUESTS,
            maxDuration: '10m',
        },
        // Starts at the same time as the single scenario.
        bulk: {
            executor: 'shared-iterations',
            exec: 'bulk',
            vus: BULK_USERS,
            iterations: BULK_REQUESTS,
            maxDuration: '10m',
        },
    },
    thresholds,
    summaryTrendStats: ['avg', 'med', 'p(95)', 'max'],
};

const weight = () => Math.round(Math.random() * 5000) / 100;

// Same fields as the submission form, plus a batch_id so test rows can be removed.
function record(dataResource, batchId) {
    const row = {
        date: new Date().toISOString().slice(0, 10),
        wet_waste_mix: weight(),
        dry_waste_landscape: weight(),
        food_waste_compost_open_air: weight(),
        food_waste_anaerobic_digestion: weight(),
        green_waste_compost_open_air: weight(),
        textile_waste_recycled_reused: weight(),
        waste_separated_collected: weight(),
        used_cooking_oil: weight(),
        main_disposal_method: 'Recycling',
        data_resource: dataResource,
        batch_id: batchId,
    };
    if (__ENV.COLLECTION_POINT_ID) row.collection_point_id = __ENV.COLLECTION_POINT_ID;
    if (__ENV.COLLECTION_AREA) row.main_collection_area = __ENV.COLLECTION_AREA;
    return row;
}

function submit(session, payload, type) {
    const response = http.post(`${API_URL}/submissions/`, JSON.stringify(payload), {
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.token}`,
            'x-user-email': session.email,
        },
        tags: { type },
        timeout: '60s',
    });
    const expected = Array.isArray(payload) ? payload.length : 1;
    const saved = check(response, {
        'all rows saved': (r) => {
            if (r.status !== 200) return false;
            const body = r.json();
            return body.success === true && body.ids.length === expected;
        },
    }, { type });
    return { response, saved };
}

export function setup() {
    if (__ENV.CONFIRM_TEST_DB !== 'yes') {
        fail('This test inserts thousands of rows. Set CONFIRM_TEST_DB=yes once the backend uses a test database.');
    }
    for (const name of ['SUPABASE_URL', 'SUPABASE_KEY', 'TEST_EMAIL', 'TEST_PASSWORD']) {
        if (!__ENV[name]) fail(`Missing environment variable: ${name}`);
    }

    const login = http.post(
        `${__ENV.SUPABASE_URL.replace(/\/+$/, '')}/auth/v1/token?grant_type=password`,
        JSON.stringify({ email: __ENV.TEST_EMAIL, password: __ENV.TEST_PASSWORD }),
        { headers: { 'Content-Type': 'application/json', apikey: __ENV.SUPABASE_KEY }, tags: { type: 'login' } },
    );
    if (login.status !== 200) fail(`Login failed (${login.status}): ${login.body || login.error}`);

    const session = {
        token: login.json('access_token'),
        email: __ENV.TEST_EMAIL,
        runId: `NFR002-${Date.now()}`,
    };
    console.log(`Run ID: ${session.runId}`);

    // Stop early on a setup problem. This request is not part of the results.
    const { response, saved } = submit(session, record('Form Submission', `${session.runId}-check`), 'preflight');
    if (!saved) fail(`Check submission failed (${response.status}): ${response.body || response.error}`);
    return session;
}

export function single(session) {
    submit(session, record('Form Submission', `${session.runId}-S-${__VU}-${__ITER}`), 'single');
    sleep(1);
}

export function bulk(session) {
    const batchId = `${session.runId}-B-${__VU}-${__ITER}`;
    submit(session, Array.from({ length: BULK_ROWS }, () => record('Batch Upload', batchId)), 'bulk');
    sleep(1);
}

export function handleSummary(data) {
    const metric = (name, type) => data.metrics[`${name}{type:${type}}`];
    const lines = ['', 'NFR002 - submissions processed within 2 seconds (p95)', ''];
    let passed = true;

    for (const type of ['single', 'bulk']) {
        const time = metric('http_req_duration', type);
        const failed = metric('http_req_failed', type);
        const sent = metric('http_reqs', type);
        if (!time || !failed || !sent || !sent.values.count) {
            passed = false;
            lines.push(`${type}: NO DATA`);
            continue;
        }
        const ok = [time, failed, sent].every((m) => Object.values(m.thresholds).every((t) => t.ok));
        passed = passed && ok;
        const ms = (key) => `${Math.round(time.values[key])} ms`;
        lines.push(
            `${type}: ${ok ? 'PASS' : 'FAIL'}`,
            `  requests ${sent.values.count}, failed ${(failed.values.rate * 100).toFixed(2)}%`,
            `  avg ${ms('avg')}, median ${ms('med')}, p95 ${ms('p(95)')}, max ${ms('max')}`,
        );
    }
    lines.push('', `Overall: ${passed ? 'PASS' : 'FAIL'}`, 'Full results: nfr002-results.json', '');

    // setup_data holds the access token, so leave it out of the saved evidence.
    const { setup_data: _session, ...results } = data;
    const config = { SINGLE_USERS, SINGLE_REQUESTS, BULK_USERS, BULK_REQUESTS, BULK_ROWS, LIMIT_MS };
    return {
        stdout: lines.join('\n'),
        'nfr002-results.json': JSON.stringify({ finishedAt: new Date().toISOString(), passed, config, ...results }, null, 2),
    };
}
