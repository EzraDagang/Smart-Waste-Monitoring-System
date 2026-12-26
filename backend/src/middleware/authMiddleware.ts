import type { Request, Response, NextFunction } from 'express';
import { supabaseClient } from '../config/databaseConnection.js';
import { ApplicationError } from '../utils/applicationError.js';
import { LogLevels, logService } from '../utils/logger.js';

const allowRoles = (roles: string[], forbiddenMessage = 'Permission error occurred.') =>
    async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader) {
            throw new ApplicationError('UNAUTHORIZED', 'No authorization header provided', 401);
        }

        const token = authHeader.split(' ')[1];
        const { data: { user }, error } = await supabaseClient.auth.getUser(token);
        if (error || !user) {
            throw new ApplicationError('UNAUTHORIZED', 'Invalid or expired token', 401);
        }

        const { data, error: roleError } = await supabaseClient
            .from('user_roles')
            .select('role')
            .eq('id', user.id)
            .single();

        if (roleError || !data || !roles.includes(data.role)) {
            logService('AuthMiddleware', 'allowRoles', LogLevels.ERROR, `Permission denied for user ${user.id}`);
            throw new ApplicationError('PERMISSION_ERROR', forbiddenMessage, 403);
        }

        req.user = user;
        req.userRole = data.role;
        next();
    } catch (error) {
        next(error);
    }
};

export const isPTJ = allowRoles(['ptj', 'super_admin'], "Forbidden: PTJ access required");
export const isTruckDriver = allowRoles(['truck_driver', 'super_admin'], "Forbidden: Truck Driver access required");
export const isAdmin = allowRoles(['super_admin'], 'Forbidden: UMZWC Super Admin access required');
export const isStaff = allowRoles(['admin', 'super_admin'], 'Forbidden: Staff access required');
