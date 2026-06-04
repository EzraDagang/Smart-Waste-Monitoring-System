import express from "express";
let router = express.Router();
import dataManagementServices from "../services/data-management-services.js";

router.get("/", (req, res) => {
    res.json(dataManagementServices.getAllData());
});

router.post("/", (req, res) => {
    const newData = dataManagementServices.addData(req.body);
    res.status(201).json(newData);
});

router.put("/:id", (req, res) => {
    const updated = dataManagementServices.updateData(req.params.id, req.body);
    if (updated) {
        res.json(updated);
    } else {
        res.status(404).json({ message: "Data not found" });
    }
});

router.delete("/:id", (req, res) => {
    dataManagementServices.deleteData(req.params.id);
    res.status(204).send();
});

export default router;