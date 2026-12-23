import {and, asc, eq, gt, inArray} from 'drizzle-orm';
import { db } from '../config/databaseConnection.js';
import { collectionPoint } from '../db/schema.js';

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

const numericId = (id: string) => {
    const value = Number(id);
    return /^\d+$/.test(id) && Number.isSafeInteger(value) ? value : -1;
};

class CollectionRepository {
    getAll() {
        return db.select().from(collectionPoint).orderBy(asc(collectionPoint.id));
    }

    async getByIds(ids: number[], executor: typeof db | Transaction = db) {
        if (!ids.length) return [];
        return executor.select().from(collectionPoint).where(inArray(collectionPoint.id, ids));
    }

    async create(input: { name: string; label: string; capacityLitres: number; fillLevel: number }, executor: typeof db | Transaction = db) {
        const [point] = await executor.insert(collectionPoint).values({
            name: input.name,
            label: input.label,
            capacityLitres: String(input.capacityLitres),
            fillLevel: String(input.fillLevel),
        }).returning();
        return point!;
    }

    remove(id: string, transaction: Transaction) {
        return transaction.delete(collectionPoint).where(eq(collectionPoint.id, numericId(id))).returning();
    }

    async setActive(id: string, isActive: boolean, executor: typeof db | Transaction = db) {
        const [point] = await executor.update(collectionPoint).set({ isActive })
            .where(and(eq(collectionPoint.id, numericId(id)), eq(collectionPoint.isActive, !isActive)))
            .returning();
        return point;
    }

    async updateData(id: string, input: { name?: string; label?: string; capacityLitres?: number }, executor: typeof db | Transaction = db) {
        const [point] = await executor.update(collectionPoint).set({
            ...(input.name !== undefined && { name: input.name }),
            ...(input.label !== undefined && { label: input.label }),
            ...(input.capacityLitres !== undefined && { capacityLitres: String(input.capacityLitres) }),
        }).where(eq(collectionPoint.id, numericId(id))).returning();
        return point;
    }

    async updateLevel(id: string, input: { fillLevel: number; readyForCollection: boolean; notReadyReason: string | null }) {
        const [point] = await db.update(collectionPoint).set({
            fillLevel: String(input.fillLevel),
            readyForCollection: input.readyForCollection,
            notReadyReason: input.notReadyReason,
        }).where(eq(collectionPoint.id, numericId(id))).returning();
        return point;
    }

    async markCollected(id: string) {
        const [point] = await db.update(collectionPoint).set({
            fillLevel: '0',
            readyForCollection: true,
            notReadyReason: null,
        }).where(and(
            eq(collectionPoint.id, numericId(id)),
            eq(collectionPoint.readyForCollection, true),
            gt(collectionPoint.fillLevel, '0'),
        )).returning();
        return point;
    }

    async findById(id: string) {
        const [point] = await db.select().from(collectionPoint).where(eq(collectionPoint.id, numericId(id)));
        return point;
    }

    async lockById(id: string, transaction: Transaction) {
        const [point] = await transaction.select().from(collectionPoint)
            .where(eq(collectionPoint.id, numericId(id))).for('update');
        return point;
    }
}

export default new CollectionRepository();
