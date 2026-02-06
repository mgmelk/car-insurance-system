import express from "express";
import Lead from "../models/Lead.js";
import { authMiddleware, roleMiddleware } from "../middleware/auth.js";

const router = express.Router();

// Get all leads (Agent/Admin)
router.get("/", authMiddleware, roleMiddleware(["agent", "admin"]), async (req, res) => {
    try {
        const query = req.user.role === "admin" ? {} : { assignedAgent: req.user._id };
        const leads = await Lead.find(query).sort({ createdAt: -1 });
        res.json({ success: true, leads });
    } catch (error) {
        res.status(500).json({ message: "Failed to fetch leads", error: error.message });
    }
});

// Create new lead
router.post("/", authMiddleware, async (req, res) => {
    try {
        const lead = new Lead(req.body);
        if (req.user.role === "agent") {
            lead.assignedAgent = req.user._id;
        }
        await lead.save();
        res.status(201).json({ success: true, lead });
    } catch (error) {
        console.error("DEBUG: Lead creation failed", error);
        res.status(500).json({ message: "Failed to create lead", error: error.message });
    }
});

// Update lead status
router.patch("/:id/status", authMiddleware, roleMiddleware(["agent", "admin"]), async (req, res) => {
    try {
        const { status } = req.body;
        const lead = await Lead.findByIdAndUpdate(req.params.id, { status, lastInteraction: new Date() }, { new: true });
        res.json({ success: true, lead });
    } catch (error) {
        res.status(500).json({ message: "Failed to update lead", error: error.message });
    }
});

// Update full lead
router.patch("/:id", authMiddleware, roleMiddleware(["agent", "admin"]), async (req, res) => {
    try {
        const lead = await Lead.findByIdAndUpdate(req.params.id, req.body, { new: true });
        if (!lead) return res.status(404).json({ message: "Lead not found" });
        res.json({ success: true, lead });
    } catch (error) {
        res.status(500).json({ message: "Failed to update lead", error: error.message });
    }
});

// Add interaction
router.post("/:id/interactions", authMiddleware, roleMiddleware(["agent", "admin"]), async (req, res) => {
    try {
        const lead = await Lead.findById(req.params.id);
        if (!lead) return res.status(404).json({ message: "Lead not found" });

        lead.interactions.push(req.body);
        lead.lastInteraction = new Date();
        await lead.save();

        res.json({ success: true, lead });
    } catch (error) {
        res.status(500).json({ message: "Failed to add interaction", error: error.message });
    }
});

export default router;
