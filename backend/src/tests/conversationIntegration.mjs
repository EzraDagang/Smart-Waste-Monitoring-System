// After building, run only on a disposable local PostgreSQL cluster owned by ai_fixture.
// node src/tests/conversationIntegration.mjs <non-default-port>
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';

const port = Number(process.argv[2]);
assert(Number.isInteger(port) && port > 1024 && port < 65536 && port !== 5432);
const base = 'postgres://ai_fixture@127.0.0.1:' + port + '/';
const fixture = postgres(base + 'postgres', { max: 1 });
const database = 'history_fixture_' + randomUUID().replaceAll('-', '');
try {
    const [account] = await fixture`select current_user as name, current_database() as db`;
    assert.deepEqual({ ...account }, { name: 'ai_fixture', db: 'postgres' });
    for (const role of ['anon', 'authenticated']) {
        if (!(await fixture`select 1 from pg_roles where rolname = ${role}`).length) await fixture`create role ${fixture(role)}`;
    }
    await fixture`create database ${fixture(database)}`;
} finally {
    await fixture.end();
}
process.env.DATABASE_URL = base + database;
process.env.SUPABASE_URL = 'http://127.0.0.1:54321';
process.env.SUPABASE_SECRET_KEY = 'local-test-only';
process.env.GEMINI_API_KEY = 'fixture-key';
process.env.GEMINI_MODEL = 'fixture-model';

const { db } = await import('../../dist/config/databaseConnection.js');
const { askInConversation, rerunInConversation } = await import('../../dist/services/conversationService.js');
const { conversationHistory, listConversations, loadContext, appendTurn, loadRerun } =
    await import('../../dist/services/conversationStore.js');
const sql = db.$client;
const alice = { user: { id: randomUUID() }, userRole: 'admin' };
const bob = { user: { id: randomUUID() }, userRole: 'super_admin' };
const denied = { errorType: 'HISTORY_NOT_FOUND', statusCode: 404 };
const period = { kind: 'year', year: 2025 };
const summary = { name: 'getWasteSummary', args: { scope: { metric: 'foodWaste', period }, aggregation: { method: 'sum' } } };
const inputs = [];
let call = summary;
globalThis.fetch = async (_url, request) => {
    inputs.push(JSON.parse(JSON.parse(request.body).contents[0].parts[0].text));
    return Response.json({ candidates: [{ finishReason: 'STOP', content: { role: 'model', parts: [{ functionCall: call }] } }] });
};
try {
    await sql`create table public.user_roles (id uuid primary key)`;
    await sql`insert into public.user_roles values (${alice.user.id}), (${bob.user.id})`;
    const migration = postgres(process.env.DATABASE_URL, { max: 1 });
    try {
        await migration.file(fileURLToPath(new URL('../../db/migrations/20261222_ai_conversations.sql', import.meta.url)));
    } finally {
        await migration.end();
    }
    const policies = await sql`select relrowsecurity as rls, has_table_privilege('anon',oid,'select') as readable,
        has_table_privilege('authenticated',oid,'insert,update,delete,select') as writable
        from pg_class where relname in ('ai_conversations','ai_messages')`;
    assert.equal(policies.length, 2);
    assert(policies.every(row => row.rls && !row.readable && !row.writable));

    await sql`create table waste_submissions (date date, status text, main_collection_area text,
        food_waste_compost_open_air numeric, food_waste_anaerobic_digestion numeric)`;
    await sql`insert into waste_submissions values ('2025-05-01','Approved','Main (FSKTM)',10,5),
        ('2025-05-01','Pending','Main (FSKTM)',100,100), ('2024-01-01','Approved','Other',20,0)`;
    const first = await askInConversation(alice, 'Food waste in 2025?');
    const { conversationId: id, messageId } = first;
    assert.equal(first.analyses[0].result.result.value, 15);
    assert.equal(first.turn, 1);
    assert.equal(inputs[0].previous, undefined);
    assert.equal((await listConversations(bob, 0, 10)).conversations.length, 0);
    await assert.rejects(conversationHistory(bob, id, undefined, 10), denied);
    await assert.rejects(askInConversation(bob, 'What about 2024?', id), denied);
    await assert.rejects(rerunInConversation(bob, id, messageId), denied);
    await assert.rejects(loadRerun(bob, id, messageId), denied);
    await assert.rejects(listConversations({ ...bob, userRole: 'ptj' }, 0, 1), { statusCode: 403 });
    assert.equal(inputs.length, 1);
    const stale = await loadContext(alice, id);
    const next = await askInConversation(alice, 'What about 2024?', id);
    assert.equal(next.analyses[0].result.result.value, 20);
    assert.deepEqual(inputs[1].previous, summary);
    const old = await loadRerun(alice, id, messageId);
    await assert.rejects(appendTurn(alice, stale, old.question, old.reply, null), { statusCode: 409 });

    call = { name: 'requestClarification', args: { fields: ['period'], known: { metric: 'foodWaste', collectionArea: 'FSKTM' } } };
    const fresh = await askInConversation(alice, 'How much food waste at FSKTM?');
    assert.equal(fresh.status, 'CLARIFICATION_REQUIRED');
    assert.equal(inputs[2].previous, undefined);
    assert.notEqual(fresh.conversationId, id);
    await assert.rejects(rerunInConversation(alice, fresh.conversationId, messageId), denied);
    await assert.rejects(rerunInConversation(alice, fresh.conversationId, fresh.messageId), { statusCode: 422 });
    const clarification = call;
    call = summary;
    const clarified = await askInConversation(alice, '2025', fresh.conversationId);
    assert.deepEqual(inputs[3].previous, clarification);
    assert.equal(clarified.analyses[0].result.filters.collectionArea, 'Main (FSKTM)');
    assert.equal((await listConversations(alice, 0, 1)).nextOffset, 1);
    assert.equal((await listConversations(alice, 1, 1)).conversations.length, 1);

    await sql`insert into waste_submissions values ('2025-10-01','Approved','Other',1,1)`;
    const rerun = await rerunInConversation(alice, id, messageId);
    assert.equal(inputs.length, 4);
    assert.equal(rerun.turn, 3);
    assert.equal(rerun.rerunOf, messageId);
    assert.equal(rerun.analyses[0].result.result.value, 17);
    const recent = await conversationHistory(alice, id, undefined, 2);
    assert.deepEqual(recent.messages.map(m => [m.turn, m.role]), [[2,'user'], [2,'assistant'], [3,'user'], [3,'assistant']]);
    assert.equal(recent.messages[3].rerunOf, messageId);
    assert.equal(recent.nextBeforeTurn, 2);
    const original = await conversationHistory(alice, id, recent.nextBeforeTurn, 2);
    assert.equal(original.nextBeforeTurn, null);
    assert.equal(original.messages[0].question, old.question);
    assert.deepEqual(original.messages[1].reply, old.reply);
    assert.equal(original.messages[1].reply.analyses[0].result.result.value, 15);
    await assert.rejects(loadRerun(alice, id, original.messages[0].id), denied);

    // A rejected insert must roll back the turn counter and context as well.
    const state = await loadContext(alice, id);
    await assert.rejects(appendTurn(alice, state, '', old.reply, null));
    assert.deepEqual(await loadContext(alice, id), state);
    assert.equal((await conversationHistory(alice, id, undefined, 10)).messages.length, 6);
    console.log('Conversation migration, private history, context, reruns, snapshots and transaction checks passed.');
} finally {
    await sql.end();
}
