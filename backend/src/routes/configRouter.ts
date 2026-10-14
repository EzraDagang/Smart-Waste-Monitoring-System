import { Router } from 'express';
import * as configController from '../controllers/configController.js';
import { isStaff } from '../middleware/authMiddleware.js';

const router = Router();

// Specific routes should be defined before parameterized routes (like /:key)
router.get('/column', configController.fetchColumnConfig);
router.post('/form', configController.toggleFormConfig)
router.get('/:key', configController.getConfigByKey);
router.post('/:key', isStaff, configController.updateConfigByKey);
router.post("/stream/columnConfig", configController.streamColumnConfig);

export default router;