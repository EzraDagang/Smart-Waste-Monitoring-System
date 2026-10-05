import express from "express";
import * as submissionAnomalyController from "../controllers/submissionAnomalyController.js";
import { isStaff } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get('/', isStaff, submissionAnomalyController.getAllAnomalies);
router.get('/submission/:submissionId', isStaff, submissionAnomalyController.getAnomaliesBySubmissionId);
router.put('/:id', isStaff, submissionAnomalyController.updateAnomaly);

export default router;
