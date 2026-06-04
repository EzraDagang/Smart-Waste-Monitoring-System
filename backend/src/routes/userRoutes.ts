import { Router } from 'express';
import * as userController from '../controllers/userController.js';
import { isAdmin } from '../middleware/authMiddleware.js';

const router = Router();

// Only super_admin can provision new accounts
router.post('/provision', isAdmin, userController.provisionAccount);

export default router;
