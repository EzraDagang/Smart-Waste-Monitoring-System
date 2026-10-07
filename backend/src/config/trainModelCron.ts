import cron from 'node-cron';
import aiService from '../services/AIService.js';
import { LogLevels, logService } from '../utils/logger.js';

const trainModel = async () => {
    try {
        await aiService.trainAnomalyDetectionModel();
    } catch (err: any) {
        logService("train-model-cron", "trainModel", LogLevels.ERROR, `Anomaly detection model training failed: ${err.message}`);
    }
};

export const runInitialTraining = () => {
    logService("train-model-cron", "runInitialTraining", LogLevels.INFO, "Starting initial anomaly detection model training...");
    trainModel();
};

export const setupTrainModelCron = () => {
    cron.schedule('0 0 * * 1', async () => {
        logService("train-model-cron", "setupTrainModelCron", LogLevels.INFO, "Starting weekly anomaly detection model training...");
        await trainModel();
    });
};
