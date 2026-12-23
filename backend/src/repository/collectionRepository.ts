import {and, asc, eq, gt, inArray} from 'drizzle-orm';
import { db } from '../config/databaseConnection.js';
import { collectionPoint, userRoles } from '../db/schema.js';
import { ApplicationError } from '../utils/applicationError.js';
import userCollectionPointRepository from './userCollectionPointRepository.js';

const numericId = (id: string) => {
    const value = Number(id);
    return /^\d+$/.test(id) && Number.isSafeInteger(value) ? value : -1;
};

class CollectionRepository {
    getAll() {
        return db.select().from(collectionPoint).orderBy(asc(collectionPoint.id));
    }

    async create(input: { name: string; label: string; capacityLitres: number; fillLevel: number; userIds?: string[] }) {
        if (input.userIds === undefined) {
        const [point] = await db.insert(collectionPoint).values({
            name: input.name,
            label: input.label,
            capacityLitres: String(input.capacityLitres),
            fillLevel: String(input.fillLevel),
        }).returning();
        return point!;
        }
        return db.transaction(async transaction => {
            await this.validatePtjUsers(transaction, input.userIds!);
            const [point] = await transaction.insert(collectionPoint).values({
                name: input.name, label: input.label, capacityLitres: String(input.capacityLitres), fillLevel: String(input.fillLevel),
            }).returning();
            await userCollectionPointRepository.insertForPoint(transaction, point!.id, input.userIds!);
            return point!;
        });
    }

    async remove(id: string) {
        return db.transaction(async transaction => {
            await userCollectionPointRepository.removeForPoint(transaction, numericId(id));
            return transaction.delete(collectionPoint).where(eq(collectionPoint.id, numericId(id))).returning();
        });
    }

    async setActive(id: string, isActive: boolean) {
        const [point] = await db.update(collectionPoint).set({ isActive })
            .where(and(eq(collectionPoint.id, numericId(id)), eq(collectionPoint.isActive, !isActive)))
            .returning();
        return point;
    }

    async updateData(id: string, input: { name?: string; label?: string; capacityLitres?: number; userIds?: string[] }) {
        if (input.userIds !== undefined) {
            return db.transaction(async transaction => {
                await this.validatePtjUsers(transaction, input.userIds!);
                const [point] = await transaction.update(collectionPoint).set({
                    ...(input.name !== undefined && { name: input.name }),
                    ...(input.label !== undefined && { label: input.label }),
                    ...(input.capacityLitres !== undefined && { capacityLitres: String(input.capacityLitres) }),
                }).where(eq(collectionPoint.id, numericId(id))).returning();
                if (!point) return undefined;
                await userCollectionPointRepository.replaceForPoint(transaction, point.id, input.userIds!);
                return point;
            });
        }
        const [point] = await db.update(collectionPoint).set({
            ...(input.name !== undefined && { name: input.name }),
            ...(input.label !== undefined && { label: input.label }),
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

    async assignUser(pointId: string, userId: string) {
        const [user] = await db.select({ id: userRoles.id, email: userRoles.email })
            .from(userRoles).where(and(eq(userRoles.id, userId), eq(userRoles.role, 'ptj')));
        if (!user) return null;
        const [existing] = await userCollectionPointRepository.findAssignment(numericId(pointId), userId);
        if (existing) return { user, duplicate: true };
        await userCollectionPointRepository.assign(numericId(pointId), userId);
        return { user, duplicate: false };
    }

    async unassignUser(pointId: string, userId: string) {
        return userCollectionPointRepository.unassign(numericId(pointId), userId);
    }
}

export default new CollectionRepository();
