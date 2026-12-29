import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../config/databaseConnection.js';
import collectionService from '../../services/collectionService.js';
import collectionRepository from '../../repositories/collectionRepository.js';
import kpiTargetsRepository from '../../repositories/kpiTargetsRepository.js';
import userRolesRepository from '../../repositories/userRolesRepository.js';
import userCollectionPointRepository from '../../repositories/userCollectionPointRepository.js';

vi.mock('../../config/databaseConnection.js', () => ({
    db: { transaction: vi.fn() },
}));

vi.mock('../../repositories/collectionRepository.js', () => ({
    default: {
        getAll: vi.fn(),
        getByIds: vi.fn(),
        create: vi.fn(),
        remove: vi.fn(),
        setActive: vi.fn(),
        updateData: vi.fn(),
        updateLevel: vi.fn(),
        markCollected: vi.fn(),
        findById: vi.fn(),
        lockById: vi.fn(),
    },
}));
vi.mock('../../repositories/kpiTargetsRepository.js', () => ({
    default: { getUnarchivedKpiTargets: vi.fn(), setArchivedForPoint: vi.fn() },
}));
vi.mock('../../repositories/userRolesRepository.js', () => ({
    default: { searchPtjUsers: vi.fn(), getByIds: vi.fn() },
}));
vi.mock('../../repositories/userCollectionPointRepository.js', () => ({
    default: {
        getAssignedPointIds: vi.fn(), getAssignments: vi.fn(), getAllAssignments: vi.fn(),
        insertForPoint: vi.fn(), removeForPoint: vi.fn(), replaceForPoint: vi.fn(),
    },
}));

const row = (overrides: Record<string, unknown> = {}) => ({
    id: 1,
    createdAt: new Date(),
    name: 'Engineering Bay',
    capacityLitres: '660',
    fillLevel: '82',
    readyForCollection: false,
    notReadyReason: null,
    isActive: true,
    label: 'Engineering Bay',
    ...overrides,
});

describe('collection service with repository', () => {
    const transaction = {} as never;
    const ptj = { id: 'ptj-id', email: 'ptj@example.com', role: 'ptj' as const };

    beforeEach(() => {
        vi.resetAllMocks();
        vi.mocked(db.transaction).mockImplementation(callback => callback(transaction));
    });

    it('filters calculated statuses and names', async () => {
        vi.mocked(collectionRepository.getAll).mockResolvedValue([
            row(), row({ id: 2, name: 'Library', fillLevel: '22' }),
        ]);
        expect((await collectionService.getAll('engineering', 'High')).map(point => point.id)).toEqual(['1']);
        expect((await collectionService.getAll('library')).map(point => point.id)).toEqual(['2']);
    });

    it('creates points with database generated IDs and false readiness', async () => {
        vi.mocked(collectionRepository.create).mockResolvedValue(row());
        const result = await collectionService.create({ name: 'Engineering Bay', label: 'Engineering', capacityLitres: 660, fillLevel: 82 });
        expect(collectionRepository.create).toHaveBeenCalledWith({ name: 'Engineering Bay', label: 'Engineering', capacityLitres: 660, fillLevel: 82 });
        expect(result).toMatchObject({ id: '1', status: 'High', readyForCollection: false, fillLevel: 82 });
    });

    it('passes PTJ assignments to transactional collection point creation', async () => {
        vi.mocked(collectionRepository.create).mockResolvedValue(row());
        vi.mocked(userRolesRepository.getByIds).mockResolvedValue([ptj]);
        await collectionService.create({ name: 'Engineering Bay', label: 'Engineering', capacityLitres: 660, fillLevel: 82, userIds: ['ptj-id'] });
        expect(collectionRepository.create).toHaveBeenCalledWith({
            name: 'Engineering Bay', label: 'Engineering', capacityLitres: 660, fillLevel: 82,
        }, transaction);
        expect(userCollectionPointRepository.insertForPoint).toHaveBeenCalledWith(transaction, 1, [ptj.id]);
    });

    it('lists assigned users for the collection points table', async () => {
        vi.mocked(userCollectionPointRepository.getAllAssignments).mockResolvedValue([
            { collectionPointId: 1, userId: ptj.id },
        ]);
        vi.mocked(userRolesRepository.getByIds).mockResolvedValue([ptj]);
        expect(await collectionService.getAllAssignments()).toEqual([
            { collectionPointId: 1, id: 'ptj-id', email: 'ptj@example.com' },
        ]);
    });

    it('maps only points assigned to the requesting user', async () => {
        vi.mocked(userCollectionPointRepository.getAssignedPointIds).mockResolvedValue([{ collectionPointId: 1 }]);
        vi.mocked(collectionRepository.getByIds).mockResolvedValue([row()]);
        expect(await collectionService.getAssigned('ptj-id')).toMatchObject([{ id: '1', status: 'High' }]);
        expect(userCollectionPointRepository.getAssignedPointIds).toHaveBeenCalledWith('ptj-id', transaction);
        expect(collectionRepository.getByIds).toHaveBeenCalledWith([1], transaction);
        expect(collectionRepository.getAll).not.toHaveBeenCalled();
    });

    it('requests all PTJs when the search query is empty', async () => {
        vi.mocked(userRolesRepository.searchPtjUsers).mockResolvedValue([
            { id: 'ptj-id', email: 'ptj@example.com' },
        ]);
        expect(await collectionService.searchAssignableUsers('')).toEqual([
            { id: 'ptj-id', email: 'ptj@example.com' },
        ]);
        expect(userRolesRepository.searchPtjUsers).toHaveBeenCalledWith('');
    });

    it('updates levels and clears reasons for ready points', async () => {
        vi.mocked(collectionRepository.updateLevel).mockResolvedValue(row({ fillLevel: '95', readyForCollection: true }));
        const result = await collectionService.updateLevel('1', { fillLevel: 95, readyForCollection: true, notReadyReason: 'Blocked' });
        expect(collectionRepository.updateLevel).toHaveBeenCalledWith('1', { fillLevel: 95, readyForCollection: true, notReadyReason: null });
        expect(result.status).toBe('Full');
    });

    it('updates name and capacity without changing calculated status', async () => {
        vi.mocked(collectionRepository.updateData).mockResolvedValue(row({ name: 'New bay', capacityLitres: '1100' }));
        const updated = await collectionService.updateData('1', { name: 'New bay', capacityLitres: 1100 });
        expect(collectionRepository.updateData).toHaveBeenCalledWith('1', { name: 'New bay', capacityLitres: 1100 });
        expect(updated).toMatchObject({ name: 'New bay', capacityLitres: 1100, status: 'High' });
    });

    it('passes a changed collection point label to the repository', async () => {
        vi.mocked(collectionRepository.updateData).mockResolvedValue(row({ label: 'Engineering' }));
        const updated = await collectionService.updateData('1', { label: 'Engineering' });
        expect(collectionRepository.updateData).toHaveBeenCalledWith('1', { label: 'Engineering' });
        expect(updated.label).toBe('Engineering');
    });

    it('returns not found when updating a missing point', async () => {
        vi.mocked(collectionRepository.updateData).mockResolvedValue(undefined);
        await expect(collectionService.updateData('999', { name: 'Missing' })).rejects.toThrow('not found');
    });

    it('replaces assignments in a transaction without updating point fields when none changed', async () => {
        vi.mocked(collectionRepository.lockById).mockResolvedValue(row());
        vi.mocked(userRolesRepository.getByIds).mockResolvedValue([ptj]);

        await expect(collectionService.updateData('1', { userIds: [ptj.id] })).resolves.toMatchObject({ id: '1' });
        expect(collectionRepository.lockById).toHaveBeenCalledWith('1', transaction);
        expect(userCollectionPointRepository.replaceForPoint).toHaveBeenCalledWith(transaction, 1, [ptj.id]);
        expect(collectionRepository.updateData).not.toHaveBeenCalled();
    });

    it('archives KPIs in the deactivation transaction and does not archive them on activation', async () => {
        vi.mocked(collectionRepository.setActive).mockResolvedValueOnce(row({ isActive: false }))
            .mockResolvedValueOnce(row({ isActive: true }));
        expect(await collectionService.deactivate('1')).toMatchObject({ id: '1', isActive: false });
        expect(await collectionService.activate('1')).toMatchObject({ id: '1', isActive: true });
        expect(collectionRepository.setActive).toHaveBeenNthCalledWith(1, '1', false, transaction);
        expect(collectionRepository.setActive).toHaveBeenNthCalledWith(2, '1', true);
        expect(kpiTargetsRepository.setArchivedForPoint).toHaveBeenCalledExactlyOnceWith(transaction, 1);
        expect(collectionRepository.remove).not.toHaveBeenCalled();
    });

    it('lets archive failures reject the deactivation transaction', async () => {
        vi.mocked(collectionRepository.setActive).mockResolvedValue(row({ isActive: false }));
        const error = new Error('Archive failed');
        vi.mocked(kpiTargetsRepository.setArchivedForPoint).mockRejectedValue(error);
        const rejectTransaction = vi.fn();
        vi.mocked(db.transaction).mockImplementation(callback => callback(transaction).catch(failure => {
            rejectTransaction(failure);
            throw failure;
        }));

        await expect(collectionService.deactivate('1')).rejects.toThrow(error);
        expect(rejectTransaction).toHaveBeenCalledExactlyOnceWith(error);
    });

    it('rejects missing and already-deactivated points without changing assignments', async () => {
        vi.mocked(collectionRepository.setActive).mockResolvedValue(undefined);
        vi.mocked(collectionRepository.findById).mockResolvedValueOnce(undefined)
            .mockResolvedValueOnce(row({ isActive: false }));
        await expect(collectionService.deactivate('999')).rejects.toMatchObject({ statusCode: 404 });
        await expect(collectionService.deactivate('1')).rejects.toMatchObject({ statusCode: 409 });
        expect(kpiTargetsRepository.setArchivedForPoint).not.toHaveBeenCalled();
        expect(collectionRepository.remove).not.toHaveBeenCalled();
    });

    it('previews KPI targets only for an active point without changing its state', async () => {
        const targets = [{ id: 7, title: 'Recycling goal' }];
        vi.mocked(collectionRepository.findById)
            .mockResolvedValueOnce(undefined)
            .mockResolvedValueOnce(row({ isActive: false }))
            .mockResolvedValueOnce(row());
        vi.mocked(kpiTargetsRepository.getUnarchivedKpiTargets).mockResolvedValue(targets);

        await expect(collectionService.getDeactivationKpiTargets('999')).rejects.toMatchObject({ statusCode: 404 });
        await expect(collectionService.getDeactivationKpiTargets('1')).rejects.toMatchObject({ statusCode: 409 });
        await expect(collectionService.getDeactivationKpiTargets('1')).resolves.toEqual(targets);
        expect(kpiTargetsRepository.getUnarchivedKpiTargets).toHaveBeenCalledExactlyOnceWith(1);
        expect(collectionRepository.setActive).not.toHaveBeenCalled();
    });

    it('rejects an already-active point and logs unexpected activation failures', async () => {
        vi.mocked(collectionRepository.setActive).mockResolvedValueOnce(undefined)
            .mockRejectedValueOnce(new Error('Database unavailable'));
        vi.mocked(collectionRepository.findById).mockResolvedValue(row());
        await expect(collectionService.activate('1')).rejects.toMatchObject({ statusCode: 409 });
        const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
        try {
            await expect(collectionService.activate('1')).rejects.toThrow('Database unavailable');
            expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining('[ERROR]'));
        } finally { consoleSpy.mockRestore(); }
    });

    it('rejects missing points and points not ready for collection', async () => {
        vi.mocked(collectionRepository.lockById).mockResolvedValue(undefined);
        await expect(collectionService.remove('1')).rejects.toThrow('not found');
        expect(userCollectionPointRepository.removeForPoint).not.toHaveBeenCalled();
        vi.mocked(collectionRepository.markCollected).mockResolvedValue(undefined);
        vi.mocked(collectionRepository.findById).mockResolvedValue(row());
        await expect(collectionService.markCollected('1')).rejects.toThrow('not ready');
        vi.mocked(collectionRepository.findById).mockResolvedValue(undefined);
        await expect(collectionService.markCollected('1')).rejects.toThrow('not found');
    });

    it('removes a point and its assignments in the same transaction', async () => {
        vi.mocked(collectionRepository.lockById).mockResolvedValue(row());
        await collectionService.remove('1');
        expect(userCollectionPointRepository.removeForPoint).toHaveBeenCalledWith(transaction, 1);
        expect(collectionRepository.remove).toHaveBeenCalledWith('1', transaction);
    });

    it('resets a ready point after collection', async () => {
        vi.mocked(collectionRepository.markCollected).mockResolvedValue(row({ fillLevel: '0', readyForCollection: true }));
        expect(await collectionService.markCollected('1')).toMatchObject({ fillLevel: 0, status: 'Low', readyForCollection: true });
    });

    it('logs unexpected repository failures and rethrows the original error', async () => {
        const failure = new Error('Database unavailable');
        const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
        try {
            vi.mocked(collectionRepository.getAll).mockRejectedValue(failure);
            await expect(collectionService.getAll()).rejects.toBe(failure);
            expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining('[CollectionService.getAll]'));
            expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining('Database unavailable'));
            expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining('[ERROR]'));
        } finally {
            consoleSpy.mockRestore();
        }
    });
});
