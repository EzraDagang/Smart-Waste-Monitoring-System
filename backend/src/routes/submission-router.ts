// GET endpoint to fetch submission details by ID
import express from "express";
let router = express.Router()
import submissionServices from "../services/submission-services.js"

router.get("/", (req, res) => {
    const submissions = submissionServices.getAllSubmissions();
    res.json(submissions);
});

router.get("/:id", (req, res) => {
    const { id } = req.params;
    // Mock data based on the structure provided by the user
    const submission = submissionServices.getSubmissions(id)
    res.json(submission);
});

export default router;