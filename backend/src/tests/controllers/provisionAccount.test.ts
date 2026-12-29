import type { Request, Response } from 'express';
import { expect, it, vi } from 'vitest';
import { provisionAccount } from '../../controllers/userController.js';

const { createUser, insert } = vi.hoisted(() => ({ createUser: vi.fn(), insert: vi.fn() }));
vi.mock('../../config/databaseConnection.js', () => ({
    db: {},
    supabaseClient: { auth: { admin: { createUser } }, from: () => ({ insert }) }
}));
vi.mock('../../utils/logger.js', () => ({ LogLevels: { INFO: 'info' }, logService: vi.fn() }));

it.each([{}, { password: 'client-supplied' }])('issues the server credential to the admin with input %j', async extra => {
    const account = { email: 'ptj@example.com', role: 'ptj' };
    createUser.mockResolvedValue({ data: { user: { id: 'user-id' } } });
    insert.mockResolvedValue({ error: null });
    const res = { set: vi.fn().mockReturnThis(), status: vi.fn().mockReturnThis(), json: vi.fn() };
    const next = vi.fn();

    await provisionAccount({ body: { ...account, ...extra } } as Request, res as unknown as Response, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.set).toHaveBeenCalledWith('Cache-Control', 'no-store');
    const { user, temporaryPassword } = res.json.mock.calls[0]![0];
    expect(temporaryPassword).toHaveLength(16);
    expect(temporaryPassword).not.toEqual('client-supplied');
    expect(createUser).toHaveBeenLastCalledWith({
        email: account.email, password: temporaryPassword, email_confirm: true,
        user_metadata: { requires_password_change: true }
    });
    expect(user).toEqual({ ...account, id: 'user-id' });
    expect(insert).toHaveBeenLastCalledWith([user]);
});
