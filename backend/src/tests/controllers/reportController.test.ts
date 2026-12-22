import type { Request, Response } from 'express';
import { expect, it, vi } from 'vitest';
import { listTemplates } from '../../controllers/reportController.js';
import * as templates from '../../services/reportTemplateService.js';

vi.mock('../../services/reportTemplateService.js', () => ({
    listTemplates: vi.fn().mockResolvedValue([]),
}));
vi.mock('../../services/reportService.js', () => ({}));
vi.mock('../../services/reportDataService.js', () => ({}));
vi.mock('../../utils/logger.js', () => ({}));

it.each(['admin', 'super_admin'])('accepts the authenticated %s role populated by authMiddleware', async role => {
    const request = { user: { id: 'staff-user' }, userRole: role } as Request;
    const response = { json: vi.fn() } as unknown as Response;

    await listTemplates(request, response, vi.fn());

    expect(templates.listTemplates).toHaveBeenCalledWith({ id: 'staff-user', role });
    expect(response.json).toHaveBeenCalledWith([]);
});

it('rejects a user with a nonstaff authenticated role', async () => {
    const request = { user: { id: 'ptj-user' }, userRole: 'ptj' } as Request;
    const response = { json: vi.fn() } as unknown as Response;
    await expect(listTemplates(request, response, vi.fn())).rejects.toMatchObject({ statusCode: 403 });
    expect(response.json).not.toHaveBeenCalled();
});
