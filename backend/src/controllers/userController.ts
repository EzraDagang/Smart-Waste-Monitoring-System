import type { Request, Response, NextFunction } from 'express';
import * as userService from '../services/userService.js';
import { USER_ROLES, type UserProvisioningPayload } from '../models/userModel.js';

const invalidRoleMessage = `Role must be one of: ${USER_ROLES.join(', ')}`;

export const provisionAccount = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { email, password, role }: UserProvisioningPayload = req.body;

        if (!email || !password || !role) {
            res.status(400).json({ error: 'Email, password, and role are required' });
            return;
        }

        if (!USER_ROLES.includes(role)) {
            res.status(400).json({ error: invalidRoleMessage });
            return;
        }

        const newUser = await userService.provisionUser({ email, password, role } as any);

        res.status(201).json({
            message: 'User provisioned successfully',
            user: newUser
        });
    } catch (error: any) {
        next(error);
    }
};

export const fetchAllAccounts = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const users = await userService.getAllUsers();
        res.status(200).json(users);
    } catch (error: any) {
        next(error);
    }
};

export const updateAccount = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { id } = req.params;
        const payload = req.body;

        if (!id) {
            res.status(400).json({ error: 'User ID is required' });
            return;
        }

        if (payload.role !== undefined && !USER_ROLES.includes(payload.role)) {
            res.status(400).json({ error: invalidRoleMessage });
            return;
        }

        const updatedUser = await userService.updateUser(id, payload);
        res.status(200).json({
            message: 'User updated successfully',
            user: updatedUser
        });
    } catch (error: any) {
        next(error);
    }
};

export const deleteAccount = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { id } = req.params;

        if (!id) {
            res.status(400).json({ error: 'User ID is required' });
            return;
        }

        await userService.deleteUser(id);
        res.status(200).json({ message: 'User deleted successfully' });
    } catch (error: any) {
        next(error);
    }
};
