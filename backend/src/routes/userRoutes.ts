import { Router } from 'express';
import * as userController from '../controllers/userController.js';
import { isAdmin, isStaff } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/ptj-count', isStaff, userController.getPtjCount);

// All routes here are for administrative use
router.get('/', isAdmin, userController.fetchAllAccounts);
router.post('/provision', isAdmin, userController.provisionAccount);
router.put('/:id', isAdmin, userController.updateAccount);
router.delete('/:id', isAdmin, userController.deleteAccount);

export default router;
