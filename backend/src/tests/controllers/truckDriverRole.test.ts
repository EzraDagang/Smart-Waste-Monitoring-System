import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express, { type Request, type Response } from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import router from '../../routes/collectionRouter.js';
import { provisionAccount, updateAccount } from '../../controllers/userController.js';
import { errorHandler } from '../../middleware/errorHandler.js';
import { supabaseClient } from '../../config/databaseConnection.js';
import userRolesRepository from '../../repositories/userRolesRepository.js';
import collectionService from '../../services/collectionService.js';
import * as userService from '../../services/userService.js';

vi.mock('../../config/databaseConnection.js', () => ({ supabaseClient: { auth: { getUser: vi.fn() } } }));
vi.mock('../../repositories/userRolesRepository.js', () => ({ default: { getRoleById: vi.fn() } }));
vi.mock('../../services/collectionService.js', () => ({ default: { markCollected: vi.fn() } }));
vi.mock('../../services/userService.js', () => ({ provisionUser: vi.fn(), updateUser: vi.fn() }));
vi.mock('../../services/realtime/SSEService.js', () => ({ sseService: {} }));
vi.mock('../../config/realtimeSubscriptions.js', () => ({ getSubsById: vi.fn(), SubscriptionId: {} }));
vi.mock('../../utils/logger.js', () => ({ LogLevels: {}, logService: vi.fn(), logController: vi.fn() }));

beforeEach(() => vi.clearAllMocks());

describe('marking a point as collected', () => {
    let server: Server;
    let url: string;

    beforeAll(async () => {
        server = express().use(router).use(errorHandler).listen(0);
        await new Promise(resolve => server.once('listening', resolve));
        url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/1/collected`;
    });
    afterAll(() => { server.close(); });

    const signInAs = (role: string) => {
        vi.mocked(supabaseClient.auth.getUser).mockResolvedValue({ data: { user: { id: 'user' } }, error: null } as never);
        vi.mocked(userRolesRepository.getRoleById).mockResolvedValue({ data: { role }, error: null } as never);
    };
    const collect = () => fetch(url, { method: 'PATCH', headers: { Authorization: 'Bearer token' } });

    it('rejects a request without a token', async () => {
        expect((await fetch(url, { method: 'PATCH' })).status).toBe(401);
        expect(collectionService.markCollected).not.toHaveBeenCalled();
    });

    it.each(['ptj', 'admin'])('forbids %s', async role => {
        signInAs(role);
        expect((await collect()).status).toBe(403);
        expect(collectionService.markCollected).not.toHaveBeenCalled();
    });

    it.each(['truck_driver', 'super_admin'])('allows %s', async role => {
        signInAs(role);
        vi.mocked(collectionService.markCollected).mockResolvedValue({ id: '1' } as never);
        expect((await collect()).status).toBe(200);
        expect(collectionService.markCollected).toHaveBeenCalledWith('1');
    });
});

describe('account role validation', () => {
    const response = () => {
        const res = { set: vi.fn().mockReturnThis(), status: vi.fn(), json: vi.fn() };
        res.status.mockReturnValue(res);
        return res;
    };
    const create = async (role: string) => {
        const res = response();
        const body = { email: 'driver@example.com', role };
        await provisionAccount({ body } as Request, res as unknown as Response, vi.fn());
        return res;
    };
    const update = async (role: string) => {
        const res = response();
        await updateAccount({ params: { id: 'user' }, body: { role } } as unknown as Request, res as unknown as Response, vi.fn());
        return res;
    };

    it('accepts truck_driver on create and update', async () => {
        vi.mocked(userService.provisionUser).mockResolvedValue({
            user: { id: 'user', email: 'driver@example.com', role: 'truck_driver' },
            temporaryPassword: 'test-only',
        });
        expect((await create('truck_driver')).status).toHaveBeenCalledWith(201);
        expect((await update('truck_driver')).status).toHaveBeenCalledWith(200);
    });

    it('rejects an unknown role on create and update', async () => {
        expect((await create('driver')).status).toHaveBeenCalledWith(400);
        expect((await update('driver')).status).toHaveBeenCalledWith(400);
        expect(userService.provisionUser).not.toHaveBeenCalled();
        expect(userService.updateUser).not.toHaveBeenCalled();
    });
});
