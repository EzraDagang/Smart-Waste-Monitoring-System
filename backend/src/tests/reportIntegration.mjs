/**
 * Run after npm run build with an empty disposable local PostgreSQL cluster.
 * This deliberately never reads the project's configured credentials.
 */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {once} from 'node:events';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {randomUUID} from 'node:crypto';
import express from 'express';
import postgres from 'postgres';
import JSZip from 'jszip';

const port = Number(process.argv[2]);
assert(Number.isInteger(port) && port > 1024 && port < 65536 && port !== 5432);
process.env.DATABASE_URL = 'postgres://report_test@127.0.0.1:' + port + '/postgres';
process.env.SUPABASE_SECRET_KEY = 'local-test-only';
const admin = postgres(process.env.DATABASE_URL);
const database = 'annual_' + randomUUID().replaceAll('-', '');
await admin.unsafe('create database ' + database);
process.env.DATABASE_URL = process.env.DATABASE_URL.replace(/postgres$/, database);
const db = postgres(process.env.DATABASE_URL);
const userId = randomUUID();
const objects = new Map();
const storage = express();
storage.get('/auth/v1/user', (_req, res) => res.json({id: userId, aud: 'authenticated'}));
let role = 'ptj';
storage.get('/rest/v1/user_roles', (_req, res) => res.json({role}));
storage.post('/storage/v1/object/report-templates/annual/:name', express.raw({type: '*/*', limit: '10mb'}), (req, res) => {
    objects.set(req.params.name, req.body);
    res.json({Key: req.params.name});
});
storage.get('/storage/v1/object/report-templates/annual/:name', (req, res) => {
    res.type('application/octet-stream').send(objects.get(req.params.name));
});
storage.delete('/storage/v1/object/report-templates', express.json(), (req, res) => {
    for (const path of req.body.prefixes) objects.delete(path.split('/').pop());
    res.json([]);
});

async function listen(app) {
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return 'http://127.0.0.1:' + server.address().port;
}

async function testReports() {
    process.env.SUPABASE_URL = await listen(storage);
    await db.unsafe(`
        do $$begin create role anon; exception when duplicate_object then null; end$$;
        do $$begin create role authenticated; exception when duplicate_object then null; end$$;
        create schema storage;
        create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
        create table storage.objects (bucket_id text);
        create table config (config_key text, config_value text);
        insert into config values ('role_permissions','[{"value":"admin","permissions":["Dashboard"]},{"value":"ptj","permissions":[]}]');
        create table waste_submissions (id uuid default gen_random_uuid(), date date, status text,
            waste_separated_collected numeric default 1, textile_waste_recycled_reused numeric default 2,
            green_waste_compost_open_air numeric default 3, food_waste_anaerobic_digestion numeric default 4,
            food_waste_compost_open_air numeric default 5);
        insert into waste_submissions(date,status) select '2024-01-01','Approved' from generate_series(1,1001);
        insert into waste_submissions(date,status) values ('2024-12-31','Approved'),('2024-02-01','Pending'),
            ('2024-02-01','Rejected'),('2023-12-31','Approved'),('2025-01-01','Approved'),
            ('2022-01-01','Pending'),('2021-01-01','Rejected'),('1999-12-31','Approved'),('9999-01-01','Approved');
    `).simple();
    const setup = () => promisify(execFile)(process.execPath, ['db/seed/setupReports.mjs']);
    await setup();
    assert.deepEqual(JSON.parse((await db`select config_value from config`)[0].config_value).map(r => r.permissions),
        [['Dashboard', 'Reports'], []]);
    const {default: router} = await import('../../dist/routes/reportRouter.js');
    const {errorHandler} = await import('../../dist/middleware/errorHandler.js');
    const url = await listen(express().use('/api/reports', router).use(errorHandler)) + '/api/reports';
    const request = (path, init = {}) => fetch(url + path, {...init, headers: {Authorization: 'Bearer test', ...init.headers}});
    assert.equal((await fetch(url + '/templates')).status, 401);
    assert.equal((await request('/templates')).status, 403);
    assert.equal((await request('/years')).status, 403);
    role = 'admin';
    assert.deepEqual(await (await request('/years')).json(), [2025, 2024, 2023]);
    const list = async () => (await request('/templates')).json();
    const [first] = await list();
    assert.equal(first.originalFilename, 'UM Zero Waste Campaign annual report template - updated placeholders.docx');
    const source = await readFile('../UM Zero Waste Campaign annual report template - updated placeholders.docx');
    const download = async id => Buffer.from(await (await request('/templates/' + id + '/download')).arrayBuffer());
    assert((await download(first.id)).equals(source));
    const upload = async bytes => {
        const body = new FormData();
        body.append('name', 'Annual Report');
        body.append('file', new Blob([bytes]), 'Révision annuelle.docx');
        return request('/templates', {body, method: 'POST'});
    };
    const bad = await upload(Buffer.from('not a Word file'));
    assert.equal(bad.status, 422);
    assert.deepEqual(await list(), [first]);
    const uploaded = await upload(source);
    const next = await uploaded.json();
    assert.equal(uploaded.status, 201, JSON.stringify(next));
    assert.notEqual(next.id, first.id);
    assert.equal(next.storageKey, undefined);
    assert.equal(next.originalFilename, 'Révision annuelle.docx');
    assert.equal((await list())[0].id, next.id);
    assert.equal((await list())[0].originalFilename, next.originalFilename);
    assert((await download(first.id)).equals(source));
    await setup();
    assert.equal((await list())[0].id, next.id);
    assert.equal((await list())[0].originalFilename, next.originalFilename);
    const generate = () => request('/generate', {method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({templateId: next.id, year: 2024})});
    const result = await generate();
    if (!result.ok) throw new Error(await result.text());
    assert.match(result.headers.get('Content-Disposition'), /Annual-Report-2024.docx/);
    assert.equal(result.headers.get('Cache-Control'), 'no-store');
    const zip = await JSZip.loadAsync(await result.arrayBuffer());
    const document = await zip.file('word/document.xml').async('string');
    assert(document.includes('15,030.00'));
    const [job] = await db`select * from report_generations`;
    assert.equal(job.status, 'succeeded');
    assert.equal(job.metadata.count, 1002);
    objects.set(next.id + '.docx', Buffer.from('corrupt'));
    assert.equal((await generate()).status, 409);
    const [failed] = await db`select * from report_generations where status = 'failed'`;
    assert.equal(failed.error_code, 'TEMPLATE_INTEGRITY');
    await db`alter table report_templates add constraint reject_upload check (created_by is null) not valid`;
    assert.equal((await upload(source)).status, 500);
    assert.equal(objects.size, 2);
    assert.equal((await list())[0].id, next.id);
    const {reconcileReportArtifacts} = await import('../../dist/services/reportMaintenanceService.js');
    const staleId = randomUUID();
    objects.set(staleId + '.docx', source);
    await db`insert into report_pending_uploads values (${staleId},now() - interval '2 hours')`;
    await db`insert into report_generations(actor_id,template_id,year,started_at)
        values (${userId},${first.id},2024,now() - interval '1 hour')`;
    await reconcileReportArtifacts();
    assert.equal(objects.size, 2);
    assert.equal((await db`select error_code from report_generations where status='failed' and error_code='INTERRUPTED'`).length, 1);
    console.log('Annual Report integration checks passed.');
}
testReports().then(() => process.exit(0)).catch(error => {
    console.error(error.message, error.stack?.split('\n').at(1));
    process.exit(1);
});
