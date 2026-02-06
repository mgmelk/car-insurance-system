import express from "express";
import LoyaltyProgram from "../models/LoyaltyProgram.js";
import { authMiddleware, roleMiddleware } from "../middleware/auth.js";

const router = express.Router();

// Get user loyalty info
router.get("/my-rewards", authMiddleware, async (req, res) => {
    try {
        let loyalty = await LoyaltyProgram.findOne({ userId: req.user._id });
        if (!loyalty) {
            loyalty = new LoyaltyProgram({ userId: req.user._id });
            await loyalty.save();
        }
        res.json({ success: true, loyalty });
    } catch (error) {
        res.status(500).json({ message: "Failed to fetch loyalty info", error: error.message });
    }
});

// Refer a friend
router.post("/refer", authMiddleware, async (req, res) => {
    try {
        const { email } = req.body;
        const loyalty = await LoyaltyProgram.findOne({ userId: req.user._id });
        if (!loyalty) return res.status(404).json({ message: "Loyalty account not found" });

        loyalty.referrals.push({ email, status: "pending" });
        // Award points for referral
        loyalty.points += 50;
        loyalty.transactionHistory.push({
            points: 50,
            type: "earned",
            reason: "Referral sent"
        });

        await loyalty.save();
        res.json({ success: true, message: "Referral sent and points awarded!" });
    } catch (error) {
        res.status(500).json({ message: "Referral failed", error: error.message });
    }
});

// Redeem points
router.post("/redeem", authMiddleware, async (req, res) => {
    try {
        const { rewardId, pointsCost } = req.body;
        const loyalty = await LoyaltyProgram.findOne({ userId: req.user._id });

        if (loyalty.points < pointsCost) {
            return res.status(400).json({ message: "Insufficient points" });
        }

        loyalty.points -= pointsCost;
        loyalty.transactionHistory.push({
            points: -pointsCost,
            type: "redeemed",
            reason: `Redeemed reward: ${rewardId}`
        });

        loyalty.activeRewards.push({
            rewardId,
            name: `Discount Coupon ${rewardId}`,
            expiryDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
        });

        await loyalty.save();
        res.json({ success: true, loyalty });
    } catch (error) {
        res.status(500).json({ message: "Redemption failed", error: error.message });
    }
});

export default router;
