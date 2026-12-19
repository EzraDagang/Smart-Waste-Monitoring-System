import 'dotenv/config';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {basename} from 'node:path';
import postgres from 'postgres';
import {seedInitialTemplate} from '../../dist/services/reportTemplateService.js';
import {inspectReportJob} from '../../dist/services/reportExecutionService.js';

async function setupReports() {
    if (!process.env.DATABASE_URL || !process.env.SUPABASE_SECRET_KEY || !process.env.SUPABASE_URL)
        throw new Error('Missing database or storage configuration.');
    const sql = postgres(process.env.DATABASE_URL, {max: 1});
    try {
        const [state] = await sql`select to_regclass('public.report_templates') is not null as installed`;
        const source = new URL('../../../UM Zero Waste Campaign annual report template - updated placeholders.docx', import.meta.url);
        const buffer = await readFile(source);
        await inspectReportJob(buffer, new AbortController().signal);
        if (!state.installed) {
            const migration = new URL('../migrations/20261219_report_module.sql', import.meta.url);
            await sql.unsafe(await readFile(migration, 'utf8')).simple();
        }
        const filenameMigration = new URL('../migrations/20261219_report_template_filename.sql', import.meta.url);
        await sql.unsafe(await readFile(filenameMigration, 'utf8')).simple();
        const version = await seedInitialTemplate(buffer, basename(fileURLToPath(source)));
        console.log(version ? 'Initial Annual Report template installed.' : 'Existing Annual Report default preserved.');
    } finally {
        await sql.end();
    }
}

setupReports().then(() => process.exit(0)).catch(error => {
    if (error.code === '28P01' || error.cause?.code === '28P01') {
        console.error('PostgreSQL rejected the login (28P01). Check DATABASE_URL in backend/.env and any shell override.');
        console.error('Copy the connection string from Supabase Connect and insert the database password with reserved characters percent-encoded once.');
    } else {
        console.error('Report setup failed.', error.errorType ?? error.code ?? 'Check database access and template configuration.');
    }
    process.exit(1);
});
