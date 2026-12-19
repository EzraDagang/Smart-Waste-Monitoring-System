import {and, eq, lt, sql} from 'drizzle-orm';
import {db} from '../config/databaseConnection.js';
import {reportGenerations as jobs} from '../db/schema.js';
import type {ReportActor, ReportGenerateInput, GenerationMetadata} from '../types/report.js';

export async function startGeneration(actor: ReportActor, input: ReportGenerateInput) {
    const [job] = await db.insert(jobs).values({actorId: actor.id, ...input}).returning({id: jobs.id});
    return job!.id;
}

const running = (id: string) => and(eq(jobs.id, id), eq(jobs.status, 'running'));
export async function completeGeneration(id: string, metadata: GenerationMetadata) {
    await db.update(jobs).set({status: 'succeeded', finishedAt: new Date(), metadata}).where(running(id));
}
export async function failGeneration(id: string, errorCode: string) {
    await db.update(jobs).set({status: 'failed', finishedAt: new Date(), errorCode}).where(running(id));
}
export async function interruptStaleJobs() {
    await db.update(jobs).set({status: 'failed', finishedAt: new Date(), errorCode: 'INTERRUPTED'})
        .where(and(eq(jobs.status, 'running'), lt(jobs.startedAt, sql`now() - interval '10 minutes'`)));
}
