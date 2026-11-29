import { and, eq, gt, ilike, inArray, or, sql } from 'drizzle-orm';
import { db } from '../config/databaseConnection.js';
import { collectionPoint, collectionPointUsers, userRoles } from '../db/schema.js';
import { ApplicationError } from '../utils/applicationError.js';

const numericId = (id: string) => {
    const value = Number(id);
    return /^\d+$/.test(id) && Number.isSafeInteger(value) ? value : -1;
};

class CollectionRepository {
    getAll() {
        return db.select().from(collectionPoint);
    }

    async create(input: { name: string; capacityLitres: number; fillLevel: number; userIds?: string[] }) {
        if (input.userIds === undefined) {
        const [point] = await db.insert(collectionPoint).values({
            name: input.name,
            capacityLitres: String(input.capacityLitres),
            fillLevel: String(input.fillLevel),
        }).returning();
        return point!;
        }
        return db.transaction(async transaction => {
            await this.validatePtjUsers(transaction, input.userIds!);
            const [point] = await transaction.insert(collectionPoint).values({
                name: input.name, capacityLitres: String(input.capacityLitres), fillLevel: String(input.fillLevel),
            }).returning();
            if (input.userIds!.length) await transaction.insert(collectionPointUsers).values(
                input.userIds!.map(userId => ({ collectionPointId: point!.id, userId })),
            );
            return point!;
        });
    }

    async remove(id: string) {
        return db.transaction(async transaction => {
            await transaction.delete(collectionPointUsers).where(eq(collectionPointUsers.collectionPointId, numericId(id)));
            return transaction.delete(collectionPoint).where(eq(collectionPoint.id, numericId(id))).returning();
        });
    }

    async updateData(id: string, input: { name?: string; capacityLitres?: number; userIds?: string[] }) {
        if (input.userIds !== undefined) {
            return db.transaction(async transaction => {
                await this.validatePtjUsers(transaction, input.userIds!);
                const [point] = await transaction.update(collectionPoint).set({
                    ...(input.name !== undefined && { name: input.name }),
                    ...(input.capacityLitres !== undefined && { capacityLitres: String(input.capacityLitres) }),
                }).where(eq(collectionPoint.id, numericId(id))).returning();
                if (!point) return undefined;
                const existing = await transaction.select({ userId: collectionPointUsers.userId })
                    .from(collectionPointUsers).where(eq(collectionPointUsers.collectionPointId, point.id));
                const existingIds = new Set(existing.map(row => row.userId));
                const desiredIds = new Set(input.userIds!);
                const removed = existing.filter(row => !desiredIds.has(row.userId)).map(row => row.userId);
                const added = input.userIds!.filter(userId => !existingIds.has(userId));
                if (removed.length) await transaction.delete(collectionPointUsers).where(and(
                    eq(collectionPointUsers.collectionPointId, point.id),
                    inArray(collectionPointUsers.userId, removed),
                ));
                if (added.length) await transaction.insert(collectionPointUsers).values(
                    added.map(userId => ({ collectionPointId: point.id, userId })),
                );
                return point;
            });
        }
        const [point] = await db.update(collectionPoint).set({
            ...(input.name !== undefined && { name: input.name }),
            ...(input.capacityLitres !== undefined && { capacityLitres: String(input.capacityLitres) }),
        }).where(eq(collectionPoint.id, numericId(id))).returning();
        return point;
    }

    private async validatePtjUsers(transaction: Parameters<Parameters<typeof db.transaction>[0]>[0], userIds: string[]) {
        if (!userIds.length) return;
        const users = await transaction.select({ id: userRoles.id }).from(userRoles)
            .where(and(eq(userRoles.role, 'ptj'), inArray(userRoles.id, userIds)));
        if (users.length !== userIds.length) {
            throw new ApplicationError('VALIDATION_ERROR', 'Only existing PTJ users can be assigned.', 400);
        }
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

    searchPtjUsers(query: string) {
        const users = db.select({ id: userRoles.id, email: userRoles.email })
            .from(userRoles)
            .where(and(eq(userRoles.role, 'ptj'), query ? or(
                ilike(userRoles.email, `%${query}%`),
                sql`${userRoles.id}::text ILIKE ${`%${query}%`}`,
            ) : undefined))
            .orderBy(userRoles.email);
        return query ? users.limit(20) : users;
    }

    getAssignments(pointId: string) {
        return db.select({ id: userRoles.id, email: userRoles.email })
            .from(collectionPointUsers)
            .innerJoin(userRoles, eq(collectionPointUsers.userId, userRoles.id))
            .where(eq(collectionPointUsers.collectionPointId, numericId(pointId)));
    }

    getAllAssignments() {
        return db.select({
            collectionPointId: collectionPointUsers.collectionPointId,
            id: userRoles.id,
            email: userRoles.email,
        }).from(collectionPointUsers)
            .innerJoin(userRoles, eq(collectionPointUsers.userId, userRoles.id));
    }

    async assignUser(pointId: string, userId: string) {
        const [user] = await db.select({ id: userRoles.id, email: userRoles.email })
            .from(userRoles).where(and(eq(userRoles.id, userId), eq(userRoles.role, 'ptj')));
        if (!user) return null;
        const [existing] = await db.select({ userId: collectionPointUsers.userId })
            .from(collectionPointUsers).where(and(
                eq(collectionPointUsers.collectionPointId, numericId(pointId)),
                eq(collectionPointUsers.userId, userId),
            ));
        if (existing) return { user, duplicate: true };
        await db.insert(collectionPointUsers).values({ collectionPointId: numericId(pointId), userId });
        return { user, duplicate: false };
    }

    async unassignUser(pointId: string, userId: string) {
        return db.delete(collectionPointUsers).where(and(
            eq(collectionPointUsers.collectionPointId, numericId(pointId)),
            eq(collectionPointUsers.userId, userId),
        )).returning();
    }
}

export default new CollectionRepository();
