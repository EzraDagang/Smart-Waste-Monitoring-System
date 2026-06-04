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
