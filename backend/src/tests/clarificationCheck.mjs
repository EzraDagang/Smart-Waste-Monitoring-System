// From the root, run npm run assistant:clarification --prefix backend
// Append -- --live to use Gemini for eight interpretations (at most sixteen attempts).
// Only synthetic inputs are used. No analysis is executed and no history is saved.
const live = process.argv.includes('--live');
process.env.SUPABASE_URL = 'http://127.0.0.1:54321';
process.env.SUPABASE_SECRET_KEY = 'fixture';
process.env.DATABASE_URL = 'postgres://fixture@127.0.0.1:54321/fixture';
process.env.DOTENV_CONFIG_QUIET = 'true';

const fields = ['metric', 'baselinePeriod', 'comparisonPeriod'];
if (!live) {
    process.env.GEMINI_API_KEY = 'fixture';
    process.env.GEMINI_MODEL = 'fixture';
    let index = 0;
    globalThis.fetch = async () => {
        const args = { fields: index++ % 2 ? fields : ['period', 'metric'] };
        const functionCall = { name: 'requestClarification', args };
        return Response.json({ candidates: [{ finishReason: 'STOP', content: { role: 'model', parts: [{ functionCall }] } }] });
    };
}

const { interpretAnalysis } = await import('../../dist/services/aiAssistantService.js');
const session = { user: { id: 'fixture' }, userRole: 'admin' };
const trend = {
    name: 'getWasteTrend',
    args: { scope: { metric: 'foodWaste', period: { kind: 'year', year: 2025 } }, interval: 'month', aggregation: { method: 'sum' } },
};

const results = [];
console.log(live ? 'Live Gemini clarification check' : 'Offline clarification check with mocked Gemini responses');
for (const question of ['compare question', 'compare waste']) {
    for (const previous of [undefined, trend]) {
        for (let round = 1; round <= 2; round++) {
            const start = performance.now();
            let outcome;
            try {
                const { calls } = await interpretAnalysis(session, question, previous);
                const call = calls[0];
                if (call.name !== 'requestClarification') outcome = 'unexpected tool';
                else if (fields.every(field => call.args.fields.includes(field))) outcome = 'clarified';
                else outcome = 'different clarification';
            } catch (error) {
                switch (error.errorType) {
                    case 'LLM_TIMEOUT': outcome = 'timeout'; break;
                    case 'LLM_UNAVAILABLE': outcome = 'provider unavailable'; break;
                    case 'LLM_RATE_LIMIT': outcome = 'rate limit'; break;
                    case 'LLM_NOT_CONFIGURED': outcome = 'missing configuration'; break;
                    case 'INVALID_TOOL_CALL': outcome = 'invalid output'; break;
                    default: outcome = 'other error';
                }
            }
            results.push({ question, context: previous ? 'after trend' : 'fresh', round, outcome,
                elapsedMs: Math.round(performance.now() - start) });
        }
    }
}
console.table(results);
if (results.some(row => row.outcome !== 'clarified')) process.exitCode = 1;
