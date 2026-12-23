import { and, asc, eq, sql } from 'drizzle-orm';
import { db } from '../config/databaseConnection.js';
import { kpiTarget } from '../db/schema.js';

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type KpiTargetRow = typeof kpiTarget.$inferSelect;
export type KpiTargetValues = typeof kpiTarget.$inferInsert;

const isUnarchived = sql`${kpiTarget.archived} is not true`;

const unarchivedKpiTargetsForPoint = (pointId: number) =>
    and(eq(kpiTarget.collectionPointId, pointId), isUnarchived);

class KpiTargetsRepository {
    getAll() {
        return db.select().from(kpiTarget).orderBy(kpiTarget.id);
    }

    async findById(id: number) {
        const [target] = await db.select().from(kpiTarget).where(eq(kpiTarget.id, id));
        return target;
    }

    async create(values: KpiTargetValues) {
        const [target] = await db.insert(kpiTarget).values(values).returning();
        return target;
    }

    async updateUnarchived(id: number, values: KpiTargetValues) {
        const [target] = await db.update(kpiTarget).set(values)
            .where(and(eq(kpiTarget.id, id), isUnarchived)).returning();
        return target;
    }

    async setArchived(id: number, archived: boolean) {
        const [target] = await db.update(kpiTarget).set({ archived })
            .where(eq(kpiTarget.id, id)).returning({ id: kpiTarget.id });
        return target;
    }

    async remove(id: number) {
        const [target] = await db.delete(kpiTarget).where(eq(kpiTarget.id, id)).returning({ id: kpiTarget.id });
        return target;
    }

    getUnarchivedKpiTargets(pointId: number) {
        return db.select({ id: kpiTarget.id, title: kpiTarget.title })
            .from(kpiTarget)
            .where(unarchivedKpiTargetsForPoint(pointId))
            .orderBy(asc(kpiTarget.id));
    }

    setArchivedForPoint(transaction: Transaction, pointId: number) {
        return transaction.update(kpiTarget).set({ archived: true })
            .where(unarchivedKpiTargetsForPoint(pointId));
    }
}

export default new KpiTargetsRepository();
