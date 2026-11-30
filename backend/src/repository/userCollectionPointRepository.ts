import { and, eq, inArray } from 'drizzle-orm';
import { db } from '../config/databaseConnection.js';
import { collectionPoint, userCollectionPoint, userRoles } from '../db/schema.js';

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

class UserCollectionPointRepository {
    getAssignedPoints(userId: string) {
        return db.select().from(collectionPoint)
            .innerJoin(userCollectionPoint, eq(collectionPoint.id, userCollectionPoint.collectionPointId))
            .where(eq(userCollectionPoint.userId, userId));
    }

    insertForPoint(transaction: Transaction, pointId: number, userIds: string[]) {
        if (!userIds.length) return;
        return transaction.insert(userCollectionPoint).values(userIds.map(userId => ({ collectionPointId: pointId, userId })));
    }

    removeForPoint(transaction: Transaction, pointId: number) {
        return transaction.delete(userCollectionPoint).where(eq(userCollectionPoint.collectionPointId, pointId));
    }

    async replaceForPoint(transaction: Transaction, pointId: number, userIds: string[]) {
        const existing = await transaction.select({ userId: userCollectionPoint.userId })
            .from(userCollectionPoint).where(eq(userCollectionPoint.collectionPointId, pointId));
        const existingIds = new Set(existing.map(row => row.userId));
        const desiredIds = new Set(userIds);
        const removed = existing.filter(row => !desiredIds.has(row.userId)).map(row => row.userId);
        const added = userIds.filter(userId => !existingIds.has(userId));
        if (removed.length) await transaction.delete(userCollectionPoint).where(and(
            eq(userCollectionPoint.collectionPointId, pointId), inArray(userCollectionPoint.userId, removed),
        ));
        if (added.length) await this.insertForPoint(transaction, pointId, added);
    }

    getAssignments(pointId: number) {
        return db.select({ id: userRoles.id, email: userRoles.email })
            .from(userCollectionPoint).innerJoin(userRoles, eq(userCollectionPoint.userId, userRoles.id))
            .where(eq(userCollectionPoint.collectionPointId, pointId));
    }

    getAllAssignments() {
        return db.select({ collectionPointId: userCollectionPoint.collectionPointId, id: userRoles.id, email: userRoles.email })
            .from(userCollectionPoint).innerJoin(userRoles, eq(userCollectionPoint.userId, userRoles.id));
    }

    findAssignment(pointId: number, userId: string) {
        return db.select({ userId: userCollectionPoint.userId }).from(userCollectionPoint)
            .where(and(eq(userCollectionPoint.collectionPointId, pointId), eq(userCollectionPoint.userId, userId)));
    }

    assign(pointId: number, userId: string) {
        return db.insert(userCollectionPoint).values({ collectionPointId: pointId, userId });
    }

    unassign(pointId: number, userId: string) {
        return db.delete(userCollectionPoint).where(and(
            eq(userCollectionPoint.collectionPointId, pointId), eq(userCollectionPoint.userId, userId),
        )).returning();
    }
}

export default new UserCollectionPointRepository();
