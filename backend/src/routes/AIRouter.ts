import express from "express";
import * as AIController from "../controllers/AIController.js";
import {isAdmin} from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/anomaly-detection/train", AIController.trainAnomalyDetectionModel);

export default router;