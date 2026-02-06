import express from "express";
import Policy from "../models/Policy.js";
import { authMiddleware } from "../middleware/auth.js";

const router = express.Router();

// Minimal test endpoint with NO extra middleware
router.get("/test-my-policies", authMiddleware, async (req, res) => {
    try {
        console.log(`[TEST] User ID: ${req.user._id}`);

        const policies = await Policy.find({ customerId: req.user._id })
            .select("policyNumber productName status")
            .limit(3)
            .lean(); // Use lean() to get plain JavaScript objects

        console.log(`[TEST] Found ${policies.length} policies`);
        console.log(`[TEST] First policy:`, JSON.stringify(policies[0]));

        // Send minimal response
        res.status(200).json({
            success: true,
            count: policies.length,
            policies: policies
        });

    } catch (error) {
        console.error(`[TEST] Error:`, error.message);
        console.error(`[TEST] Stack:`, error.stack);
        res.status(500).json({ error: error.message });
    }
});

export default router;
