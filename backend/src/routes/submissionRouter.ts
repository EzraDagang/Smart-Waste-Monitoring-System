import express from "express";
import * as submissionController from "../controllers/submissionController.js";
import {isAdmin, isStaff} from "../middleware/authMiddleware.js";

const router = express.Router();

router.put("/:id/status", isAdmin,submissionController.updateStatus);
router.post("/", isStaff,submissionController.submitData);
router.get("/", isStaff, submissionController.getAllSubmissions);
router.get("/pending", isStaff, submissionController.getPendingSubmissions);
router.get("/batch/:batchId", isStaff, submissionController.getBatchSubmissions);
router.get("/:id", isStaff, submissionController.getSubmissions);

export default router;
