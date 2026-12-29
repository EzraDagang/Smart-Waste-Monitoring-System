# AI Data Analysis Assistant — session handoff

**Resume at Phase 5 — deterministic responses and the authenticated API.** The repository checkpoint for this handoff is `84cbc5e` (Phase 4). The working tree was clean before this document was added.

## Prompt for the next session

> Read `instructions/ai_module_handoff.md` and `instructions/ai_module.md`. Use the nine-phase roadmap in the handoff. Conduct Phase 5 only. Check the current repository against the handoff, then give me a concise implementation plan before editing. Implement deterministic response templates and a typed, authenticated assistant API around the existing `runAssistantQuery` service. Include error handling, rate limits and automated tests with mocked Gemini responses. Run the backend build and tests. Summarise files changed, actual results, assumptions, limitations and what Phase 6 will need. Stop at the Phase 5 checkpoint.

## Roadmap agreed in the conversation

[The module specification](ai_module.md) defines the requirements. Section 23 groups development into six phases. **Use the following nine-phase numbering for session prompts.** The user wanted manageable increments with one main prompt per phase. Start each phase by briefly stating its scope and plan, then implement, test and report that phase. An explicit request for analysis only means stop before editing.

| Phase | Work | Checkpoint |
|---|---|---|
| 0 | Repository analysis, reuse, schema and business rules | Reviewed during planning and Phase 1 |
| 1 | Metric registry, entity and date resolution, approved data retrieval | Implemented in `9ccb23f` |
| 2 | Summaries, comparisons, rankings and shared calculations | Implemented in `20291cb` |
| 3 | Trends, distributions, composition, thresholds and historical KPIs | Implemented in `842ed1f` |
| 4 | Gemini integration, structured function calling, validation and dispatch | Implemented in `84cbc5e`, tested with mocked model responses |
| **5** | **Deterministic templates, typed responses, authenticated HTTP endpoints, error handling** | **Next** |
| 6 | Supabase conversation history, context management, follow-ups and reruns | Pending |
| 7 | React chat page, navigation, charts, tables and analysis transparency | Pending. Can split chat and visualisation into two prompts |
| 8 | Evaluation benchmark, end-to-end verification and documentation | Pending |

## What exists at the checkpoint

The assistant serves UMZWC administrators performing descriptive analytics on approved Universiti Malaya waste submissions. Keep causal explanations, forecasts, recommendations, external searches and data modifications out of scope. The implementation lives in the TypeScript Express backend. The Python `ai-service` and existing `/api/ai-service` router handle anomaly detection separately.

Start with [aiAssistantService.ts](../backend/src/services/aiAssistantService.ts). Both entry points require a trusted staff session with `user.id` and `userRole`.

- `interpretAnalysis(session, question, previous?)` returns the model identifier and validated structured calls. This is useful for evaluating interpretation independently.
- `runAssistantQuery(session, question, previous?)` performs interpretation and dispatches to [wasteAnalyticsService.ts](../backend/src/services/wasteAnalyticsService.ts). Call this once per question. Calling both entry points would repeat the model request.
- The optional `previous` argument accepts one schema-checked analytical call. Phase 6 must source it from the authenticated user's conversation. The current service has no conversation store.

The [Gemini adapter](../backend/src/services/llmService.ts) uses the existing `@google/genai` SDK, backend-only `GEMINI_API_KEY` and `GEMINI_MODEL`. See [backend/.env.example](../backend/.env.example) for configuration names. Phase 4 added Zod 4.4.3. The [tool registry](../backend/src/config/analyticalTools.ts) generates JSON schemas and checks arguments. The [semantic validator](../backend/src/validators/analyticalQueryValidator.ts) checks supported combinations and cross-checks explicit dates and entities where possible.

The model interprets the question. Backend code controls permissions, database queries, calculations and factual output. Keep credentials, submission datasets and analytical results out of model requests. Use a single provider attempt with a 20-second timeout, up to 2,000 question characters and at most three analytical calls. The registry also supports standalone `requestClarification` and `handleUnsupportedRequest` calls.

## Phase 5 implementation notes

Read sections 10–11, 12.3–12.6, 15, 18 and 20 of the specification. The following HTTP design is a proposed starting point. The checkpoint provides internal services only.

1. Add a dedicated Express router and controller. A suggested route is `POST /api/ai-assistant/query` with a strict JSON body containing only `question`. Mount it in [server.ts](../backend/src/server.ts) after JSON parsing and before error handling. Use [isStaff](../backend/src/middleware/authMiddleware.ts) for `admin` and `super_admin`. Derive the session from the authenticated request. Reject client-supplied roles, identities, tool calls and prior context.
2. Add a per-user request guard before the provider call. [The report guard](../backend/src/middleware/reportRequestGuard.ts) illustrates the project's rate and concurrency controls. Use assistant-specific limits and errors. Keep questions out of URLs and avoid logging private data.
3. Build typed response variants from the service outcomes below. Preserve the order and individual status of compound results. Generate neutral text, table and chart data, calculation inputs, warnings and analysis details from the same validated result. Use resolved dates, canonical filters, units, approved status, supporting record counts and retrieval timestamps where available. Keep the original interpreted parameters for inspection and future reruns.
4. Cover all eight tools with templates. Test positive, negative and unchanged differences, zero baselines, missing data, incomplete coverage, ties, empty matches, clarification and unsupported requests. Map errors through the project's `ApplicationError` conventions and return safe messages. Test authentication, invalid bodies, rate limits, provider failures and database failures. Mount the router in an isolated test app to avoid server startup jobs.

| Service outcome | Behaviour to preserve |
|---|---|
| `SUCCESS` | `analyses[]` contains `name`, `args` and tool-specific `result`. A successful batch can include individual `NO_DATA` results. |
| `NO_DATA` | Every analysis lacks usable data. A comparison may still contain one valid side. Preserve available evidence and missing values. |
| `CLARIFICATION_REQUIRED` | Use `call.args.fields` and optional `known`. Ambiguous entities may also supply `pending` and `matches`. |
| `UNSUPPORTED` | Use the structured reason to explain scope and suggest a descriptive alternative where appropriate. |
| Thrown error | Map validation, access, missing entity, timeout, provider, rate-limit and database errors to safe HTTP responses. The specification calls the failure variant `ERROR`. |

## Calculation decisions and limitations

- **Authoritative records.** Drizzle reads approved `waste_submissions` in read-only snapshots. Comparisons share a snapshot. Ordinary waste analytics derive weights from recorded inputs and accumulate hundredths of a kilogram. Round at display time. Submission counts use their own unit.
- **Metrics.** [UMZWC's written answers](response.txt) and the [metric registry](../backend/src/utils/wasteMetricRegistry.ts) define landfill as wet mix plus dry landscape waste. Food waste combines open-air and anaerobic food streams. The dashboard's `wasteComposted` covers those two streams, green waste, textiles and separated recyclables. Cooking oil is tracked separately. Reject overlapping composition categories and clarify generic “total waste” requests.
- **PTj assumption.** PTj and location use `main_collection_area`. Aliases such as FSKTM and FCSIT resolve against approved collection-area names. A formal PTj mapping remains unconfirmed. The dashboard's active PTJ count uses `submitted_by`, which identifies submitters. Label the assistant's dimension as collection area.
- **Periods and coverage.** Use `Asia/Kuala_Lumpur` and inclusive dates. Past six months is rolling through today. Previous twelve months means completed calendar months. Missing submissions differ from recorded zero. Averages use the specified basis and observed groups. Trends retain gaps and exclude partial intervals from comparisons.
- **Comparisons and rankings.** Change is comparison minus baseline. Percentage change is unavailable for a zero baseline. Competition ranks follow 1, 1, 3 and include ties at the cutoff. Requested limits range from 1 to 100.
- **Distributions and thresholds.** Unassigned weight stays in the denominator. A missing denominator and a recorded zero total both yield unavailable percentages. Thresholds distinguish individual submissions, aggregates and signed percentage changes. Individual results return up to 100 records with match count and truncation metadata.
- **KPI history.** The [KPI service](../backend/src/services/kpiService.ts) reconstructs cumulative progress from approved records using the current configured target, metric and filters. Target definitions are editable without version history. Historical target revisions and exact original snapshots cannot be inferred.

## Verification and remaining work

The last Phase 4 backend build passed. **654 tests passed across 27 files**, including 36 new assistant tests. These are recorded results from the prior session. Earlier phases also passed isolated PostgreSQL fixture checks. Phase 4 exercised the real SDK with mocked HTTP responses and database fixtures. Live Gemini compatibility, answer accuracy and latency remain unmeasured.

Run from the repository root in PowerShell.

```powershell
npm.cmd run build --prefix backend
npm.cmd test --prefix backend
```

The [assistant tests](../backend/src/tests/services/aiAssistantService.test.ts) show mocked calls and request boundaries. [PostgreSQL integration checks](../backend/src/tests/wasteAnalyticsIntegration.mjs) run separately after building, using a disposable local cluster owned by `ai_fixture` on a non-default port. Keep live model evaluation explicitly invoked and separate from regular tests. Use isolated fixtures and protect production data.

- **Phase 6** should follow `backend/db/migrations` conventions. Isolate history by authenticated owner and conversation. Preserve original validated results, bound context, support clarification and reset, and provide an explicit rerun against current data.
- **Phase 7** should reuse existing React navigation, permissions and Recharts components. Include editable filters, analysis and calculation details, supporting records where permitted, suggested questions and historical conversations.
- **Phase 8** should use approximately 100 held-out questions, repeatable evaluation and independent expected answers. Section 18 proposes 95% targets for interpretation, clarification, unsupported handling and end-to-end correctness, plus 100% on defined calculation and response-consistency tests. Report actual measurements, including errors, abstention and latency.
