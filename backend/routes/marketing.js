import express from "express";
import MarketingCampaign from "../models/MarketingCampaign.js";
import { authMiddleware, roleMiddleware } from "../middleware/auth.js";
import NotificationService from "../services/notificationService.js";

const router = express.Router();

// Get all campaigns (Agent/Admin)
router.get("/", authMiddleware, roleMiddleware(["agent", "admin"]), async (req, res) => {
    try {
        const query = req.user.role === "admin" ? {} : { createdBy: req.user._id };
        const campaigns = await MarketingCampaign.find(query).sort({ createdAt: -1 });
        res.json({ success: true, campaigns });
    } catch (error) {
        res.status(500).json({ message: "Failed to fetch campaigns", error: error.message });
    }
});

// Create new campaign
router.post("/", authMiddleware, roleMiddleware(["agent", "admin"]), async (req, res) => {
    try {
        const campaign = new MarketingCampaign({
            ...req.body,
            createdBy: req.user._id
        });
        await campaign.save();
        res.status(201).json({ success: true, campaign });
    } catch (error) {
        res.status(500).json({ message: "Failed to create campaign", error: error.message });
    }
});

// Get campaign stats
router.get("/:id/stats", authMiddleware, roleMiddleware(["agent", "admin"]), async (req, res) => {
    try {
        const campaign = await MarketingCampaign.findById(req.params.id);
        if (!campaign) return res.status(404).json({ message: "Campaign not found" });
        res.json({ success: true, performance: campaign.performance });
    } catch (error) {
        res.status(500).json({ message: "Failed to fetch campaign stats", error: error.message });
    }
});

// Update campaign status
router.patch("/:id/status", authMiddleware, roleMiddleware(["agent", "admin"]), async (req, res) => {
    try {
        const { status } = req.body;
        const campaign = await MarketingCampaign.findByIdAndUpdate(req.params.id, { status }, { new: true });
        res.json({ success: true, campaign });
    } catch (error) {
        res.status(500).json({ message: "Failed to update campaign", error: error.message });
    }
});

// Update full campaign
router.patch("/:id", authMiddleware, roleMiddleware(["agent", "admin"]), async (req, res) => {
    try {
        const campaign = await MarketingCampaign.findByIdAndUpdate(req.params.id, req.body, { new: true });
        if (!campaign) return res.status(404).json({ message: "Campaign not found" });
        res.json({ success: true, campaign });
    } catch (error) {
        res.status(500).json({ message: "Failed to update campaign", error: error.message });
    }
});

export default router;
