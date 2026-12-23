import { beforeEach, describe, expect, it, vi } from 'vitest';
import collectionService from '../../services/collectionService.js';
import collectionRepository from '../../repository/collectionRepository.js';
import userRolesRepository from '../../repository/userRolesRepository.js';
import userCollectionPointRepository from '../../repository/userCollectionPointRepository.js';

vi.mock('../../repository/collectionRepository.js', () => ({
    default: {
        getAll: vi.fn(),
        create: vi.fn(),
        remove: vi.fn(),
        setActive: vi.fn(),
        updateData: vi.fn(),
        updateLevel: vi.fn(),
        markCollected: vi.fn(),
        findById: vi.fn(),
        getAllAssignments: vi.fn(),
    },
}));
vi.mock('../../repository/userRolesRepository.js', () => ({
    default: { searchPtjUsers: vi.fn() },
}));
vi.mock('../../repository/userCollectionPointRepository.js', () => ({
    default: { getAssignedPoints: vi.fn(), getAllAssignments: vi.fn() },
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
    beforeEach(() => vi.resetAllMocks());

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
        await collectionService.create({ name: 'Engineering Bay', label: 'Engineering', capacityLitres: 660, fillLevel: 82, userIds: ['ptj-id'] });
        expect(collectionRepository.create).toHaveBeenCalledWith({
            name: 'Engineering Bay', label: 'Engineering', capacityLitres: 660, fillLevel: 82, userIds: ['ptj-id'],
        });
    });

    it('lists assigned users for the collection points table', async () => {
        vi.mocked(userCollectionPointRepository.getAllAssignments).mockResolvedValue([
            { collectionPointId: 1, id: 'ptj-id', email: 'ptj@example.com' },
        ]);
        expect(await collectionService.getAllAssignments()).toEqual([
            { collectionPointId: 1, id: 'ptj-id', email: 'ptj@example.com' },
        ]);
    });

    it('maps only points assigned to the requesting user', async () => {
        vi.mocked(userCollectionPointRepository.getAssignedPoints).mockResolvedValue([
            { collection_point: row() } as never,
        ]);
        expect(await collectionService.getAssigned('ptj-id')).toMatchObject([{ id: '1', status: 'High' }]);
        expect(userCollectionPointRepository.getAssignedPoints).toHaveBeenCalledWith('ptj-id');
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

    it('deactivates and activates through the same repository method', async () => {
        vi.mocked(collectionRepository.setActive).mockResolvedValueOnce(row({ isActive: false }))
            .mockResolvedValueOnce(row({ isActive: true }));
        expect(await collectionService.deactivate('1')).toMatchObject({ id: '1', isActive: false });
        expect(await collectionService.activate('1')).toMatchObject({ id: '1', isActive: true });
        expect(collectionRepository.setActive).toHaveBeenNthCalledWith(1, '1', false);
        expect(collectionRepository.setActive).toHaveBeenNthCalledWith(2, '1', true);
        expect(collectionRepository.remove).not.toHaveBeenCalled();
    });

    it('rejects missing and already-deactivated points without changing assignments', async () => {
        vi.mocked(collectionRepository.setActive).mockResolvedValue(undefined);
        vi.mocked(collectionRepository.findById).mockResolvedValueOnce(undefined)
            .mockResolvedValueOnce(row({ isActive: false }));
        await expect(collectionService.deactivate('999')).rejects.toMatchObject({ statusCode: 404 });
        await expect(collectionService.deactivate('1')).rejects.toMatchObject({ statusCode: 409 });
        expect(collectionRepository.remove).not.toHaveBeenCalled();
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
        vi.mocked(collectionRepository.remove).mockResolvedValue([]);
        await expect(collectionService.remove('1')).rejects.toThrow('not found');
        vi.mocked(collectionRepository.markCollected).mockResolvedValue(undefined);
        vi.mocked(collectionRepository.findById).mockResolvedValue(row());
        await expect(collectionService.markCollected('1')).rejects.toThrow('not ready');
        vi.mocked(collectionRepository.findById).mockResolvedValue(undefined);
        await expect(collectionService.markCollected('1')).rejects.toThrow('not found');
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
