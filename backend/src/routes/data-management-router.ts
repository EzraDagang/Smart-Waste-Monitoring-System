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
    console.log("GET /data-management/ - Fetching all approved data");
    try {
        const data = await dataManagementServices.getAllData();
        res.json(data);
    } catch (error) {
        console.error("Error in GET /data-management/:", error);
        res.status(500).json({ message: "Error fetching data", error });
    }
});

router.post("/", async (req, res) => {
    console.log("POST /data-management/ - Adding new data", req.body);
    try {
        const newData = await dataManagementServices.addData(req.body);
        res.status(201).json(newData);
    } catch (error) {
        console.error("Error in POST /data-management/:", error);
        res.status(500).json({ message: "Error adding data", error });
    }
});

router.put("/:id", async (req, res) => {
    console.log(`PUT /data-management/${req.params.id} - Updating data`, req.body);
    try {
        const updated = await dataManagementServices.updateData(req.params.id, req.body);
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
    console.log(`DELETE /data-management/ - Deleting multiple data`, req.body.ids);
    try {
        const { ids } = req.body;
        if (!ids || !Array.isArray(ids)) {
            return res.status(400).json({ message: "Invalid IDs provided" });
        }
        await dataManagementServices.deleteMultipleData(ids);
        res.status(204).send();
    } catch (error) {
        console.error(`Error in DELETE /data-management/:`, error);
        res.status(500).json({ message: "Error deleting data", error });
    }
});

router.delete("/:id", async (req, res) => {
    console.log(`DELETE /data-management/${req.params.id} - Deleting data`);
    try {
        await dataManagementServices.deleteData(req.params.id);
        res.status(204).send();
    } catch (error) {
        console.error(`Error in DELETE /data-management/${req.params.id}:`, error);
        res.status(500).json({ message: "Error deleting data", error });
    }
});

export default router;