import { Router } from 'express';
import type { Request, Response, NextFunction } from 'express';
import { isAdmin, isStaff } from '../middleware/authMiddleware.js';
import { supabaseClient } from '../config/databaseConnection.js';
import { ApplicationError } from '../utils/applicationError.js';
import * as controller from '../controllers/collectionController.js';

const router = Router();

const authenticate = async (req: Request, _res: Response, next: NextFunction) => {
    try {
        const token = /^Bearer (\S+)$/i.exec(req.headers.authorization ?? '')?.[1];
        if (!token) throw new ApplicationError('UNAUTHORIZED', 'Authentication required.', 401);
        const { data: { user }, error } = await supabaseClient.auth.getUser(token);
        if (error || !user) throw new ApplicationError('UNAUTHORIZED', 'Invalid or expired token.', 401);
        req.user = user;
        next();
    } catch (error) { next(error); }
};

router.get('/', isStaff, controller.getAll);
router.get('/mine', authenticate, controller.mine);
router.post('/', isAdmin, controller.create);
router.patch('/:id', isAdmin, controller.updateData);
router.delete('/:id', isStaff, controller.remove);
router.patch('/:id/level',isStaff, controller.updateLevel);
router.patch('/:id/collected', isStaff, controller.markCollected);

export default router;
