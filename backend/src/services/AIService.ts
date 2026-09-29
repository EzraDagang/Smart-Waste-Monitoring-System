import { supabaseAdmin } from "../config/supabase.js";
import {LogLevels, logService} from "../utils/logger.js";
import {ApplicationError} from "../utils/applicationError.js";
const AI_SERVICE_API_BASE_URL = process.env.AI_SERVICE_API_BASE_URL + "/anomaly-detection"
const SCRIPT_NAME = 'AIService';

export class AIService {

    private async handleResponseError(response: Response, defaultMsg: string): Promise<never>{
        let errorMessage = defaultMsg;

        try {
            const errorData = await response.json();
            if (errorData?.message) {
                errorMessage = errorData.message;
            }
        } catch {
            // Parsing JSON failed (e.g., HTML response from server error)
            errorMessage = `${defaultMsg} (Status: ${response.status})`;
        }

        throw new Error(errorMessage);
    };

    async trainAnomalyDetectionModel() {
        const METHOD_NAME = 'trainAnomalyDetectionModel';
        const url = AI_SERVICE_API_BASE_URL + "/train";

        logService(SCRIPT_NAME, METHOD_NAME, LogLevels.INFO, "Initiating model retraining pipeline...");

        // Fetch latest 3000 data from DB
        let { data: wasteData, error } = await supabaseAdmin
            .from('waste_submissions')
            .select('*', { count: 'exact' })
            .eq('status', 'Approved')
            .order('date', { ascending: false })
            .limit(3000);

        if (error || !wasteData) {
            logService(SCRIPT_NAME, METHOD_NAME, LogLevels.ERROR, "Failed to fetch approved waste data from Supabase", { error });
            throw new Error("Failed to fetch waste data to train anomaly detection model");
        }

        logService(SCRIPT_NAME, METHOD_NAME, LogLevels.INFO, `Fetched records for training. Sanitizing dataset...`, { count: wasteData.length });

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

        logService(SCRIPT_NAME, METHOD_NAME, LogLevels.INFO, `Sending payload to AI service...`, { endpoint: url, records: formattedData.length });

        try {
            const response = await fetch(url, {
                method: "POST",
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(formattedData)
            });

            if (!response.ok) {
                const appError = await ApplicationError.fromExternalResponse(response, "Unexpected error occurred when queueing task to train anomaly detection ai");
                logService(SCRIPT_NAME, METHOD_NAME, LogLevels.WARN, `AI service returned error: ${appError.message}`);
                throw appError;
            }

            const result = await response.json();
            logService(SCRIPT_NAME, METHOD_NAME, LogLevels.INFO, "Model retraining task queued successfully", { result });
            return result;

        } catch (err: any) {
            const appError = ApplicationError.fromCaughtError(err, "Unexpected error occurred when queueing task to train anomaly detection ai")
            logService(SCRIPT_NAME, METHOD_NAME, LogLevels.ERROR, `Error when queueing task to train anomaly detection ai: ${appError.message}`);
            throw appError;
        }
    }


    async analyzeData(data: any) {
        const METHOD_NAME = 'analyzeData';
        const url = AI_SERVICE_API_BASE_URL + "/analyze";

        logService(SCRIPT_NAME, METHOD_NAME, LogLevels.INFO, "Sending data to AI service for anomaly evaluation", { payload: data });

        try {
            const response = await fetch(url, {
                method: "POST",
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(data)
            });

            if (!response.ok) {
                const appError = await ApplicationError.fromExternalResponse(response, "Unexpected error occurred when queueing task to analyzing new data");
                logService(SCRIPT_NAME, METHOD_NAME, LogLevels.ERROR, `AI service analyze endpoint returned error: ${appError.message}`);
                throw appError;
            }

            const result = await response.json();
            logService(SCRIPT_NAME, METHOD_NAME, LogLevels.INFO, "Data analysis complete", { result });
            return result;

        } catch (err: any) {
            const appError = ApplicationError.fromCaughtError(err, "Unexpected error occurred when queueing task to train anomaly detection ai")
            logService(SCRIPT_NAME, METHOD_NAME, LogLevels.ERROR, `Anomaly evaluation failed: ${appError.message}`);
            throw err;
        }
    }
}

export default new AIService();
