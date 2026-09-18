import express from "express";
import * as dataManagementController from "../controllers/dataManagementController.js";
import {isAdmin, isStaff} from "../middleware/authMiddleware.js";

const router = express.Router();

// Data Management Routes
router.get('/summary', dataManagementController.getSummary);
router.get('/', dataManagementController.getAllData);
router.post('/', isStaff, dataManagementController.addData);
router.post('/column', isAdmin, dataManagementController.addColumn)
//TODO: enable admin checking
router.post('/column', isAdmin, dataManagementController.addColumn)
router.put('/:id', isAdmin, dataManagementController.updateData);
router.delete('/', isAdmin, dataManagementController.deleteMultipleData);
router.delete('/column', isAdmin, dataManagementController.dropColumn)
//TODO: enable admin checking
// router.delete('/column', isAdmin, dataManagementController.dropColumn)
router.delete('/:id', isAdmin, dataManagementController.deleteData);

export default router;