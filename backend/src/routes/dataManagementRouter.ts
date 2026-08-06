import express from "express";
import * as dataManagementController from "../controllers/dataManagementController.js";
import {isAdmin} from "../middleware/authMiddleware.js";

const router = express.Router();

// Data Management Routes
router.get('/summary', dataManagementController.getSummary);
router.get('/', dataManagementController.getAllData);
router.post('/', dataManagementController.addData);
router.post('/column', dataManagementController.addColumn)
//TODO: enable admin checking
// router.post('/column', isAdmin, dataManagementController.addColumn)
router.put('/:id', dataManagementController.updateData);
router.delete('/', dataManagementController.deleteMultipleData);
router.delete('/column', dataManagementController.dropColumn)
//TODO: enable admin checking
// router.delete('/column', isAdmin, dataManagementController.dropColumn)
router.delete('/:id', dataManagementController.deleteData);

export default router;