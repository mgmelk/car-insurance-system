import express from "express";
import { authMiddleware } from "../middleware/auth.js";
import User from "../models/User.js";
import Policy from "../models/Policy.js";
import Claim from "../models/Claim.js";

const router = express.Router();

/**
 * @route GET /api/dashboard/customer/stats
 * @access Private
 * @desc Get customer specific dashboard stats
 */
router.get("/customer/stats", authMiddleware, async (req, res) => {
    try {
        console.log(`[DEBUG] /customer/stats - User: ${req.user.email}, ID: ${req.user._id}`);
        const myPolicies = await Policy.find({ customerId: req.user._id });
        const myClaims = await Claim.find({ customerId: req.user._id });
        console.log(`[DEBUG] Found ${myPolicies?.length} policies for user ${req.user._id}`);
        if (myPolicies.length > 0) {
            console.log(`[DEBUG] Sample policy:`, myPolicies[0].policyNumber, myPolicies[0].status);
        }

        // Calculate Premium Due: Sum of totalPayable for all pending_payment policies
        const premiumDue = myPolicies
            .filter(p => p.status === 'pending_payment')
            .reduce((acc, curr) => acc + (curr.premiumBreakdown?.totalPayable || 0), 0);

        // Find closest renewal date
        const activePolicies = myPolicies.filter(p => p.status === 'active' && p.expiryDate);
        let daysToRenewal = 0;
        if (activePolicies.length > 0) {
            const earliestExpiry = Math.min(...activePolicies.map(p => new Date(p.expiryDate)));
            daysToRenewal = Math.ceil((earliestExpiry - new Date()) / (1000 * 60 * 60 * 24));
            if (daysToRenewal < 0) daysToRenewal = 0;
        }

        // Claim Success Rate: Approved vs (Approved + Rejected)
        const closedClaims = myClaims.filter(c => ['approved', 'rejected', 'paid'].includes(c.status));
        const approvedClaims = closedClaims.filter(c => ['approved', 'paid'].includes(c.status)).length;
        const claimSuccessRate = closedClaims.length > 0
            ? Math.round((approvedClaims / closedClaims.length) * 100)
            : 0;

        const stats = {
            totalPolicies: myPolicies.length,
            activePolicies: activePolicies.length,
            pendingClaims: myClaims.filter(c => ['submitted', 'review', 'pending', 'processing'].includes(c.status)).length,
            totalCoverage: myPolicies.reduce((acc, curr) => acc + (curr.sumInsured || 0), 0),
            premiumDue: premiumDue,
            daysToRenewal: daysToRenewal,
            claimSuccessRate: claimSuccessRate,
            savings: 0 // Keep as 0 for now as it needs complex logic
        };

        console.log(`[DEBUG] Returning stats:`, JSON.stringify(stats));
        res.json({ success: true, stats });
    } catch (error) {
        console.error("Dashboard Stats Error:", error);
        res.status(500).json({ message: "Error fetching customer stats" });
    }
});

/**
 * @route GET /api/dashboard
 * @access Private
 * @desc Get aggregated dashboard statistics based on user role
 */
router.get("/", authMiddleware, async (req, res) => {
    try {
        const { role, _id } = req.user;
        let stats = {};
        let recommendations = [];

        if (role === 'admin') {
            const [usersCount, policiesCount, claimsCount, revenueAgg] = await Promise.all([
                User.countDocuments(),
                Policy.countDocuments(),
                Claim.countDocuments(),
                Policy.aggregate([
                    { $match: { status: 'active' } },
                    { $group: { _id: null, total: { $sum: "$premiumBreakdown.totalPayable" } } }
                ])
            ]);

            stats = {
                users: usersCount,
                policies: policiesCount,
                claims: claimsCount,
                revenue: revenueAgg[0]?.total || 0,
                systemHealth: "99.9%"
            };
        }
        else if (role === 'agent') {
            // Mock logic for agent - in real app, filter by agentId on User/Policy models
            const clientsCount = await User.countDocuments({ role: 'customer' });
            const mySales = await Policy.countDocuments({ status: 'active' }); // Assume agent sold all for mvp

            stats = {
                activeClients: clientsCount,
                totalSales: mySales * 5000, // Mock average premium
                pendingCommissions: mySales * 500 // Mock 10% comm
            };
        }
        else if (role === 'customer') {
            /* 
               Customer data is usually fetched via /policies/my-policies, 
               but this endpoint provides the "Summary" & "Recommendations" 
            */
            const myPolicies = await Policy.find({ customerId: _id });
            const myClaims = await Claim.find({ customerId: _id });

            stats = {
                totalPolicies: myPolicies.length,
                activePolicies: myPolicies.filter(p => p.status === 'active').length,
                pendingClaims: myClaims.filter(c => ['submitted', 'review'].includes(c.status)).length,
                totalPremium: myPolicies.reduce((acc, curr) => acc + (curr.premiumBreakdown?.totalPayable || 0), 0)
            };

            // Simple Recommendation Engine
            const hasAuto = myPolicies.some(p => p.lineOfBusiness.toLowerCase() === 'vehicle');
            const hasHome = myPolicies.some(p => p.lineOfBusiness.toLowerCase() === 'property');
            const hasHealth = myPolicies.some(p => p.lineOfBusiness.toLowerCase() === 'health');

            if (!hasAuto) {
                recommendations.push({
                    title: "Protect your Vehicle",
                    desc: "Get comprehensive auto coverage. Drivers save 15% on average.",
                    link: "/insurance/auto",
                    icon: "TruckIcon"
                });
            }
            if (!hasHome) {
                recommendations.push({
                    title: "Homeowners Insurance",
                    desc: "Protect your biggest asset from fire, theft, and disasters.",
                    link: "/insurance/home",
                    icon: "HomeIcon"
                });
            }
            if (hasAuto && hasHome) {
                recommendations.push({
                    title: "Bundle & Save",
                    desc: "You have both Auto and Home. Contact us to bundle for a 20% discount.",
                    link: "/contact",
                    icon: "CurrencyDollarIcon"
                });
            }
            if (!hasHealth) {
                recommendations.push({
                    title: "Health Coverage",
                    desc: "Affordable health plans for you and your family.",
                    link: "/insurance/health",
                    icon: "HeartIcon"
                });
            }
        }

        res.json({ success: true, stats, recommendations });

    } catch (error) {
        console.error("Dashboard Stats Error:", error);
        res.status(500).json({ message: "Server error fetching dashboard stats" });
    }
});

/**
 * @route GET /api/dashboard/timeline
 * @access Private (Admin/Customer)
 * @desc Get merged timeline of events
 */
router.get("/timeline", authMiddleware, async (req, res) => {
    try {
        // Mock timeline for now - in production would merge sorted events from DB
        const timeline = [
            { type: "policy", action: "Renewal", desc: "Auto Policy renewed", date: new Date() },
            { type: "claim", action: "Update", desc: "Claim #9921 moved to In Review", date: new Date(Date.now() - 86400000) },
            { type: "payment", action: "Success", desc: "Monthly premium paid", date: new Date(Date.now() - 172800000) }
        ];
        res.json({ success: true, timeline });
    } catch (error) {
        res.status(500).json({ message: "Error fetching timeline" });
    }
});

export default router;
