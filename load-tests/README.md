# NFR002 submission performance test

Measures `POST /api/submissions/` with single submissions and 100-row bulk
requests running at the same time. It passes if the 95th percentile response
time is under 2 seconds for each type and fewer than 1% of requests fail.

**The default run inserts 5,201 rows. Point the backend at a test Supabase project.**

## Before running

1. Install k6: `winget install k6 --source winget`
2. Start the backend and AI service, with the anomaly model trained
   (at least 100 approved records).
3. Create a dedicated test account with the `admin` role.

## Run (PowerShell)

```powershell
$env:SUPABASE_URL = "https://gyftprmrawljvdlfezvp.supabase.co"
$env:SUPABASE_KEY = "sb_publishable_P2xY3r9Z0JcaG75JRxJD5Q_cD-BXE3x"
$env:TEST_EMAIL = "your-test-admin@gmail.com"
$env:TEST_PASSWORD = "your-test-password"
$env:CONFIRM_TEST_DB = "yes"
k6 run load-tests/nfr002-submission.js
```

Optional variables:

| Variable | Default | Meaning |
|---|---|---|
| `API_URL` | `http://localhost:5000/api` | Backend URL |
| `SINGLE_USERS` / `SINGLE_REQUESTS` | 10 / 200 | Concurrent users / total requests |
| `BULK_USERS` / `BULK_REQUESTS` | 3 / 50 | Concurrent users / total requests |
| `BULK_ROWS` | 100 | Rows per bulk request |
| `COLLECTION_POINT_ID` | not sent | Existing collection point ID |
| `COLLECTION_AREA` | not sent | Value for `main_collection_area` |

A CSV with more than 100 rows is sent as several requests, so the bulk result
applies to each 100-row request, not to the whole file.

## Evidence

Keep a screenshot of the terminal summary and `nfr002-results.json`. Record the
hardware, network, and number of existing rows alongside them.

## Clean up (test database only)

```sql
begin;
delete from submission_anomalies where submission_id in
    (select id from waste_submissions where batch_id like 'NFR002-%');
delete from waste_submissions where batch_id like 'NFR002-%';
commit;
```

Audit log entries remain under the test account's email.
