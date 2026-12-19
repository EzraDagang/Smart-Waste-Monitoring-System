import {eq, lt, sql} from 'drizzle-orm';
import {db} from '../config/databaseConnection.js';
import {reportDefault, reportPendingUploads as pending, reportTemplates as templates} from '../db/schema.js';
import type {TemplateMetadata} from '../types/report.js';
import {ApplicationError} from '../utils/applicationError.js';

export function listTemplates() {
    return db.select({id: templates.id, name: templates.name, originalFilename: templates.originalFilename}).from(templates)
        .innerJoin(reportDefault, eq(templates.id, reportDefault.templateId));
}

export async function getTemplate(id: string) {
    const [template] = await db.select().from(templates).where(eq(templates.id, id));
    if (!template) throw new ApplicationError('TEMPLATE_NOT_FOUND', 'Annual Report template not found.', 404);
    return template;
}

export async function reserveUpload(id: string) {
    await db.insert(pending).values({id});
}

export async function insertTemplate(metadata: TemplateMetadata, initial: boolean) {
    await db.transaction(async tx => {
        const [reservation] = await tx.delete(pending).where(eq(pending.id, metadata.id)).returning();
        if (!reservation) throw new ApplicationError('UPLOAD_EXPIRED', 'Template upload expired.', 409);
        await tx.insert(templates).values(metadata);
        const promote = tx.insert(reportDefault).values({templateId: metadata.id});
        // An initial import must never replace an existing staff upload.
        if (initial) await promote;
        else await promote.onConflictDoUpdate({target: reportDefault.singleton, set: {templateId: metadata.id}});
    });
}

export function staleUploads() {
    return db.select({id: pending.id}).from(pending)
        .where(lt(pending.createdAt, sql`now() - interval '1 hour'`)).orderBy(pending.createdAt).limit(100);
}

// Deleting the reservation inside this transaction serializes cleanup with promotion.
// If removal fails, rollback leaves the reservation available to the next cleanup.
export async function cleanupUpload(id: string, remove: (id: string) => Promise<void>) {
    await db.transaction(async tx => {
        const [uncommitted] = await tx.delete(pending).where(eq(pending.id, id)).returning();
        if (uncommitted) await remove(id);
    });
}
