import { supabaseClient } from "../config/databaseConnection.js";
import {LogLevels, logService} from "../utils/logger.js";
import {ApplicationError} from "../utils/applicationError.js";
import type {AnalyzationResult} from "../types/ai.js";
const AI_SERVICE_API_BASE_URL = "http://127.0.0.1:8000/api"
const AI_REQUEST_TIMEOUT_MS = 30_000;

class AIService {

    private async handleResponseError(response: Response, defaultMsg: string): Promise<never>{
        let errorMessage = defaultMsg;

        const errorData = await response.json();
        if (errorData?.message) {
            errorMessage = errorData.message;
        }

        throw new Error(errorMessage);
    };

    async trainAnomalyDetectionModel() {
        const url = AI_SERVICE_API_BASE_URL + "/anomaly-detection/train";

        logService('AIService', 'trainAnomalyDetectionModel', LogLevels.INFO, "Initiating model retraining pipeline...");

        // Fetch latest 3000 data from DB
        let { data: wasteData, error } = await supabaseClient
            .from('waste_submissions')
            .select('*', { count: 'exact' })
            .eq('status', 'Approved')
            .order('date', { ascending: false })
            .limit(3000);

        if (error || !wasteData) {
            logService('AIService', 'trainAnomalyDetectionModel', LogLevels.ERROR, "Failed to fetch approved waste data from Supabase", { error });
            throw new Error("Failed to fetch waste data to train anomaly detection model");
        }

        logService('AIService', 'trainAnomalyDetectionModel', LogLevels.DEBUG, `Fetched records for training. Sanitizing dataset...`, { count: wasteData.length });

        // Map records to contain ONLY the specific columns allowed for model training
        const formattedData = wasteData.map((row) => ({
            wet_waste_mix: row.wet_waste_mix ?? 0,
            dry_waste_landscape: row.dry_waste_landscape ?? 0,
            food_waste_compost_open_air: row.food_waste_compost_open_air ?? 0,
            food_waste_anaerobic_digestion: row.food_waste_anaerobic_digestion ?? 0,
            green_waste_compost_open_air: row.green_waste_compost_open_air ?? 0,
            textile_waste_recycled_reused: row.textile_waste_recycled_reused ?? 0,
            waste_separated_collected: row.waste_separated_collected ?? 0,
            used_cooking_oil: row.used_cooking_oil ?? 0,
            aerobic_composting: row.aerobic_composting ?? 0,
            anaerobic_composting: row.anaerobic_composting ?? 0,
            waste_composted: row.waste_composted ?? 0,
            waste_to_landfill: row.waste_to_landfill ?? 0,
            main_collection_area: row.main_collection_area ?? "",
            date: row.date
        }));

        logService('AIService', 'trainAnomalyDetectionModel', LogLevels.DEBUG, `Sending payload to AI service...`, { endpoint: url, records: formattedData.length });

        try {
            const response = await fetch(url, {
                method: "POST",
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(formattedData),
                signal: AbortSignal.timeout(AI_REQUEST_TIMEOUT_MS)
            });

            if (!response.ok) {
                const appError = await ApplicationError.fromExternalResponse(response, "Unexpected error occurred when queueing task to train anomaly detection ai");
                logService('AIService', 'trainAnomalyDetectionModel', LogLevels.WARN, `AI service returned error: ${appError.message}`);
                throw appError;
            }

            const result = await response.json();
            if (!result || typeof result !== 'object' || Array.isArray(result) ||
                (result.status !== 'queued' && typeof result.task_id !== 'string')) {
                throw new ApplicationError('UPSTREAM_ERROR', 'Invalid training response from AI service', 502);
            }
            logService('AIService', 'trainAnomalyDetectionModel', LogLevels.INFO, "Model retraining task queued successfully", { result });
            return result;

        } catch (err: any) {
            const appError = ApplicationError.fromCaughtError(err, "Unexpected error occurred when queueing task to train anomaly detection ai")
            logService('AIService', 'trainAnomalyDetectionModel', LogLevels.ERROR, `Error when queueing task to train anomaly detection ai: ${appError.message}`);
            throw appError;
        }
    }


    async analyzeData(data: any): Promise<AnalyzationResult[]> {
        const url = AI_SERVICE_API_BASE_URL + "/anomaly-detection/analyze";

        logService('AIService', 'analyzeData', LogLevels.DEBUG, "Sending data to AI service for anomaly evaluation", { payload: data });

        try {
            const response = await fetch(url, {
                method: "POST",
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data),
                signal: AbortSignal.timeout(AI_REQUEST_TIMEOUT_MS)
            });

            if (!response.ok) {
                const appError = await ApplicationError.fromExternalResponse(response, "Unexpected error occurred when queueing task to analyzing new data");
                logService('AIService', 'analyzeData', LogLevels.ERROR, `AI service analyze endpoint returned error: ${appError.message}`);
                throw appError;
            }

            const result: unknown = await response.json();
            if (!Array.isArray(result) || !result.every(item =>
                item !== null && typeof item === 'object' &&
                (typeof item.id === 'string' || typeof item.id === 'number') &&
                typeof item.is_anomaly === 'boolean' && Array.isArray(item.anomalies) &&
                item.anomalies.every((anomaly: unknown) =>
                    anomaly !== null && typeof anomaly === 'object' &&
                    'reason' in anomaly && typeof anomaly.reason === 'string' &&
                    'column' in anomaly && (anomaly.column === null || typeof anomaly.column === 'string'))
            )) {
                throw new ApplicationError('UPSTREAM_ERROR', 'Invalid analysis response from AI service', 502);
            }
            logService('AIService', 'analyzeData', LogLevels.INFO, "Data analysis complete", { result });
            return result as AnalyzationResult[];

        } catch (err: any) {
            const appError = ApplicationError.fromCaughtError(err, "Unexpected error occurred when queueing task to train anomaly detection ai")
            logService('AIService', 'analyzeData', LogLevels.ERROR, `Anomaly evaluation failed: ${appError.message}`);
            throw appError;
        }
    }
}

export default new AIService();
