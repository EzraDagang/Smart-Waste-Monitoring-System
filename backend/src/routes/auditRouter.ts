import express from "express";
import * as auditController from "../controllers/auditController.js";
import {isAdmin} from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/", isAdmin, auditController.getLogs);
router.post( "/restore", isAdmin, auditController.restoreRecords);
router.post("/restore-column", isAdmin, auditController.restoreColumn); // New route

export default router;