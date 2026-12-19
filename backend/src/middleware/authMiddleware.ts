import type { Request, Response, NextFunction } from 'express';
import { supabaseClient } from '../config/databaseConnection.js';

export const isAdmin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader) {
            res.status(401).json({ error: 'No authorization header provided' });
            return;
        }

        const token = authHeader.split(' ')[1];
        const { data: { user }, error } = await supabaseClient.auth.getUser(token);

        if (error || !user) {
            res.status(401).json({ error: 'Invalid or expired token' });
            return;
        }

        // Fetch role from user_roles table
        const { data, error: roleError } = await supabaseClient
            .from('user_roles')
            .select('role')
            .eq('id', user.id)
            .single();

        if (roleError || !data || data.role !== 'super_admin') {
            res.status(403).json({ error: 'Forbidden: Super Admin access required' });
            return;
        }

        // Pass user info to the next middleware/controller
        (req as any).user = user;
        next();
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
};

export const isStaff = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader) {
            res.status(401).json({ error: 'No authorization header provided' });
            return;
        }

        const token = authHeader.split(' ')[1];
        const { data: { user }, error } = await supabaseClient.auth.getUser(token);

        if (error || !user) {
            res.status(401).json({ error: 'Invalid or expired token' });
            return;
        }

        const { data, error: roleError } = await supabaseClient
            .from('user_roles')
            .select('role')
            .eq('id', user.id)
            .single();

        if (roleError || !data || !['admin', 'super_admin'].includes(data.role)) {
            res.status(403).json({ error: 'Forbidden: Staff access required' });
            return;
        }

        req.user = user;
        req.staffRole = data.role;
        next();
    } catch {
        res.status(500).json({ error: 'Staff authentication unavailable.' });
    }
};
