import type {Request, Response, NextFunction} from "express";
import AIService from "../services/AIService.js";

export const trainAnomalyDetectionModel = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const result = await AIService.trainAnomalyDetectionModel();
        res.status(200).json({
            success: true,
            message: "Model training task queued successfully.",
            data: result
        });
    } catch (error: any) {
        next(error);
    }
};

//Hyeee
