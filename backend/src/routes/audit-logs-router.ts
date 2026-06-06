import express from "express";
const router = express.Router();
import auditServices from "../services/audit-service.js";

router.get("/", async (req, res) => {
    try {
        const page = req.query.page ? parseInt(req.query.page as string) : undefined;
        const pageSize = req.query.pageSize ? parseInt(req.query.pageSize as string) : undefined;
        const filters = req.query.filters ? JSON.parse(req.query.filters as string) : undefined;
        
        const logs = await auditServices.getLogs(page, pageSize, filters);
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

router.post("/restore", async (req, res) => {
    try {
        const { ids, logId, performedBy } = req.body;
        const restoredData = await auditServices.restoreRecords(ids, logId, performedBy);
        res.status(200).json({ message: 'Records restored successfully', data: restoredData });
    } catch (error) {
        console.error("Error in POST /api/audit/restore", error);
        res.status(500).json({ error: 'Failed to restore records', details: error });
    }
});

export default router;
