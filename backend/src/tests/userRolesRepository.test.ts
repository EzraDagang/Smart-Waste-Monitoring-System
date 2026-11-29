import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../config/databaseConnection.js';
import { userRoles } from '../db/schema.js';
import userRolesRepository from '../repository/userRolesRepository.js';

vi.mock('../config/databaseConnection.js', () => ({ db: { select: vi.fn() } }));

describe('user roles repository PTJ search', () => {
    const query = { from: vi.fn(), where: vi.fn(), orderBy: vi.fn(), limit: vi.fn() };

    beforeEach(() => {
        vi.clearAllMocks();
        query.from.mockReturnValue(query);
        query.where.mockReturnValue(query);
        query.orderBy.mockReturnValue(query);
        vi.mocked(db.select).mockReturnValue(query as never);
    });

    it('queries user_roles without limiting an empty search', async () => {
        await userRolesRepository.searchPtjUsers('');
        expect(query.from).toHaveBeenCalledWith(userRoles);
        expect(query.where).toHaveBeenCalledTimes(1);
        expect(query.orderBy).toHaveBeenCalledWith(userRoles.email);
        expect(query.limit).not.toHaveBeenCalled();
    });

    it('limits a filtered PTJ search to 20 users', async () => {
        await userRolesRepository.searchPtjUsers('ptj');
        expect(query.from).toHaveBeenCalledWith(userRoles);
        expect(query.limit).toHaveBeenCalledWith(20);
    });
});
