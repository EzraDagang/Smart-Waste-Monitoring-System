import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { setupCleanupCron } from "./config/cleanup-cron.js";
import userRoutes from "./routes/userRoutes.js";

import submissionRouter from "./routes/submission-router.js";
import dataManagementRouter from "./routes/dataManagementRouter.js";
import auditRouter from "./routes/auditRouter.js";
import configRouter from "./routes/configRouter.js";
import AIRouter from "./routes/AIRouter.js";
import {supabaseAdmin} from "./config/supabase.js";
import {requestLogger} from "./middleware/requestLogger.js";
import {errorHandler} from "./middleware/errorHandler.js";
import RemoteConfigService from "./services/RemoteConfigService.js";
dotenv.config();

supabaseAdmin.rpc("check_system_role").then(({ data, error }) => {
    if (error) {
        console.error("RPC Error:", error);
    } else {
        console.log("Current active system role:", data);
    }
});

// Initialize Cron Jobs
setupCleanupCron();

//Setup Remote Config
await RemoteConfigService.init()

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());
app.use(requestLogger)
app.use( "/api/submissions/",submissionRouter);
app.use( "/api/data-management/", dataManagementRouter);
app.use( "/api/audit/", auditRouter);
app.use( "/api/config/", configRouter);
app.use( "/api/ai-service", AIRouter);
app.use(errorHandler);

// Routes
app.use("/api/users", userRoutes);

app.get("/", (req, res) => {
    res.send("Backend running yeahhh.");
});



app.listen(PORT, () => {
    console.log(`server running on port: ${PORT}`);
});
