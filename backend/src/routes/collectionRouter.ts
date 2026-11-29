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

router.get('/', authenticate, controller.getAll);
router.get('/mine', authenticate, controller.mine);
router.get('/assignable-users', isAdmin, controller.searchAssignableUsers);
router.get('/assignments', isAdmin, controller.getAllAssignments);
router.get('/:id/assignments', isAdmin, controller.getAssignments);
router.post('/:id/assignments', isAdmin, controller.assignUser);
router.delete('/:id/assignments/:userId', isAdmin, controller.unassignUser);
router.post('/', isAdmin, controller.create);
router.patch('/:id', isAdmin, controller.updateData);
router.delete('/:id', isAdmin, controller.remove);
router.patch('/:id/level',isStaff, controller.updateLevel);
router.patch('/:id/collected', authenticate, controller.markCollected);

export default router;
