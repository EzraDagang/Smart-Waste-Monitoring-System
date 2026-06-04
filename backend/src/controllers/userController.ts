import type { Request, Response } from 'express';
import * as userService from '../services/userService.js';
import type { UserProvisioningPayload } from '../models/userModel.js';

export const provisionAccount = async (req: Request, res: Response): Promise<void> => {
    try {
        const { email, password, role }: UserProvisioningPayload = req.body;

        if (!email || !password || !role) {
            res.status(400).json({ error: 'Email, password, and role are required' });
            return;
        }

        const newUser = await userService.provisionUser({ email, password, role } as any);

        res.status(201).json({
            message: 'User provisioned successfully',
            user: newUser
        });
    } catch (error: any) {
        console.error('Provisioning exception occurred:', error.message);
        res.status(500).json({ error: error.message || 'Internal server error' });
    }
};

export const fetchAllAccounts = async (req: Request, res: Response): Promise<void> => {
    try {
        const users = await userService.getAllUsers();
        res.status(200).json(users);
    } catch (error: any) {
        console.error('Fetch accounts error:', error.message);
        res.status(500).json({ error: 'Failed to fetch accounts' });
    }
};

export const updateAccount = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;
        const payload = req.body;

        if (!id) {
            res.status(400).json({ error: 'User ID is required' });
            return;
        }

        const updatedUser = await userService.updateUser(id, payload);
        res.status(200).json({
            message: 'User updated successfully',
            user: updatedUser
        });
    } catch (error: any) {
        console.error('Update account error:', error.message);
        res.status(500).json({ error: error.message || 'Failed to update account' });
    }
};

export const deleteAccount = async (req: Request, res: Response): Promise<void> => {
    try {
        const { id } = req.params;

        if (!id) {
            res.status(400).json({ error: 'User ID is required' });
            return;
        }

        await userService.deleteUser(id);
        res.status(200).json({ message: 'User deleted successfully' });
    } catch (error: any) {
        console.error('Delete account error:', error.message);
        res.status(500).json({ error: error.message || 'Failed to delete account' });
    }
};
