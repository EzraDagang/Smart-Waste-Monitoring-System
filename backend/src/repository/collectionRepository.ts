import { and, eq, gt } from 'drizzle-orm';
import { db } from '../config/databaseConnection.js';
import { collectionPoint } from '../db/schema.js';

const numericId = (id: string) => {
    const value = Number(id);
    return /^\d+$/.test(id) && Number.isSafeInteger(value) ? value : -1;
};

class CollectionRepository {
    getAll() {
        return db.select().from(collectionPoint);
    }

    async create(input: { name: string; capacityLitres: number; fillLevel: number }) {
        const [point] = await db.insert(collectionPoint).values({
            name: input.name,
            capacityLitres: String(input.capacityLitres),
            fillLevel: String(input.fillLevel),
        }).returning();
        return point!;
    }

    async remove(id: string) {
        return db.delete(collectionPoint).where(eq(collectionPoint.id, numericId(id))).returning();
    }

    async updateData(id: string, input: { name?: string; capacityLitres?: number }) {
        const [point] = await db.update(collectionPoint).set({
            ...(input.name !== undefined && { name: input.name }),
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
}

export default new CollectionRepository();
