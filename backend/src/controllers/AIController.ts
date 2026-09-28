import type {Request, Response} from "express";
import AIService from "../services/AIService.js";
import {logController, LogLevels} from "../utils/logger.js";
import getFriendlyErrorMessage from "../utils/apiError.js";

export const trainAnomalyDetectionModel = async (req: Request, res: Response) => {
    const startTime = performance.now();
    const performedBy = req.user?.email || 'System';

    logController(req, res, LogLevels.INFO, `Queuing anomaly detection model training by ${performedBy}`);

    try {
        const result = await AIService.trainAnomalyDetectionModel();
        const durationMs = Math.round(performance.now() - startTime);

        res.status(200).json({
            success: true,
            message: "Model training task queued successfully.",
            data: result
        });
        logController(req, res, LogLevels.INFO, "Anomaly detection model training task queued successfully", durationMs);
    } catch (error: any) {
        const durationMs = Math.round(performance.now() - startTime);
        const userMessage = getFriendlyErrorMessage(error, "Failed to train anomaly detection model.");

        res.status(500).json({ success: false, message: userMessage });
        logController(req, res, LogLevels.ERROR, `Training model failed: ${error.message || error}`, durationMs);
    }
};
