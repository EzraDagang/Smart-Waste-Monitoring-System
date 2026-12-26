import { PgDialect } from 'drizzle-orm/pg-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../config/databaseConnection.js';
import { collectionPoint, kpiTarget } from '../../db/schema.js';
import collectionRepository from '../../repositories/collectionRepository.js';
import kpiTargetsRepository from '../../repositories/kpiTargetsRepository.js';

vi.mock('../../config/databaseConnection.js', () => ({
    db: { select: vi.fn() },
}));

const dialect = new PgDialect();
const update = vi.fn();
const pointReturning = vi.fn();
const pointWhere = vi.fn(() => ({ returning: pointReturning }));
const pointSet = vi.fn(() => ({ where: pointWhere }));
const archiveWhere = vi.fn();
const archiveSet = vi.fn(() => ({ where: archiveWhere }));

beforeEach(() => {
    vi.clearAllMocks();
    update.mockImplementation(table => ({ set: table === collectionPoint ? pointSet : archiveSet }));
    archiveWhere.mockResolvedValue(undefined);
});

const transaction = { update } as never;

describe('collection point KPI archiving', () => {
    it('writes only the collection point when changing its active state', async () => {
        const point = { id: 12, isActive: false };
        pointReturning.mockResolvedValue([point]);

        await expect(collectionRepository.setActive('12', false, transaction)).resolves.toEqual(point);
        expect(update).toHaveBeenCalledExactlyOnceWith(collectionPoint);
        expect(pointSet).toHaveBeenCalledWith({ isActive: false });
    });

    it('archives only linked targets whose archived flag is false or null', async () => {
        await kpiTargetsRepository.setArchivedForPoint(transaction, 12);
        expect(update).toHaveBeenCalledExactlyOnceWith(kpiTarget);
        expect(archiveSet).toHaveBeenCalledWith({ archived: true });
        const filter = dialect.sqlToQuery(archiveWhere.mock.calls[0]![0]);
        expect(filter.sql).toContain('"kpi_target"."collection_point_id" = $1');
        expect(filter.sql).toContain('"kpi_target"."archived" is not true');
        expect(filter.params).toEqual([12]);
    });

    it('previews the same KPI targets by selecting only IDs and titles', async () => {
        const targets = [{ id: 1, title: 'Recycling goal' }];
        const orderBy = vi.fn().mockResolvedValue(targets);
        const where = vi.fn().mockReturnValue({ orderBy });
        const from = vi.fn(() => ({ where }));
        vi.mocked(db.select).mockReturnValue({ from } as never);

        await expect(kpiTargetsRepository.getUnarchivedKpiTargets(12)).resolves.toEqual(targets);
        expect(db.select).toHaveBeenCalledWith({ id: kpiTarget.id, title: kpiTarget.title });
        expect(from).toHaveBeenCalledWith(kpiTarget);
        const filter = dialect.sqlToQuery(where.mock.calls[0]![0]);
        expect(filter.sql).toContain('"kpi_target"."collection_point_id" = $1');
        expect(filter.sql).toContain('"kpi_target"."archived" is not true');
        expect(filter.params).toEqual([12]);
    });
});
