import express from "express";
import Notification from "../models/Notification.js";
import { authMiddleware, roleMiddleware } from "../middleware/auth.js";

const router = express.Router();

// Get My Notifications
router.get("/", authMiddleware, async (req, res) => {
    try {
        const notifications = await Notification.find({ userId: req.user._id })
            .sort({ createdAt: -1 })
            .limit(50);

        const unreadCount = await Notification.countDocuments({
            userId: req.user._id,
            isRead: false
        });

        res.json({ success: true, notifications, unreadCount });
    } catch (error) {
        res.status(500).json({ message: "Error fetching notifications", error: error.message });
    }
});

// Mark as Read
router.patch("/:id/read", authMiddleware, async (req, res) => {
    try {
        const notification = await Notification.findOneAndUpdate(
            { _id: req.params.id, userId: req.user._id },
            { isRead: true },
            { new: true }
        );
        res.json({ success: true, notification });
    } catch (error) {
        res.status(500).json({ message: "Error updating notification", error: error.message });
    }
});

// Mark All as Read
router.put("/read-all", authMiddleware, async (req, res) => {
    try {
        await Notification.updateMany(
            { userId: req.user._id, isRead: false },
            { isRead: true }
        );
        res.json({ success: true, message: "All notifications marked as read" });
    } catch (error) {
        res.status(500).json({ message: "Error updating notifications", error: error.message });
    }
});

// Send Notification (Agent/Admin/Claim Officer only)
router.post("/send", authMiddleware, roleMiddleware(["agent", "admin", "claim_officer"]), async (req, res) => {
    try {
        const { userId, title, message, type, link, relatedId, relatedModel } = req.body;

        if (!userId || !title || !message) {
            return res.status(400).json({ message: "Missing required fields: userId, title, message" });
        }

        const notification = new Notification({
            userId,
            title,
            message,
            type: type || "info",
            link,
            relatedId,
            relatedModel
        });

        await notification.save();
        res.json({ success: true, notification });
    } catch (error) {
        res.status(500).json({ message: "Error sending notification", error: error.message });
    }
});

export default router;
