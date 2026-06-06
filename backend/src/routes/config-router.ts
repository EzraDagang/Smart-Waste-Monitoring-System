import express from "express";
let router = express.Router();
import configServices from "../services/config-services.js";
import { isStaff } from "../middleware/authMiddleware.js";

router.get("/:key", async (req, res) => {
    try {
        const { key } = req.params;
        const config = await configServices.getConfig(key);
        console.log("return: " + key);
        res.json(config);
    } catch (error) {
        res.status(500).json({ error: "Failed to fetch config" });
    }
});

router.post("/:key", isStaff, async (req, res) => {
    try {
        const { key } = req.params;
        const { value } = req.body;
        await configServices.updateConfig(key, value);
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: "Failed to update config" });
    }
});

export default router;