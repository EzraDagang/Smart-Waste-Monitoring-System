import { Router } from 'express';
import { isAdmin, isPTJ, isTruckDriver } from '../middleware/authMiddleware.js';
import * as controller from '../controllers/collectionController.js';

const router = Router();


router.get('/', controller.getAll);
router.get('/stream', isTruckDriver, controller.stream);
router.get('/mine', isPTJ, controller.mine);
router.get('/assignable-users', isAdmin, controller.searchAssignableUsers);
router.get('/assignments', isAdmin, controller.getAllAssignments);
router.get('/:id/assignments', isAdmin, controller.getAssignments);
router.post('/:id/assignments', isAdmin, controller.assignUser);
router.delete('/:id/assignments/:userId', isAdmin, controller.unassignUser);
router.post('/', isAdmin, controller.create);
router.patch('/:id', isAdmin, controller.updateData);
router.patch('/:id/activate', isAdmin, controller.activate);
router.get('/:id/deactivation-kpi-targets', isAdmin, controller.getDeactivationKpiTargets);
router.patch('/:id/deactivate', isAdmin, controller.deactivate);
router.delete('/:id', isAdmin, controller.remove);
router.patch('/:id/level',isPTJ, controller.updateLevel);
router.patch('/:id/collected', isTruckDriver, controller.markCollected);

export default router;
