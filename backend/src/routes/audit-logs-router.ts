import express from "express";
const router = express.Router();
import auditServices from "../services/audit-service.js";

router.get("/", async (req, res) => {
    try {
        const logs = await auditServices.getLogs();
        res.status(200).json(logs);
    } catch (error) {
        console.error("Error in GET /api/audit/", error);
        res.status(500).json({ error: 'Failed to fetch logs', details: error });
    }
});

router.post("/add-column", async (req, res) => {
    try {
        const { columnName, columnType, performedBy } = req.body;
        await auditServices.addColumn(columnName, columnType, performedBy);
        res.status(200).json({ message: 'Column added and logged successfully' });
    } catch (error) {
        console.error("Error in POST /api/audit/add-column", error);
        res.status(500).json({ error: 'Failed to add column or log action', details: error });
    }
});

router.post("/drop-column", async (req, res) => {
    try {
        const { columnName, performedBy } = req.body;
        await auditServices.dropColumn(columnName, performedBy);
        res.status(200).json({ message: 'Column dropped and logged successfully' });
    } catch (error) {
        console.error("Error in POST /api/audit/drop-column", error);
        res.status(500).json({ error: 'Failed to drop column or log action', details: error });
    }
});

export default router;
