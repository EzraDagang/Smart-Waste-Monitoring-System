import { Router } from 'express';
import * as configController from '../controllers/configController.js';
import { isAdmin, isStaff } from '../middleware/authMiddleware.js';

const router = Router();

// Specific routes should be defined before parameterized routes (like /:key)
router.get('/column', configController.fetchColumnConfig);
router.post('/form', isAdmin, configController.toggleFormConfig);
router.get('/:key', configController.getConfigByKey);
router.post('/:key', isStaff, configController.updateConfigByKey);
router.get("/stream/columnConfig", configController.streamColumnConfig);

export default router;
