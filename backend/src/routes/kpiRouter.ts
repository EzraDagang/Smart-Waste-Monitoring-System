import { Router } from 'express';
import * as kpiController from '../controllers/kpiController.js';
import { isStaff } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/', kpiController.getKpiTargets);
router.post('/', isStaff, kpiController.createKpiTarget);
router.put('/:id', isStaff, kpiController.updateKpiTarget);
router.patch('/:id/archive', isStaff, kpiController.setKpiTargetArchived);
router.delete('/:id', isStaff, kpiController.deleteKpiTarget);

export default router;
