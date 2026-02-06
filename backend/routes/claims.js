import express from "express";
import Claim from "../models/Claim.js";
import Policy from "../models/Policy.js";
import { authMiddleware, roleMiddleware } from "../middleware/auth.js";
import NotificationService from "../services/notificationService.js";
import multer from "multer";
import path from "path";
import fs from "fs";
import moment from "moment";
import { fileURLToPath } from "url";

const router = express.Router();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configure multer for claim documents
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(path.dirname(__dirname), "uploads", "claims", req.user?.id || "temp");
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
});

// Create Claim
router.post("/", authMiddleware, upload.array("documents", 5), async (req, res) => {
  try {
    const {
      policyId, incidentDate, incidentLocation,
      incidentDescription, typeOfLoss, estimatedLoss,
      thirdPartyInfo, metadata, incidentCategory
    } = req.body;

    // Verify policy exists and belongs to user
    const policy = await Policy.findById(policyId);
    if (!policy) return res.status(404).json({ message: "Policy not found" });
    if (req.user.role === "customer" && policy.customerId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Unauthorized" });
    }

    const documents = req.files?.map(file => ({
      name: file.originalname,
      fileUrl: `/uploads/claims/${req.user._id}/${file.filename}`,
      type: file.mimetype
    })) || [];

    const year = new Date().getFullYear();
    const sequence = Math.floor(Math.random() * 1000000).toString().padStart(6, '0');
    const claimNumber = `CLM-${year}-${sequence}`;

    const claim = new Claim({
      claimNumber,
      policyId,
      customerId: req.user._id,
      incidentDate,
      incidentLocation: typeof incidentLocation === 'string' ? { address: incidentLocation } : incidentLocation,
      incidentDescription,
      typeOfLoss,
      estimatedLoss,
      status: "submitted",
      documents,
      thirdPartyInfo: typeof thirdPartyInfo === 'string' ? JSON.parse(thirdPartyInfo) : thirdPartyInfo,
      metadata: typeof metadata === 'string' ? JSON.parse(metadata) : metadata,
      incidentCategory: incidentCategory || "accident"
    });

    await claim.save();
    res.status(201).json({ success: true, claim });

  } catch (error) {
    res.status(500).json({ message: "Claim submission failed", error: error.message });
  }
});

// Get My Claims
router.get("/my-claims", authMiddleware, async (req, res) => {
  try {
    console.log(`[DEBUG] /my-claims - User ID: ${req.user._id}`);
    const claims = await Claim.find({ customerId: req.user._id })
      .populate("policyId", "policyNumber policyType")
      .populate("assignedOfficerId", "fullName role")
      .sort({ createdAt: -1 })
      .lean();
    console.log(`[DEBUG] /my-claims - Found ${claims?.length || 0} claims`);
    res.json({ success: true, claims: claims || [] });
  } catch (error) {
    res.status(500).json({ message: "Error fetching claims", error: error.message });
  }
});

// Get All Claims (Admin/Officer/Underwriter)
router.get("/", authMiddleware, roleMiddleware(["admin", "claim_officer", "underwriter"]), async (req, res) => {
  try {
    const { status, priority, flagged } = req.query;
    const query = {};

    if (status) {
      if (status === 'pending') {
        query.status = { $in: ["submitted", "under_review", "acknowledged"] };
      } else {
        query.status = status;
      }
    }
    if (priority) query.priority = priority;
    if (flagged === 'true') {
      query.$or = [
        { fraudIndicator: "suspected" },
        { isFlagged: true }
      ];
    }

    const claims = await Claim.find(query)
      .populate("customerId", "fullName email")
      .populate("policyId", "policyNumber")
      .populate("assignedOfficerId", "fullName role")
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, claims });
  } catch (error) {
    res.status(500).json({ message: "Error fetching claims", error: error.message });
  }
});

// Get Dashboard Stats (Officer/Underwriter)
router.get("/dashboard/stats", authMiddleware, roleMiddleware(["admin", "claim_officer", "underwriter"]), async (req, res) => {
  try {
    const { filter = 'today' } = req.query;

    // Base Stats
    const now = moment();
    const todayStart = moment().startOf('day').toDate();

    const stats = {
      pending: await Claim.countDocuments({ status: { $in: ["submitted", "under_review", "acknowledged"] } }),
      approved: await Claim.countDocuments({ status: "approved" }),
      rejected: await Claim.countDocuments({ status: "rejected" }),

      // Specifically Today's Metrics
      today: await Claim.countDocuments({
        createdAt: { $gte: todayStart }
      }),
      approvedToday: await Claim.countDocuments({
        status: "approved",
        updatedAt: { $gte: todayStart }
      }),
      rejectedToday: await Claim.countDocuments({
        status: "rejected",
        updatedAt: { $gte: todayStart }
      }),

      escalated: await Claim.countDocuments({ status: "escalated" }),
      fraudSuspected: await Claim.countDocuments({ fraudIndicator: "suspected" }),
      totalAmountProcessed: 0,
      avgProcessingTime: 0
    };

    // Processed Today = Approved Today + Rejected Today
    stats.processedToday = stats.approvedToday + stats.rejectedToday;

    // Calculate today's approved amount
    const todayAmountRes = await Claim.aggregate([
      { $match: { status: "approved", updatedAt: { $gte: todayStart } } },
      { $group: { _id: null, total: { $sum: "$approvedAmount" } } }
    ]);
    stats.approvedAmountToday = todayAmountRes[0]?.total || 0;

    // Calculate total amount processed (Approved Amount) - Lifetime or Filtered? Usually dashboard shows summary.
    const amountRes = await Claim.aggregate([
      { $match: { status: "approved" } },
      { $group: { _id: null, total: { $sum: "$approvedAmount" } } }
    ]);
    stats.totalAmountProcessed = amountRes[0]?.total || 0;


    // Calculate Avg Processing Time (from created to approved/rejected)
    const timeRes = await Claim.aggregate([
      { $match: { status: { $in: ["approved", "rejected"] } } },
      {
        $project: {
          diff: { $subtract: ["$updatedAt", "$createdAt"] }
        }
      },
      { $group: { _id: null, avg: { $avg: "$diff" } } }
    ]);
    stats.avgProcessingTime = timeRes[0]?.avg ? (timeRes[0].avg / (1000 * 60 * 60 * 24)).toFixed(1) : 0;

    // Performance Data (Daily Stats for last 7 days)
    const sevenDaysAgo = moment().subtract(7, 'days').startOf('day').toDate();
    const dailyStatsRes = await Claim.aggregate([
      { $match: { createdAt: { $gte: sevenDaysAgo } } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          claims: { $sum: 1 },
          approvals: { $sum: { $cond: [{ $eq: ["$status", "approved"] }, 1, 0] } }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    const dailyStats = dailyStatsRes.map(d => ({
      day: moment(d._id).format('ddd'),
      claims: d.claims,
      approvals: d.approvals
    }));

    // Category Breakdown
    const categoryRes = await Claim.aggregate([
      { $group: { _id: "$incidentCategory", count: { $sum: 1 } } }
    ]);

    const colors = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8', '#82ca9d'];
    const categoryBreakdown = categoryRes.map((c, i) => ({
      category: c._id ? (c._id.charAt(0).toUpperCase() + c._id.slice(1)) : 'General',
      count: c.count,
      color: colors[i % colors.length]
    }));

    // Recent Decisions
    const recentDecisionsDocs = await Claim.find({ status: { $in: ["approved", "rejected"] } })
      .sort({ updatedAt: -1 })
      .limit(5)
      .populate("assignedOfficerId", "fullName")
      .lean();

    const recentDecisions = recentDecisionsDocs.map(d => ({
      id: d._id,
      claimNumber: d.claimNumber,
      decision: d.status.charAt(0).toUpperCase() + d.status.slice(1),
      officer: d.assignedOfficerId?.fullName || "System",
      time: moment(d.updatedAt).fromNow(),
      amount: d.approvedAmount || d.estimatedLoss || 0
    }));

    // Generate Alerts
    const alerts = [];
    if (stats.pending > 10) alerts.push({ id: 'a1', type: 'warning', message: `${stats.pending} claims awaiting review`, link: '/dashboard/claims' });
    if (stats.fraudSuspected > 0) alerts.push({ id: 'a2', type: 'error', message: `${stats.fraudSuspected} claims flagged for fraud investigation`, link: '/dashboard/claims/flagged' });

    res.json({
      success: true,
      stats,
      performance: { dailyStats, categoryBreakdown },
      recentDecisions,
      alerts
    });
  } catch (error) {
    console.error("Dashboard Stats Error:", error);
    res.status(500).json({ success: false, message: "Stats error" });
  }
});

// Get Priority Queue
router.get("/dashboard/priority-queue", authMiddleware, roleMiddleware(["admin", "claim_officer", "underwriter"]), async (req, res) => {
  try {
    const claims = await Claim.find({ status: { $in: ["submitted", "under_review"] } })
      .sort({ priority: -1, createdAt: 1 })
      .limit(10)
      .lean();

    const queue = claims.map(c => ({
      id: c._id,
      claimNumber: c.claimNumber,
      type: c.incidentCategory ? (c.incidentCategory.charAt(0).toUpperCase() + c.incidentCategory.slice(1)) : (c.typeOfLoss || "General"),
      priority: c.priority || "medium",
      age: Math.floor((Date.now() - c.createdAt) / 3600000),
      amount: c.estimatedLoss || 0
    }));

    res.json({ success: true, queue });
  } catch (error) {
    res.status(500).json({ success: false, message: "Queue error" });
  }
});

// Get Flagged Claims
router.get("/dashboard/flagged", authMiddleware, roleMiddleware(["admin", "claim_officer", "underwriter"]), async (req, res) => {
  try {
    const claims = await Claim.find({
      $or: [
        { fraudIndicator: "suspected" },
        { isFlagged: true },
        { status: "escalated" }
      ]
    }).limit(10).lean();

    const flagged = claims.map(c => ({
      id: c._id,
      claimNumber: c.claimNumber,
      reason: c.fraudIndicator === "suspected" ? "Suspicious Activity" : (c.status === "escalated" ? "Escalated for Review" : "High Risk"),
      risk: c.priority === "urgent" ? "high" : (c.priority === "high" ? "medium" : "low")
    }));

    res.json({ success: true, claims: flagged });
  } catch (error) {
    res.status(500).json({ success: false, message: "Flagged error" });
  }
});

// Get Team Activity
router.get("/dashboard/team-activity", authMiddleware, roleMiddleware(["admin", "claim_officer", "underwriter"]), async (req, res) => {
  try {
    // Get activity summary by officer
    const activity = await Claim.aggregate([
      { $match: { assignedOfficerId: { $exists: true, $ne: null } } },
      {
        $group: {
          _id: "$assignedOfficerId",
          activeClaims: { $sum: { $cond: [{ $in: ["$status", ["under_review", "submitted"]] }, 1, 0] } },
          completed: { $sum: { $cond: [{ $in: ["$status", ["approved", "rejected", "paid"]] }, 1, 0] } }
        }
      },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "officer"
        }
      },
      { $unwind: "$officer" },
      {
        $project: {
          officer: "$officer.fullName",
          activeClaims: 1,
          completed: 1,
          avgTime: { $concat: ["2.4h"] } // Still mock for now as it's complex
        }
      },
      { $sort: { completed: -1 } }
    ]);

    res.json({ success: true, activity });
  } catch (error) {
    res.status(500).json({ success: false, message: "Activity error" });
  }
});


// Get Dashboard Stats (Legacy)
router.get("/dashboard-stats", authMiddleware, roleMiddleware(["admin", "claim_officer", "underwriter"]), async (req, res) => {
  try {
    const stats = {
      pending: await Claim.countDocuments({ status: "submitted" }),
      approved: await Claim.countDocuments({ status: "approved" }), // Add date filter for MTD in real app
      rejected: await Claim.countDocuments({ status: "rejected" }),
      today: await Claim.countDocuments({
        createdAt: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) }
      })
    };
    res.json(stats);
  } catch (error) {
    res.status(500).json({ message: "Stats error" });
  }
});

// Update Claim Status (Officer)
router.patch("/:id/status", authMiddleware, roleMiddleware(["admin", "claim_officer", "underwriter"]), async (req, res) => {
  try {
    const { status, approvedAmount, note } = req.body;
    const claim = await Claim.findById(req.params.id);

    const oldStatus = claim.status;
    claim.status = status;
    claim.metadata.updatedBy = req.user._id;
    if (approvedAmount) claim.approvedAmount = approvedAmount;

    // Track who processed this change
    if (['admin', 'claim_officer', 'underwriter'].includes(req.user.role)) {
      claim.assignedOfficerId = req.user._id;
    }

    if (note) {
      claim.notes.push({
        content: note,
        author: req.user._id,
        category: 'approval'
      });
    }

    claim.timeline.push({
      status,
      description: `Status updated to ${status} by ${req.user.fullName}`,
      changedBy: req.user._id
    });

    await claim.save();

    // Notify Customer
    try {
      await NotificationService.notifyClaimStatusChange(claim, oldStatus, status);
    } catch (e) { console.error("Claim Status Notification failed", e); }

    res.json({ success: true, claim });

  } catch (error) {
    res.status(500).json({ message: "Update failed", error: error.message });
  }
});

// Search Claims (Must be above /:id)
router.get("/search", authMiddleware, roleMiddleware(["admin", "claim_officer", "underwriter"]), async (req, res) => {
  try {
    const { q, status, dateFrom, dateTo } = req.query;
    const searchQuery = {};

    if (q) {
      searchQuery.claimNumber = new RegExp(q, 'i');
    }
    if (status) {
      searchQuery.status = status;
    }
    if (dateFrom || dateTo) {
      searchQuery.incidentDate = {};
      if (dateFrom) {
        const dFrom = new Date(dateFrom);
        if (!isNaN(dFrom.getTime())) searchQuery.incidentDate.$gte = dFrom;
      }
      if (dateTo) {
        const dTo = new Date(dateTo);
        if (!isNaN(dTo.getTime())) searchQuery.incidentDate.$lte = dTo;
      }
      if (Object.keys(searchQuery.incidentDate).length === 0) delete searchQuery.incidentDate;
    }

    const claims = await Claim.find(searchQuery)
      .populate("customerId", "fullName email")
      .populate("policyId", "policyNumber")
      .sort({ createdAt: -1 })
      .lean();

    res.json({ success: true, data: claims });
  } catch (error) {
    res.status(500).json({ message: "Search failed", error: error.message });
  }
});

/**
 * @route GET /api/claims/:id
 * @desc Get single claim details
 */
router.get("/:id", authMiddleware, async (req, res) => {
  try {
    const claim = await Claim.findById(req.params.id)
      .populate("policyId", "policyNumber productName")
      .populate("customerId", "fullName email")
      .populate("notes.author", "fullName role")
      .lean();

    if (!claim) return res.status(404).json({ message: "Claim not found" });

    // Authorization
    const isOwner = claim.customerId?._id?.toString() === req.user._id.toString();
    const isStaff = ["admin", "claim_officer", "agent", "underwriter"].includes(req.user.role);

    if (!isOwner && !isStaff) {
      return res.status(403).json({ message: "Unauthorized" });
    }

    res.json({ success: true, claim });
  } catch (error) {
    res.status(500).json({ message: "Error fetching claim", error: error.message });
  }
});

/**
 * @route POST /api/claims/:id/notes
 * @desc Add Internal Note (Admin/Officer/Underwriter)
 */
router.post("/:id/notes", authMiddleware, roleMiddleware(["admin", "claim_officer", "underwriter"]), async (req, res) => {
  try {
    const { note } = req.body;
    const claim = await Claim.findById(req.params.id);

    if (!claim) return res.status(404).json({ message: "Claim not found" });

    claim.notes.push({
      content: note,
      author: req.user._id,
      category: "general"
    });

    await claim.save();
    res.json({ success: true, message: "Note added", notes: claim.notes });

  } catch (error) {
    res.status(500).json({ message: "Failed to add note", error: error.message });
  }
});

export default router;
