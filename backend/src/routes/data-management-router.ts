import express from "express";
let router = express.Router();
import dataManagementServices from "../services/data-management-services.js";

router.get("/summary", async (req, res) => {
    const { year } = req.query;
    console.log(`GET /data-management/summary - Fetching summary for year: ${year}`);
    try {
        const summary = await dataManagementServices.getSummaryByYear(year as string || new Date().getFullYear().toString());
        res.json(summary);
    } catch (error) {
        console.error("Error in GET /data-management/summary:", error);
        res.status(500).json({ message: "Error fetching summary", error });
    }
});

router.get("/", async (req, res) => {
    const page = parseInt(req.query.page as string);
    const pageSize = parseInt(req.query.pageSize as string);
    const filters = req.query.filters ? JSON.parse(req.query.filters as string) : undefined;
    
    console.log(`GET /data-management/ - Fetching approved data ${!isNaN(page) ? '(Page: ' + page + ')' : 'all'} with filters: ${JSON.stringify(filters)}`);
    try {
        const result = await dataManagementServices.getAllData(
            !isNaN(page) ? page : undefined,
            !isNaN(pageSize) ? pageSize : undefined,
            filters
        );
        res.json(result);
    } catch (error) {
        console.error("Error in GET /data-management/:", error);
        res.status(500).json({ message: "Error fetching data", error });
    }
});

router.post("/", async (req, res) => {
    const performedBy = req.headers['x-user-email'] as string || 'System';
    console.log("POST /data-management/ - Adding new data", req.body);
    console.log("POST /data-management/ - Submitted By", performedBy);
    try {
        const newData = await dataManagementServices.addData(req.body, performedBy);
        res.status(201).json(newData);
    } catch (error) {
        console.error("Error in POST /data-management/:", error);
        res.status(500).json({ message: "Error adding data", error });
    }
});

router.put("/:id", async (req, res) => {
    const performedBy = req.headers['x-user-email'] as string || 'System';
    console.log(`PUT /data-management/${req.params.id} - Updating data`, req.body);
    try {
        const updated = await dataManagementServices.updateData(req.params.id, req.body, performedBy);
        if (updated) {
            res.json(updated);
        } else {
            console.warn(`PUT /data-management/${req.params.id} - Data not found`);
            res.status(404).json({ message: "Data not found" });
        }
    } catch (error) {
        console.error(`Error in PUT /data-management/${req.params.id}:`, error);
        res.status(500).json({ message: "Error updating data", error });
    }
});

router.delete("/", async (req, res) => {
    const performedBy = req.headers['x-user-email'] as string || 'System';
    console.log(`DELETE /data-management/ - Deleting multiple data`, req.body.ids);
    try {
        const { ids } = req.body;
        if (!ids || !Array.isArray(ids)) {
            return res.status(400).json({ message: "Invalid IDs provided" });
        }
        await dataManagementServices.deleteMultipleData(ids, performedBy);
        res.status(204).send();
    } catch (error) {
        console.error(`Error in DELETE /data-management/:`, error);
        res.status(500).json({ message: "Error deleting data", error });
    }
});

router.delete("/:id", async (req, res) => {
    const performedBy = req.headers['x-user-email'] as string || 'System';
    console.log(`DELETE /data-management/${req.params.id} - Deleting data`);
    try {
        await dataManagementServices.deleteData(req.params.id, performedBy);
        res.status(204).send();
    } catch (error) {
        console.error(`Error in DELETE /data-management/${req.params.id}:`, error);
        res.status(500).json({ message: "Error deleting data", error });
    }
});

export default router;