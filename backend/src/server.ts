import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { setupCleanupCron } from "./config/cleanupCron.js";
import { setupTrainModelCron, runInitialTraining } from "./config/trainModelCron.js";
import userRoutes from "./routes/userRoutes.js";

import submissionRouter from "./routes/submissionRouter.js";
import dataManagementRouter from "./routes/dataManagementRouter.js";
import auditRouter from "./routes/auditRouter.js";
import configRouter from "./routes/configRouter.js";
import AIRouter from "./routes/AIRouter.js";
import aiAssistantRouter from "./routes/aiAssistantRouter.js";
import submissionAnomalyRouter from "./routes/submissionAnomalyRouter.js";
import kpiRouter from "./routes/kpiRouter.js";
import collectionRouter from "./routes/collectionRouter.js";
import reportRouter from "./routes/reportRouter.js";
import {supabaseClient} from "./config/databaseConnection.js";
import {requestLogger} from "./middleware/requestLogger.js";
import {errorHandler} from "./middleware/errorHandler.js";
import RemoteConfigService from "./services/remoteConfigService.js";
import { LogLevels, logService } from "./utils/logger.js";
import {realtimeService} from "./services/realtime/realTimeService.js";
dotenv.config();

supabaseClient.rpc("check_system_role").then(({ data, error }) => {
    if (error) {
        logService("server", "checkSystemRole", LogLevels.ERROR, "RPC Error", error);
    } else {
        logService("server", "checkSystemRole", LogLevels.INFO, "Current active system role", data);
    }
});

// Initialize Cron Jobs
setupCleanupCron();
setupTrainModelCron();

runInitialTraining();

//Setup Remote Config
await RemoteConfigService.init()

const app = express();
const PORT = process.env.PORT || 5000;

realtimeService.init()
app.use(cors({exposedHeaders: ['Content-Disposition']}));
app.use(requestLogger)
app.use('/api/reports', reportRouter);
// The assistant handles JSON locally so malformed bodies also receive safe, typed errors.
app.use('/api/ai-assistant', aiAssistantRouter);
app.use(express.json());
app.use( "/api/submissions/",submissionRouter);
app.use( "/api/data-management/", dataManagementRouter);
app.use( "/api/audit/", auditRouter);
app.use( "/api/config/", configRouter);
app.use( "/api/ai-service", AIRouter);
app.use("/api/submission-anomalies", submissionAnomalyRouter);
app.use("/api/kpi-targets", kpiRouter);
app.use('/api/collection-points', collectionRouter);
app.use(errorHandler);

// Routes
app.use("/api/users", userRoutes);

app.get("/", (req, res) => {
    res.send("Backend running yeahhh.");
});



app.listen(PORT, () => {
    logService("server", "listen", LogLevels.INFO, `server running on port: ${PORT}`);
});
