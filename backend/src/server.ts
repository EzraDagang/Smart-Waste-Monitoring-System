import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { setupCleanupCron } from "./cleanup-cron.js";
import userRoutes from "./routes/userRoutes.js";

import submissionRouter from "./routes/submission-router.js";
import dataManagementRouter from "./routes/data-management-router.js";
import auditRouter from "./routes/audit-logs-router.js";
import configRouter from "./routes/config-router.js";
dotenv.config();

// Initialize Cron Jobs
setupCleanupCron();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());
app.use( "/api/submissions/",submissionRouter);
app.use( "/api/data-management/", dataManagementRouter);
app.use( "/api/audit/", auditRouter);
app.use( "/api/config/", configRouter);

// Routes
app.use("/api/users", userRoutes);

app.get("/", (req, res) => {
    res.send("Backend running yeahhh.");
});



app.listen(PORT, () => {
    console.log(`server running on port: ${PORT}`);
});
