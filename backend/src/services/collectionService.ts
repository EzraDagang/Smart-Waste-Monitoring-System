import { db } from '../config/databaseConnection.js';
import collectionRepository from '../repositories/collectionRepository.js';
import kpiTargetsRepository from '../repositories/kpiTargetsRepository.js';
import userRolesRepository from '../repositories/userRolesRepository.js';
import userCollectionPointRepository from '../repositories/userCollectionPointRepository.js';
import { ApplicationError } from '../utils/applicationError.js';
import { LogLevels, logService } from '../utils/logger.js';

export type FillStatus = 'Low' | 'Moderate' | 'High' | 'Full';
export type CollectionPoint = {
    id: string;
    name: string;
    capacityLitres: number | null;
    fillLevel: number;
    status: FillStatus;
    readyForCollection: boolean;
    notReadyReason: string | null;
    isActive: boolean;
    label: string;
};

export type NewPoint = { name: string; label: string; capacityLitres: number; fillLevel: number; userIds?: string[] };
export type DataUpdate = Partial<Pick<NewPoint, 'name' | 'label' | 'capacityLitres' | 'userIds'>>;
export type LevelUpdate = Pick<CollectionPoint, 'fillLevel' | 'readyForCollection' | 'notReadyReason'>;

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Assignment = Awaited<ReturnType<typeof userCollectionPointRepository.getAllAssignments>>[number];

const assignmentReadTransaction = { isolationLevel: 'repeatable read', accessMode: 'read only' } as const;
const onlyPtjUsersError = () => new ApplicationError('VALIDATION_ERROR', 'Only existing PTJ users can be assigned.', 400);
const pointNotFound = () => new ApplicationError('NOT_FOUND', 'Collection point not found.', 404);

const statusFor = (level: number): FillStatus => level >= 95 ? 'Full' : level >= 75 ? 'High' : level >= 40 ? 'Moderate' : 'Low';
type Row = Awaited<ReturnType<typeof collectionRepository.findById>>;
export const toPoint = (row: Pick<NonNullable<Row>, 'id' | 'name' | 'capacityLitres' | 'fillLevel' | 'readyForCollection' | 'notReadyReason' | 'isActive' | 'label'>): CollectionPoint => {
    const fillLevel = Number(row.fillLevel ?? 0);
    return {
        id: String(row.id),
        name: row.name,
        capacityLitres: row.capacityLitres === null ? null : Number(row.capacityLitres),
        fillLevel,
        status: statusFor(fillLevel),
        readyForCollection: row.readyForCollection,
        notReadyReason: row.notReadyReason,
        isActive: row.isActive,
        label: row.label,
    };
};
const log = (method: string, message: string) => logService('CollectionService', method, LogLevels.INFO, message);
const logFailure = (method: string, error: unknown, id?: string) => {
    const expected = error instanceof ApplicationError && error.statusCode < 500;
    const level = expected ? LogLevels.WARN : LogLevels.ERROR;
    const message = error instanceof Error ? error.message : String(error);
    logService('CollectionService', method, level, `Failed to ${method}${id ? ` collection point ${id}` : ' collection points'}: ${message}`,
        !expected && error instanceof Error ? { stack: error.stack } : undefined);
};

class CollectionService {
    async getAll(search?: string, status?: string) {
        try {
            const text = search?.trim().toLowerCase();
            const points = (await collectionRepository.getAll()).map(toPoint);
            const result = points.filter(point =>
                (!text || point.name.toLowerCase().includes(text)) &&
                (!status || point.status.toLowerCase() === status.toLowerCase())
            );
            log('getAll', `Listed ${result.length} collection points`);
            return result;
        } catch (error) {
            logFailure('getAll', error);
            throw error;
        }
    }

    async getAssigned(userId: string) {
        try {
            const points = await db.transaction(async transaction => {
                const assignments = await userCollectionPointRepository.getAssignedPointIds(userId, transaction);
                return collectionRepository.getByIds(assignments.map(assignment => assignment.collectionPointId), transaction);
            }, assignmentReadTransaction);
            return points.map(toPoint);
        } catch (error) {
            logFailure('getAssigned', error);
            throw error;
        }
    }

    async create(input: NewPoint) {
        try {
            const { userIds, ...data } = input;
            const row = userIds === undefined ? await collectionRepository.create(data) : await db.transaction(async transaction => {
                await this.validatePtjUsers(transaction, userIds);
                const created = await collectionRepository.create(data, transaction);
                await userCollectionPointRepository.insertForPoint(transaction, created.id, userIds);
                return created;
            });
            const point = toPoint(row);
            log('create', `Created collection point ${point.id}`);
            return point;
        } catch (error) {
            logFailure('create', error);
            throw error;
        }
    }

    async remove(id: string) {
        try {
            await db.transaction(async transaction => {
                const point = await collectionRepository.lockById(id, transaction);
                if (!point) throw pointNotFound();
                await userCollectionPointRepository.removeForPoint(transaction, point.id);
                await collectionRepository.remove(id, transaction);
            });
            log('remove', `Deleted collection point ${id}`);
        } catch (error) {
            logFailure('remove', error, id);
            throw error;
        }
    }

    private async changeActiveState(id: string, isActive: boolean, method: 'activate' | 'deactivate') {
        logService('CollectionService', method, LogLevels.DEBUG, `Attempting to ${method} collection point ${id}`);
        try {
            const row = isActive ? await collectionRepository.setActive(id, true) : await db.transaction(async transaction => {
                const deactivated = await collectionRepository.setActive(id, false, transaction);
                if (deactivated) await kpiTargetsRepository.setArchivedForPoint(transaction, deactivated.id);
                return deactivated;
            });
            if (!row) {
                const existing = await collectionRepository.findById(id);
                if (!existing) throw new ApplicationError('NOT_FOUND', 'Collection point not found.', 404);
                throw new ApplicationError('CONFLICT', `Collection point is already ${isActive ? 'active' : 'deactivated'}.`, 409);
            }
            const point = toPoint(row);
            log(method, `${isActive ? 'Activated' : 'Deactivated'} collection point ${id}`);
            return point;
        } catch (error) {
            logFailure(method, error, id);
            throw error;
        }
    }

    async activate(id: string) {
        return this.changeActiveState(id, true, 'activate');
    }

    async getDeactivationKpiTargets(id: string) {
        try {
            const point = await collectionRepository.findById(id);
            if (!point) throw new ApplicationError('NOT_FOUND', 'Collection point not found.', 404);
            if (!point.isActive) throw new ApplicationError('CONFLICT', 'Collection point is already deactivated.', 409);
            return await kpiTargetsRepository.getUnarchivedKpiTargets(point.id);
        } catch (error) {
            logFailure('preview deactivation for', error, id);
            throw error;
        }
    }

    async deactivate(id: string) {
        return this.changeActiveState(id, false, 'deactivate');
    }

    async updateData(id: string, input: DataUpdate) {
        try {
            const { userIds, ...data } = input;
            const row = userIds === undefined ? await collectionRepository.updateData(id, data) : await db.transaction(async transaction => {
                await this.validatePtjUsers(transaction, userIds);
                const updated = Object.keys(data).length
                    ? await collectionRepository.updateData(id, data, transaction)
                    : await collectionRepository.lockById(id, transaction);
                if (updated) await userCollectionPointRepository.replaceForPoint(transaction, updated.id, userIds);
                return updated;
            });
            if (!row) throw new ApplicationError('NOT_FOUND', 'Collection point not found.', 404);
            const point = toPoint(row);
            log('updateData', `Updated collection point ${id}`);
            return point;
        } catch (error) {
            logFailure('updateData', error, id);
            throw error;
        }
    }

    async updateLevel(id: string, input: LevelUpdate) {
        try {
            const row = await collectionRepository.updateLevel(id, {
                fillLevel: input.fillLevel,
                readyForCollection: input.readyForCollection,
                notReadyReason: input.readyForCollection ? null : input.notReadyReason?.trim() || null,
            });
            if (!row) throw new ApplicationError('NOT_FOUND', 'Collection point not found.', 404);
            const point = toPoint(row);
            log('updateLevel', `Updated collection point ${id}`);
            return point;
        } catch (error) {
            logFailure('updateLevel', error, id);
            throw error;
        }
    }

    async markCollected(id: string) {
        try {
            const row = await collectionRepository.markCollected(id);
            if (!row) {
                if (!await collectionRepository.findById(id)) throw new ApplicationError('NOT_FOUND', 'Collection point not found.', 404);
                throw new ApplicationError('VALIDATION_ERROR', 'Collection point is not ready or has already been collected.', 400);
            }
            const point = toPoint(row);
            log('markCollected', `Collected collection point ${id}`);
            return point;
        } catch (error) {
            logFailure('markCollected', error, id);
            throw error;
        }
    }

    async searchAssignableUsers(query: string) {
        return userRolesRepository.searchPtjUsers(query.trim());
    }

    async getAssignments(id: string) {
        const point = await collectionRepository.findById(id);
        if (!point) throw pointNotFound();
        const users = await db.transaction(async transaction => {
            const assignments = await userCollectionPointRepository.getAssignments(point.id, transaction);
            return this.getAssignmentUsers(assignments, transaction);
        }, assignmentReadTransaction);
        return users.map(({ id, email }) => ({ id, email }));
    }

    async getAllAssignments() {
        return db.transaction(async transaction => {
            const assignments = await userCollectionPointRepository.getAllAssignments(transaction);
            return this.getAssignmentUsers(assignments, transaction);
        }, assignmentReadTransaction);
    }

    async assignUser(id: string, userId: string) {
        const point = await collectionRepository.findById(id);
        if (!point) throw pointNotFound();
        const [user] = await userRolesRepository.getByIds([userId]);
        if (user?.role !== 'ptj') throw onlyPtjUsersError();
        const [existing] = await userCollectionPointRepository.findAssignment(point.id, userId);
        if (existing) throw new ApplicationError('CONFLICT', 'User is already assigned to this collection point.', 409);
        await userCollectionPointRepository.assign(point.id, userId);
        return { id: user.id, email: user.email };
    }

    async unassignUser(id: string, userId: string) {
        const point = await collectionRepository.findById(id);
        if (!point) throw pointNotFound();
        const removed = await userCollectionPointRepository.unassign(point.id, userId);
        if (!removed.length) throw new ApplicationError('NOT_FOUND', 'Assignment not found.', 404);
    }

    private async validatePtjUsers(transaction: Transaction, userIds: string[]) {
        if (!userIds.length) return;
        const users = await userRolesRepository.getByIds(userIds, transaction);
        if (users.length !== userIds.length || users.some(user => user.role !== 'ptj')) throw onlyPtjUsersError();
    }

    private async getAssignmentUsers(assignments: Assignment[], transaction: Transaction) {
        const userIds = [...new Set(assignments.map(assignment => assignment.userId))];
        const users = await userRolesRepository.getByIds(userIds, transaction);
        const usersById = new Map(users.map(user => [user.id, user]));
        return assignments.flatMap(({ collectionPointId, userId }) => {
            const user = usersById.get(userId);
            return user ? [{ collectionPointId, id: user.id, email: user.email }] : [];
        });
    }
}

export default new CollectionService();
