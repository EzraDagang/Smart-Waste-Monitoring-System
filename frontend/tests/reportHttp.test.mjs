import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';

// Exercise the installed TypeScript sources without introducing a test dependency.
function load(path, dependencies = {}, globals = {}) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8')
        .replace('import.meta.env.BASE_URL', JSON.stringify('/'));
    const {outputText} = ts.transpileModule(source, {
        compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2023},
    });
    const exports = {};
    runInNewContext(outputText, {
        exports, require: id => {
            if (!(id in dependencies)) throw new Error(`Unexpected dependency: ${id}`);
            return dependencies[id];
        }, Headers, FormData, Blob, ...globals,
    });
    return exports;
}

function apiHarness(response, token = 'session-token') {
    const requests = [];
    const api = load('../src/services/apiFetch.ts', {
        '../config/supabaseClient': {supabase: {auth: {getSession: async () => ({data: {session: token ? {access_token: token} : null}})}}},
    }, {fetch: async (...args) => {requests.push(args); return response;}});
    return {api, requests};
}

test('multipart sends bearer token, FormData and no Content-Type', async () => {
    const {api, requests} = apiHarness(Response.json({id: 'version-1'}));
    const body = new FormData();
    body.append('name', 'Annual report');
    assert.equal((await api.apiFetchMultipart('/reports/templates', body)).id, 'version-1');
    const [url, options] = requests[0];
    assert.equal(url, 'http://localhost:5000/api/reports/templates');
    assert.equal(options.method, 'POST');
    assert.equal(options.body, body);
    assert.equal(options.headers.get('Authorization'), 'Bearer session-token');
    assert.equal(options.headers.has('Content-Type'), false);
});

test('blob sends JSON, preserves options and prefers UTF-8 filename', async () => {
    const {api, requests} = apiHarness(new Response('docx-bytes', {headers: {
        'Content-Disposition': `attachment; filename="fallback.docx"; filename*=UTF-8''Waste%20r%C3%A9sum%C3%A9.docx`,
    }}));
    const controller = new AbortController();
    const result = await api.apiFetchBlob('/reports/generate', {
        method: 'POST', body: '{"year":2026}', signal: controller.signal,
        headers: new Headers({'X-Request': 'test'}),
    });
    assert.equal(result.filename, 'Waste résumé.docx');
    assert.equal(await result.blob.text(), 'docx-bytes');
    const options = requests[0][1];
    assert.equal(options.headers.get('Authorization'), 'Bearer session-token');
    assert.equal(options.headers.get('Content-Type'), 'application/json');
    assert.equal(options.headers.get('X-Request'), 'test');
    assert.equal(options.body, '{"year":2026}');
    assert.equal(options.signal, controller.signal);
});

test('missing or malformed filenames fall back without breaking download', async () => {
    for (const [header, expected] of [
        ['', 'report.docx'],
        ['attachment; filename="annual; summary.docx"', 'annual; summary.docx'],
        ["attachment; filename=ordinary.docx; filename*=UTF-8''%ZZ", 'ordinary.docx'],
    ]) {
        const {api, requests} = apiHarness(new Response('bytes', {headers: {'Content-Disposition': header}}), null);
        assert.equal((await api.apiFetchBlob('/reports/generate')).filename, expected);
        assert.equal(requests[0][1].headers.has('Authorization'), false);
    }
});

test('both helpers reuse structured API errors and never read error bodies as blobs', async () => {
    for (const helper of ['apiFetchBlob', 'apiFetchMultipart']) {
        let blobRead = false;
        const response = Response.json({message: 'Not permitted', errorType: 'FORBIDDEN'}, {status: 403});
        response.blob = async () => {blobRead = true; throw new Error('Must not read blob');};
        const {api} = apiHarness(response);
        await assert.rejects(api[helper]('/reports/templates', helper === 'apiFetchMultipart' ? new FormData() : {}), error => {
            assert.equal(error.name, 'ApiError');
            assert.equal(error.statusCode, 403);
            assert.equal(error.errorType, 'FORBIDDEN');
            assert.equal(error.message, 'Not permitted');
            return true;
        });
        assert.equal(blobRead, false);
    }
    const {api} = apiHarness(new Response('Bad gateway', {status: 502}));
    await assert.rejects(api.apiFetchBlob('/reports/generate'), error => error.statusCode === 502 && error.message.includes('502'));
});

test('report services use the specified routes, multipart fields and generation payload', async () => {
    const calls = [];
    const payload = {blob: new Blob(['docx']), filename: 'report.docx'};
    const service = load('../src/services/reportService.ts', {'./apiFetch': {
        apiFetch: async (...args) => {calls.push(args); return [];},
        apiFetchMultipart: async (...args) => {calls.push(args); return {id: 'uploaded'};},
        apiFetchBlob: async (...args) => {calls.push(args); return payload;},
    }});
    await service.listReportTemplates();
    await service.getReportTemplate('id/with spaces');
    const file = new File(['template'], 'sample.docx');
    await service.uploadReportTemplate(file, 'Annual');
    const input = {templateId: 'version', year: 2026, captions: {monthly: 'Caption'}};
    assert.equal(await service.generateReportDocument(input), payload);
    assert.equal(calls[0][0], '/reports/templates');
    assert.equal(calls[1][0], '/reports/templates/id%2Fwith%20spaces');
    assert.equal(calls[2][0], '/reports/templates');
    assert.deepEqual([...calls[2][1].keys()], ['file', 'name']);
    assert.equal(calls[2][1].get('file').name, 'sample.docx');
    assert.equal(calls[2][1].get('name'), 'Annual');
    assert.equal(calls[3][0], '/reports/generate');
    assert.equal(calls[3][1].method, 'POST');
    assert.deepEqual(JSON.parse(calls[3][1].body), input);
    await service.listReportYears();
    assert.equal(calls[4][0], '/reports/years');
});

test('download uses file-saver with safe bounded DOCX filenames', () => {
    const calls = [];
    const {saveReportDownload} = load('../src/utils/reportDownload.ts', {'file-saver': {saveAs: (...args) => calls.push(args)}});
    const blob = new Blob(['docx']);
    for (const name of ['../../bad\\name\r\n.docx', 'CON.docx', '', 'normal.docx', 'x'.repeat(400)]) {
        saveReportDownload(blob, name);
    }
    for (const [actualBlob, name] of calls) {
        assert.equal(actualBlob, blob);
        assert.match(name, /\.docx$/);
        assert.doesNotMatch(name, /[<>:"/\\|?*\u0000-\u001f]/);
        assert.ok(name.length <= 180);
        assert.ok(!name.startsWith('.'));
    }
    assert.equal(calls[1][1], '_CON.docx');
    assert.equal(calls[2][1], 'report.docx');
    assert.equal(calls[3][1], 'normal.docx');
});

test('template download uses an authenticated blob GET route with an encoded version ID', async () => {
    const calls = [];
    const payload = {blob: new Blob(['original']), filename: 'annual-report.docx'};
    const service = load('../src/services/reportService.ts', {'./apiFetch': {
        apiFetch: () => {throw new Error('Not a JSON request');},
        apiFetchMultipart: () => {throw new Error('Not an upload');},
        apiFetchBlob: async (...args) => {calls.push(args); return payload;},
    }});
    assert.equal(await service.downloadReportTemplate('version/1'), payload);
    assert.equal(calls[0][0], '/reports/templates/version%2F1/download');
    assert.equal(calls[0][1].method, 'GET');
    assert.equal(calls[0][1].body, undefined);
});

test('mock keeps one Annual Report and promotes each uploaded original to the default', async () => {
    let revision = 0;
    const requests = [];
    const {default: createServices} = load('../src/services/mockReportService.ts', {}, {
        crypto: {randomUUID: () => `revision-${++revision}`},
        fetch: async url => {requests.push(url); return new Response('sample-docx');},
    });
    const service = createServices();
    const [initial] = await service.listReportTemplates();
    assert.equal(initial.name, 'Annual Report');
    assert.equal(initial.originalFilename, 'annual-report.docx');
    assert.equal((await service.listReportTemplates()).length, 1);
    assert.equal(await (await service.downloadReportTemplate(initial.id)).blob.text(), 'sample-docx');
    assert.equal(requests[0], '/report-templates/annual-report.docx');
    const file = new File(['original bytes'], 'staff-revision.docx');
    const uploaded = await service.uploadReportTemplate(file, 'Annual Report');
    assert.notEqual(uploaded.id, initial.id);
    assert.equal(uploaded.name, 'Annual Report');
    assert.equal(uploaded.originalFilename, file.name);
    assert.equal((await service.listReportTemplates())[0].originalFilename, file.name);
    assert.equal((await service.listReportTemplates()).length, 1);
    assert.equal((await service.listReportTemplates())[0].id, uploaded.id);
    assert.equal((await service.getReportTemplate(uploaded.id)).id, uploaded.id);
    const download = await service.downloadReportTemplate(uploaded.id);
    assert.equal(download.blob, file);
    assert.equal(download.filename, file.name);
    assert.equal(await download.blob.text(), 'original bytes');
    assert.equal(requests.length, 1, 'uploaded originals do not make a network request');
    const second = await service.uploadReportTemplate(new File(['second'], 'second.docx'), 'Annual Report');
    assert.equal((await service.listReportTemplates())[0].id, second.id);
    assert.equal((await service.listReportTemplates()).length, 1);
    assert.equal((await service.downloadReportTemplate(uploaded.id)).blob, file, 'old revisions remain immutable');
    assert.equal((await createServices().listReportTemplates())[0].id, initial.id, 'a fresh session resets to the sample');
    await assert.rejects(service.downloadReportTemplate('missing'), /not found/);
    await assert.rejects(service.generateReportDocument({}), /not connected/);
});

test('sample template download surfaces HTTP failures', async () => {
    const {default: createServices} = load('../src/services/mockReportService.ts', {}, {
        fetch: async () => new Response('Missing', {status: 404}),
    });
    await assert.rejects(createServices().downloadReportTemplate('sample-annual'), /Unable to download/);
});
