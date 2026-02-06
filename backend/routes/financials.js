import express from "express";
import FinancialReconciliation from "../models/FinancialReconciliation.js";
import Payment from "../models/Payment.js";
import Claim from "../models/Claim.js";
import { authMiddleware, roleMiddleware } from "../middleware/auth.js";

const router = express.Router();

// Get reconciliation reports (Admin)
router.get("/reconciliation", authMiddleware, roleMiddleware(["admin"]), async (req, res) => {
    try {
        const reports = await FinancialReconciliation.find().sort({ createdAt: -1 });
        res.json({ success: true, reports });
    } catch (error) {
        res.status(500).json({ message: "Failed to fetch reports", error: error.message });
    }
});

// Run reconciliation for a period
router.post("/reconcile", authMiddleware, roleMiddleware(["admin"]), async (req, res) => {
    try {
        const { startDate, endDate, period } = req.body;

        const [payments, claims] = await Promise.all([
            Payment.aggregate([
                { $match: { status: "completed", createdAt: { $gte: new Date(startDate), $lte: new Date(endDate) } } },
                { $group: { _id: null, total: { $sum: "$amount" } } }
            ]),
            Claim.aggregate([
                { $match: { status: "paid", updatedAt: { $gte: new Date(startDate), $lte: new Date(endDate) } } },
                { $group: { _id: null, total: { $sum: "$approvedAmount" } } }
            ])
        ]);

        const totalPremium = payments[0]?.total || 0;
        const totalClaims = claims[0]?.total || 0;

        const report = new FinancialReconciliation({
            period,
            startDate,
            endDate,
            systemTotalPremium: totalPremium,
            systemTotalClaimsPaid: totalClaims,
            status: "pending",
            reconciledBy: req.user._id,
            reconciledAt: new Date()
        });

        await report.save();
        res.status(201).json({ success: true, report });
    } catch (error) {
        res.status(500).json({ message: "Reconciliation failed", error: error.message });
    }
});

export default router;
