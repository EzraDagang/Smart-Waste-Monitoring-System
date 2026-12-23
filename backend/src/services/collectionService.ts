import collectionRepository from '../repository/collectionRepository.js';
import userRolesRepository from '../repository/userRolesRepository.js';
import userCollectionPointRepository from '../repository/userCollectionPointRepository.js';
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

const statusFor = (level: number): FillStatus => level >= 95 ? 'Full' : level >= 75 ? 'High' : level >= 40 ? 'Moderate' : 'Low';
type Row = Awaited<ReturnType<typeof collectionRepository.findById>>;
const toPoint = (row: NonNullable<Row>): CollectionPoint => {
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
            const rows = await userCollectionPointRepository.getAssignedPoints(userId);
            return rows.map(row => toPoint(row.collection_point));
        } catch (error) {
            logFailure('getAssigned', error);
            throw error;
        }
    }

    async create(input: NewPoint) {
        try {
            const point = toPoint(await collectionRepository.create(input));
            log('create', `Created collection point ${point.id}`);
            return point;
        } catch (error) {
            logFailure('create', error);
            throw error;
        }
    }

    async remove(id: string) {
        try {
            const removed = await collectionRepository.remove(id);
            if (!removed.length) throw new ApplicationError('NOT_FOUND', 'Collection point not found.', 404);
            log('remove', `Deleted collection point ${id}`);
        } catch (error) {
            logFailure('remove', error, id);
            throw error;
        }
    }

    private async changeActiveState(id: string, isActive: boolean, method: 'activate' | 'deactivate') {
        logService('CollectionService', method, LogLevels.DEBUG, `Attempting to ${method} collection point ${id}`);
        try {
            const row = await collectionRepository.setActive(id, isActive);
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

    async deactivate(id: string) {
        return this.changeActiveState(id, false, 'deactivate');
    }

    async updateData(id: string, input: DataUpdate) {
        try {
            const row = await collectionRepository.updateData(id, input);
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
        if (!await collectionRepository.findById(id)) throw new ApplicationError('NOT_FOUND', 'Collection point not found.', 404);
        return userCollectionPointRepository.getAssignments(Number(id));
    }

    async getAllAssignments() {
        return userCollectionPointRepository.getAllAssignments();
    }

    async assignUser(id: string, userId: string) {
        if (!await collectionRepository.findById(id)) throw new ApplicationError('NOT_FOUND', 'Collection point not found.', 404);
        const result = await collectionRepository.assignUser(id, userId);
        if (!result) throw new ApplicationError('VALIDATION_ERROR', 'Only existing PTJ users can be assigned.', 400);
        if (result.duplicate) throw new ApplicationError('CONFLICT', 'User is already assigned to this collection point.', 409);
        return result.user;
    }

    async unassignUser(id: string, userId: string) {
        if (!await collectionRepository.findById(id)) throw new ApplicationError('NOT_FOUND', 'Collection point not found.', 404);
        const removed = await collectionRepository.unassignUser(id, userId);
        if (!removed.length) throw new ApplicationError('NOT_FOUND', 'Assignment not found.', 404);
    }
}

export default new CollectionService();
