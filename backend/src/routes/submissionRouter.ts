import express from "express";
import * as submissionController from "../controllers/submissionController.js";

const router = express.Router();

router.put("/:id/status", submissionController.updateStatus);
router.post("/", submissionController.submitData);
router.get("/", submissionController.getAllSubmissions);
router.get("/pending", submissionController.getPendingSubmissions);
router.get("/batch/:batchId", submissionController.getBatchSubmissions);
router.get("/:id", submissionController.getSubmissions);

export default router;
