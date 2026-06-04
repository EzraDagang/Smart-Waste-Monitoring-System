// src/controllers/userController.ts
import type {Request, Response} from 'express';
import {supabaseAdmin} from '../config/supabase.js';

export const provisionAccount = async (req: Request, res: Response): Promise<void> => {
    try {
        // 1. Security Check: Ensure the requester is validated as a 'super_admin' via middleware

        const {email, password, role} = req.body;

        // Validate incoming payload
        if (!email || !password || !role) {
            res.status(400).json({error: 'Email, password, and role are required'});
            return;
        }

        // 2. Create the user in Supabase Auth via the Admin API
        const {data: authData, error: authError} = await supabaseAdmin.auth.admin.createUser({
            email: email,
            password: password,
            email_confirm: true // Auto-confirms email so the user can log in immediately offline
        });

        if (authError) throw authError;

        const newUserId = authData.user.id;

        // 3. Map the newly generated Auth UUID to their designated application role
        const {error: dbError} = await supabaseAdmin
            .from('user_roles')
            .insert([
                {id: newUserId, email: email, role: role}
            ]);

        // 4. Transaction Safety Rollback: If assigning the role fails in your public schema,
        // remove the auth user immediately to eliminate orphaned credentials.
        if (dbError) {
            await supabaseAdmin.auth.admin.deleteUser(newUserId);
            throw dbError;
        }

        // Return clean response (Never send the password back)
        res.status(201).json({
            message: 'User provisioned successfully using modern credentials',
            user: {id: newUserId, email, role}
        });

    } catch (error: any) {
        console.error('Provisioning exception occurred:', error.message);
        res.status(500).json({error: error.message || 'Internal server error'});
    }
};