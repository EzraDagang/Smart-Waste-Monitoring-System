import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../config/databaseConnection.js';
import { collectionPoint, collectionPointUsers } from '../db/schema.js';
import collectionRepository from '../repository/collectionRepository.js';

vi.mock('../config/databaseConnection.js', () => ({ db: { transaction: vi.fn(), select: vi.fn() } }));

const selectWhere = vi.fn();
const selectFrom = vi.fn(() => ({ where: selectWhere }));
const insertValues = vi.fn();
const insertReturning = vi.fn();
const tx = {
    select: vi.fn(() => ({ from: selectFrom })),
    insert: vi.fn(() => ({ values: insertValues })),
};

describe('collection point creation with PTJ users', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(db.transaction).mockImplementation(async callback => callback(tx as never));
        selectWhere.mockResolvedValue([{ id: 'ptj-id' }]);
        insertValues.mockReturnValue({ returning: insertReturning });
        insertReturning.mockResolvedValue([{ id: 1, name: 'Main Gate' }]);
    });

    it('inserts the point and its assignments in the same transaction', async () => {
        await collectionRepository.create({
            name: 'Main Gate', capacityLitres: 660, fillLevel: 0, userIds: ['ptj-id'],
        });
        expect(db.transaction).toHaveBeenCalledTimes(1);
        expect(tx.insert).toHaveBeenNthCalledWith(1, collectionPoint);
        expect(tx.insert).toHaveBeenNthCalledWith(2, collectionPointUsers);
        expect(insertValues).toHaveBeenNthCalledWith(2, [{ collectionPointId: 1, userId: 'ptj-id' }]);
    });

    it('rejects invalid PTJ users before creating a point', async () => {
        selectWhere.mockResolvedValue([]);
        await expect(collectionRepository.create({
            name: 'Main Gate', capacityLitres: 660, fillLevel: 0, userIds: ['ptj-id'],
        })).rejects.toMatchObject({ errorType: 'VALIDATION_ERROR' });
        expect(tx.insert).not.toHaveBeenCalled();
    });

    it('lists all PTJs without a 20-user limit for an empty search', async () => {
        const query = { from: vi.fn(), where: vi.fn(), orderBy: vi.fn(), limit: vi.fn() };
        query.from.mockReturnValue(query);
        query.where.mockReturnValue(query);
        query.orderBy.mockReturnValue(query);
        vi.mocked(db.select).mockReturnValue(query as never);

        await collectionRepository.searchPtjUsers('');
        expect(query.limit).not.toHaveBeenCalled();
        await collectionRepository.searchPtjUsers('ptj');
        expect(query.limit).toHaveBeenCalledWith(20);
    });
});
