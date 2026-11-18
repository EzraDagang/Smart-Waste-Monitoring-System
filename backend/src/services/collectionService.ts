import { ApplicationError } from '../utils/applicationError.js';
import { LogLevels, logService } from '../utils/logger.js';

export type FillStatus = 'Low' | 'Moderate' | 'High' | 'Full';
export type CollectionPoint = {
    id: string;
    name: string;
    ptj: string;
    location: string;
    ownerEmail: string;
    capacityLitres: number;
    thresholdPercent: number;
    fillLevel: number;
    status: FillStatus;
    readyForCollection: boolean;
    notReadyReason: string | null;
    updatedAt: string;
};

export type NewPoint = Pick<CollectionPoint, 'name' | 'ptj' | 'location' | 'ownerEmail' | 'capacityLitres' | 'thresholdPercent' | 'fillLevel'>;
export type LevelUpdate = Pick<CollectionPoint, 'fillLevel' | 'readyForCollection' | 'notReadyReason'>;

const statusFor = (level: number): FillStatus => level >= 95 ? 'Full' : level >= 75 ? 'High' : level >= 40 ? 'Moderate' : 'Low';
const timestamp = () => new Date().toISOString();

// Demo-only state: mutations persist until the backend process restarts.
const points: CollectionPoint[] = [
    { id: 'cp-001', name: 'Engineering Main Entrance', ptj: 'Faculty of Engineering', location: 'Block A, ground floor', ownerEmail: 'engineering@um.edu.my', capacityLitres: 1100, thresholdPercent: 75, fillLevel: 82, status: 'High', readyForCollection: true, notReadyReason: null, updatedAt: timestamp() },
    { id: 'cp-002', name: 'FCSIT Recycling Bay', ptj: 'Faculty of Computer Science and Information Technology', location: 'Near cafeteria loading area', ownerEmail: 'fcsit@um.edu.my', capacityLitres: 660, thresholdPercent: 75, fillLevel: 54, status: 'Moderate', readyForCollection: false, notReadyReason: 'Access blocked by maintenance', updatedAt: timestamp() },
    { id: 'cp-003', name: 'Dayasari Residential Bins', ptj: '5th Residential College', location: 'Beside residential hall entrance', ownerEmail: 'dayasari@um.edu.my', capacityLitres: 1100, thresholdPercent: 80, fillLevel: 97, status: 'Full', readyForCollection: true, notReadyReason: null, updatedAt: timestamp() },
    { id: 'cp-004', name: 'Main Library West', ptj: 'Main Library', location: 'West service entrance', ownerEmail: 'library@um.edu.my', capacityLitres: 660, thresholdPercent: 75, fillLevel: 22, status: 'Low', readyForCollection: true, notReadyReason: null, updatedAt: timestamp() },
];

const log = (method: string, message: string) => logService('CollectionService', method, LogLevels.INFO, message);

class CollectionService {
    list(search?: string, status?: string, ptj?: string) {
        log('list', 'Listing collection points');
        const text = search?.trim().toLowerCase();
        return points.filter(point =>
            (!text || [point.name, point.ptj, point.location].some(value => value.toLowerCase().includes(text))) &&
            (!status || point.status.toLowerCase() === status.toLowerCase()) &&
            (!ptj || point.ptj.toLowerCase().includes(ptj.toLowerCase()))
        );
    }

    forOwner(email: string) {
        log('forOwner', 'Listing assigned collection points');
        return points.filter(point => point.ownerEmail.toLowerCase() === email.toLowerCase());
    }

    create(input: NewPoint) {
        const point: CollectionPoint = {
            ...input,
            id: `cp-${crypto.randomUUID()}`,
            ownerEmail: input.ownerEmail.toLowerCase(),
            status: statusFor(input.fillLevel),
            readyForCollection: true,
            notReadyReason: null,
            updatedAt: timestamp(),
        };
        points.push(point);
        log('create', `Created collection point ${point.id}`);
        return point;
    }

    remove(id: string) {
        const index = points.findIndex(point => point.id === id);
        if (index < 0) throw new ApplicationError('NOT_FOUND', 'Collection point not found.', 404);
        points.splice(index, 1);
        log('remove', `Deleted collection point ${id}`);
    }

    updateLevel(id: string, input: LevelUpdate) {
        const point = points.find(item => item.id === id);
        if (!point) throw new ApplicationError('NOT_FOUND', 'Collection point not found.', 404);
        Object.assign(point, {
            fillLevel: input.fillLevel,
            status: statusFor(input.fillLevel),
            readyForCollection: input.readyForCollection,
            notReadyReason: input.readyForCollection ? null : input.notReadyReason?.trim() || null,
            updatedAt: timestamp(),
        });
        log('updateLevel', `Updated collection point ${id}`);
        return point;
    }

    markCollected(id: string) {
        const point = points.find(item => item.id === id);
        if (!point) throw new ApplicationError('NOT_FOUND', 'Collection point not found.', 404);
        if (!point.readyForCollection || point.fillLevel === 0) {
            throw new ApplicationError('VALIDATION_ERROR', 'Collection point is not ready or has already been collected.', 400);
        }
        Object.assign(point, {
            fillLevel: 0,
            status: statusFor(0),
            readyForCollection: true,
            notReadyReason: null,
            updatedAt: timestamp(),
        });
        log('markCollected', `Collected collection point ${id}`);
        return point;
    }
}

export default new CollectionService();
