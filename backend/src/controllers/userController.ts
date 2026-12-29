import type { Request, Response, NextFunction } from 'express';
import * as userService from '../services/userService.js';
import { USER_ROLES, type UserProvisioningPayload } from '../models/userModel.js';

const invalidRoleMessage = `Role must be one of: ${USER_ROLES.join(', ')}`;

export const provisionAccount = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const { email, role }: UserProvisioningPayload = req.body;

        if (!email || !role) {
            res.status(400).json({ error: 'Email and role are required' });
            return;
        }

        if (!USER_ROLES.includes(role)) {
            res.status(400).json({ error: invalidRoleMessage });
            return;
        }

        const { user, temporaryPassword } = await userService.provisionUser({ email, role });

        res.set('Cache-Control', 'no-store').status(201).json({
            message: 'User provisioned successfully',
            user,
            temporaryPassword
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

export const getPtjCount = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const count = await userService.getPtjCount();
        res.json({ count });
    } catch (error) {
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
