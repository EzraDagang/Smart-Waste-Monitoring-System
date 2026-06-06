// GET endpoint to fetch submission details by ID
import express from "express";
let router = express.Router()
import submissionServices from "../services/submission-services.js"

router.put("/:id/status", async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body;
        const performedBy = req.headers['x-user-email'] as string || 'System';
        const result = await submissionServices.updateStatus(id, status, performedBy);
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: "Failed to update submission status" });
    }
});

router.post("/", async (req, res) => {
    try {
        const submissionData = req.body;
        const performedBy = req.headers['x-user-email'] as string || 'System';
        const result = await submissionServices.submitData(submissionData, performedBy);
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: "Failed to submit data" });
    }
});

router.get("/", async (req, res) => {
    const { submitted_by } = req.query;
    const submissions = await submissionServices.getAllSubmissions(submitted_by as string);
    res.json(submissions);
});

router.get("/pending", async (req, res) => {
    const submissions = await submissionServices.getPendingSubmissions();
    res.json(submissions);
});

router.get("/batch/:batchId", async (req, res) => {
    try {
        const { batchId } = req.params;
        const submissions = await submissionServices.getBatchSubmissions(batchId);
        res.json(submissions);
    } catch (error) {
        res.status(500).json({ error: "Failed to fetch batch submissions" });
    }
});

router.get("/:id", async (req, res) => {
    const { id } = req.params;
    const submission = await submissionServices.getSubmissions(id)
    console.log("return: " + JSON.stringify(submission))
    res.json(submission);
});

export default router;