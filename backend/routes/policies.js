import express from "express";
import mongoose from "mongoose";
import Policy from "../models/Policy.js";
import Payment from "../models/Payment.js";
import User from "../models/User.js"; // Kept for reference
import Agent from "../models/Agent.js"; // Kept for reference
import { authMiddleware, roleMiddleware } from "../middleware/auth.js";
import { body, validationResult } from "express-validator";
import { v4 as uuidv4 } from "uuid";
import multer from "multer";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import NotificationService from "../services/notificationService.js";
import moment from "moment";

const router = express.Router();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// --- ENTERPRISE RATING ENGINE ---

class RatingEngine {
  constructor() {
    this.CONSTANTS = {
      VAT_RATE: 0.15,
      ADMIN_FEE_FIXED: 500 // ETB
      // No Claim Bonus Table could go here
    };
  }

  calculatePremium(category, details, sumInsured, durationDays = 365, userProfile = {}) {
    let rate = 0.01; // Default Base Rate
    let loadings = 0; // Percentage
    let discounts = 0; // Value

    // Normalize Category
    const cat = category.toLowerCase();

    // --- 1. BASE RATE & RISK LOADINGS ---

    // MOTOR
    if (cat === 'motor' || cat === 'auto') {
      const usage = details.usage?.toLowerCase() || 'private';

      // Usage risk
      if (usage.includes('commercial')) rate = 0.025;
      else if (usage.includes('taxi')) rate = 0.045; // High risk
      else rate = 0.015;

      // Age of Vehicle Loading
      const age = new Date().getFullYear() - (details.yearOfManufacture || new Date().getFullYear());
      if (age > 10) loadings += 0.20; // +20% for old cars
      else if (age > 5) loadings += 0.10;
    }

    // PROPERTY
    else if (cat === 'property' || cat === 'fire') {
      rate = 0.0015; // 0.15%
      if (details.constructionType === 'wood') loadings += 0.50; // High fire risk
      if (details.propertyType === 'industrial') rate = 0.0035;
    }

    // MARINE
    else if (cat === 'marine') {
      rate = 0.005;
      if (details.transportMode === 'Road') rate += 0.002;
      if (details.packaging === 'bulk') loadings += 0.15;
    }

    // LIFE
    else if (cat === 'life') {
      const age = details.dob ? (new Date().getFullYear() - new Date(details.dob).getFullYear()) : 30;
      rate = 0.001 + (Math.max(0, age - 25) * 0.0005); // Base increases after 25
      if (details.smoker) loadings += 0.40;
    }

    // --- 2. DURATION ADJUSTMENT (Pro-Rata) ---
    // Policies < 1 year might have short-period rates (usually higher than pro-rata), 
    // but for simplicity we use pro-rata with a minimum charge for very short periods.
    let durationFactor = durationDays / 365;
    if (durationDays < 90) durationFactor *= 1.2; // 20% surcharge for short-term

    // --- 3. DISCOUNTS ---
    let discountPercent = 0;

    // Loyalty Discount (Mock)
    if (userProfile.loyaltyYears > 2) discountPercent += 0.05;

    // No Claim Bonus (Mock input)
    if (details.ncbYears) {
      discountPercent += Math.min(details.ncbYears * 0.10, 0.50); // Max 50%
    }


    // --- 4. FINAL CALCULATION ---
    let netPremium = sumInsured * rate;

    // Apply Duration
    netPremium = netPremium * durationFactor;

    // Apply Loadings
    const loadingAmount = netPremium * loadings;
    const premiumAfterLoad = netPremium + loadingAmount;

    // Apply Discounts
    const discountAmount = premiumAfterLoad * discountPercent;
    let grossPremium = premiumAfterLoad - discountAmount;

    // Minimum Premium Check
    if (grossPremium < 500) grossPremium = 500;

    return {
      netPremium,
      loadingAmount,
      discountAmount,
      grossPremium,
      rateApplied: rate
    };
  }

  generateQuote(category, riskDetails, sumInsured, durationDays = 365, userProfile = {}) {
    // Fallback defaults
    if (!sumInsured) sumInsured = 100000;

    const calculations = this.calculatePremium(category, riskDetails, sumInsured, durationDays, userProfile);

    const vat = calculations.grossPremium * this.CONSTANTS.VAT_RATE;
    const adminFee = this.CONSTANTS.ADMIN_FEE_FIXED;
    const totalPayable = calculations.grossPremium + vat + adminFee;

    return {
      netPremium: Number((calculations.netPremium || 0).toFixed(2)),
      loadings: {
        amount: Number((calculations.loadingAmount || 0).toFixed(2)),
        breakdown: {
          riskLoading: Number((calculations.loadingAmount || 0).toFixed(2)),
          expenseLoading: 0,
          profitLoading: 0
        }
      },
      discounts: {
        amount: Number((calculations.discountAmount || 0).toFixed(2)),
        breakdown: {
          noClaimBonus: Number((calculations.discountAmount || 0).toFixed(2)),
          loyaltyDiscount: 0,
          volumeDiscount: 0,
          agentDiscount: 0
        }
      },
      grossPremium: Number((calculations.grossPremium || 0).toFixed(2)),
      taxes: {
        vat: Number((vat || 0).toFixed(2)),
        stampDuty: 0,
        otherTaxes: 0
      },
      fees: {
        adminFee: adminFee || 0,
        inspectionFee: 0,
        certificateFee: 0,
        otherFees: 0
      },
      totalPayable: Number((totalPayable || 0).toFixed(2))
    };
  }
}

const ratingEngine = new RatingEngine();

// --- MULTER CONFIG ---
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const userId = req.user?._id?.toString() || "temp";
    const uploadDir = path.join(path.dirname(__dirname), "uploads", "policies", userId);
    if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => cb(null, `${Date.now()}-${uuidv4()}${path.extname(file.originalname)}`),
});
const upload = multer({ storage, limits: { fileSize: 20 * 1024 * 1024 } }); // 20MB limit

// --- ROUTES ---
/**
 * @route GET /api/policies
 * @desc Get All Policies (Admin/Agent/Officer)
 */
router.get("/", authMiddleware, roleMiddleware(["admin", "agent", "claim_officer", "underwriter"]), async (req, res) => {
  try {
    const policies = await Policy.find()
      .populate("customerId", "fullName email phone")
      .sort({ createdAt: -1 });

    // Transform for frontend (adding holderName flat field)
    const formattedPolicies = policies.map(p => ({
      ...p.toObject(),
      holderName: p.customerId?.fullName || "Unknown",
      holderEmail: p.customerId?.email || ""
    }));

    res.json({ success: true, policies: formattedPolicies });
  } catch (error) {
    res.status(500).json({ message: "Fetch Error", error: error.message });
  }
});

/**
 * @route POST /api/policies/quote
 * @desc Generate a simulated quote for ANY product
 */
router.post("/quote", authMiddleware, async (req, res) => {
  try {
    const { category, riskDetails } = req.body;

    // Extract Sum Insured from various possible field names
    // Ideally this should be standardized, but we handle the simulation flexibility here
    const sumInsured = parseFloat(
      riskDetails.value ||
      riskDetails.houseValue ||
      riskDetails.sumInsured ||
      riskDetails.invoiceValue ||
      riskDetails.contractValue ||
      riskDetails.bondAmount ||
      riskDetails.coverageAmount ||
      riskDetails.totalValue ||
      0
    );

    const quote = ratingEngine.generateQuote(category, riskDetails, sumInsured);

    // Auto-Create Policy in Draft/Quoted State
    const year = new Date().getFullYear();
    const sequence = Math.floor(Math.random() * 100000).toString().padStart(6, '0');
    const policyNumber = `QT-${category.substr(0, 3).toUpperCase()}-${year}-${sequence}`;

    const policy = new Policy({
      policyNumber,
      lineOfBusiness: mapCategoryToEnum(category),
      productName: req.body.productName,
      customerId: req.user._id,
      status: "quoted",
      statusReason: "Quote Generated",
      inceptionDate: new Date(),
      expiryDate: new Date(new Date().setFullYear(new Date().getFullYear() + 1)),
      sumInsured: sumInsured,
      premiumBreakdown: quote,
      // Dynamically map risk details
      riskDetailsMotor: category === 'Motor' ? riskDetails : undefined,
      riskDetailsProperty: category === 'Property' ? riskDetails : undefined,
      riskDetailsMarine: category === 'Marine' ? riskDetails : undefined,
      riskDetailsEngineering: category === 'Engineering' ? riskDetails : undefined,
      riskDetailsBond: category === 'Bonds' ? riskDetails : undefined,
      riskDetailsLife: category === 'Life' ? riskDetails : undefined,
    });

    await policy.save();

    res.json({ success: true, quote, policyId: policy._id });

  } catch (error) {
    console.error("Quote Error:", error);
    res.status(500).json({ message: "Quote Generation Failed", error: error.message });
  }
});

// Helper to map UI Categories to DB Enum
function mapCategoryToEnum(cat) {
  const c = cat.toLowerCase();
  if (c.includes('motor') || c.includes('auto')) return 'motor';
  if (c.includes('property') || c.includes('fire')) return 'property';
  if (c.includes('life')) return 'life';
  if (c.includes('health') || c.includes('medical')) return 'medical';
  if (c.includes('marine')) return 'liability'; // Mapping Marine to Liability/Misc for now or add to enum
  if (c.includes('engineering')) return 'liability';
  if (c.includes('bond')) return 'liability';
  return 'liability'; // Fallback
}

/**
 * @route GET /api/policies/my-policies
 * @desc Get User's policies
 */
router.get("/my-policies", authMiddleware, async (req, res, next) => {
  try {
    if (!req.user || !req.user._id) {
      console.warn(`[/my-policies] Request without user context: CID=${req.user?._id}, Role=${req.user?.role}`);
      return res.status(401).json({ message: "User context missing" });
    }

    console.log(`[DEBUG] /my-policies - User ID: ${req.user._id}, Role: ${req.user.role}`);
    console.log(`[DEBUG] Policy model type: ${typeof Policy}`);
    const policies = await Policy.find({ customerId: req.user._id })
      .select("policyNumber productName status expiryDate premiumBreakdown.totalPayable inceptionDate lineOfBusiness")
      .sort({ createdAt: -1 })
      .lean();

    if (!policies) {
      console.error("[ERROR] policies is NULL or UNDEFINED");
      return res.status(500).json({ success: false, message: "Internal data error" });
    }

    console.log(`[DEBUG] /my-policies - Found ${policies.length} policies`);
    res.json({ success: true, policies });
  } catch (error) {
    console.error(`[ERROR] /my-policies failed:`, error);
    next(error);
  }
});

/**
 * @route POST /api/policies/simulate
 * @desc Calculate premium without saving (Quick Quote)
 */
router.post("/simulate", authMiddleware, async (req, res) => {
  try {
    const { category, riskDetails, sumInsured, lineOfBusiness, inceptionDate, expiryDate } = req.body;
    const cat = category || lineOfBusiness || 'motor';
    const value = parseFloat(sumInsured || riskDetails?.sumInsured || 0);

    let durationDays = 365;
    if (inceptionDate && expiryDate) {
      const start = new Date(inceptionDate);
      const end = new Date(expiryDate);
      const diff = end - start;
      durationDays = Math.ceil(diff / (1000 * 60 * 60 * 24));
      if (durationDays < 1) durationDays = 365;
    }

    const userProfile = {
      id: req.user._id,
      loyaltyYears: 0
    };
    if (req.user.createdAt && new Date(req.user.createdAt).getFullYear() < 2025) {
      userProfile.loyaltyYears = 3;
    }

    const quote = ratingEngine.generateQuote(cat, riskDetails || {}, value, durationDays, userProfile);
    res.json({ success: true, quote });
  } catch (error) {
    console.error("Simulation Error:", error);
    res.status(500).json({ message: "Simulation Failed", error: error.message });
  }
});

/**
 * @route GET /api/policies/search
 * @desc Advanced search with filters, sorting, and pagination
 */
router.get("/search", authMiddleware, async (req, res) => {
  try {
    const {
      q,
      status,
      lineOfBusiness,
      agentId,
      customerId,
      dateFrom,
      dateTo,
      minPremium,
      maxPremium,
      minSumInsured,
      maxSumInsured,
      sortBy = "createdAt",
      sortOrder = "desc",
      page = 1,
      limit = 1000,
      fields
    } = req.query;

    const searchQuery = {};
    if (req.user.role === "agent") {
      searchQuery.agentId = req.user._id;
    } else if (req.user.role === "customer") {
      searchQuery.customerId = req.user._id;
    }

    if (status) {
      if (status.includes(",")) {
        searchQuery.status = { $in: status.split(",") };
      } else {
        searchQuery.status = status;
      }
    }
    if (lineOfBusiness) searchQuery.lineOfBusiness = lineOfBusiness;
    if (agentId && req.user.role === "admin") searchQuery.agentId = agentId;
    if (customerId) searchQuery.customerId = customerId;

    if (dateFrom || dateTo) {
      searchQuery.inceptionDate = {};
      if (dateFrom) searchQuery.inceptionDate.$gte = new Date(dateFrom);
      if (dateTo) searchQuery.inceptionDate.$lte = new Date(dateTo);
    }

    if (minPremium || maxPremium) {
      searchQuery["premiumBreakdown.totalPayable"] = {};
      if (minPremium) searchQuery["premiumBreakdown.totalPayable"].$gte = parseFloat(minPremium);
      if (maxPremium) searchQuery["premiumBreakdown.totalPayable"].$lte = parseFloat(maxPremium);
    }

    if (minSumInsured || maxSumInsured) {
      searchQuery.sumInsured = {};
      if (minSumInsured) searchQuery.sumInsured.$gte = parseFloat(minSumInsured);
      if (maxSumInsured) searchQuery.sumInsured.$lte = parseFloat(maxSumInsured);
    }

    if (q) {
      searchQuery.$or = [
        { policyNumber: new RegExp(q, 'i') },
        { productName: new RegExp(q, 'i') },
        { 'riskDetailsMotor.plateNumber': new RegExp(q, 'i') },
        { 'riskDetailsMotor.chassisNumber': new RegExp(q, 'i') },
        { 'riskDetailsProperty.location.city': new RegExp(q, 'i') }
      ];
    }

    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === "desc" ? -1 : 1;

    let fieldSelection = "";
    if (fields) fieldSelection = fields.split(',').join(' ');

    const options = {
      page: parseInt(page),
      limit: parseInt(limit),
      sort: sortOptions,
      select: fieldSelection,
      populate: [
        { path: "customerId", select: "fullName email phone" },
        { path: "agentId", select: "fullName email phone businessInfo.employeeId" },
        { path: "paymentReceipt.verifiedBy", select: "fullName role" },
        { path: "statusChangedBy", select: "fullName role" }
      ],
      lean: true
    };

    console.log(`[DEBUG] /policies/search - Query: ${JSON.stringify(searchQuery)}, Options: ${JSON.stringify(options)}, User: ${req.user.email}`);
    const result = await Policy.paginate(searchQuery, options);
    console.log(`[DEBUG] /policies/search - Found ${result.docs.length} docs of ${result.totalDocs} total`);

    // Transform for frontend (adding holderName flat field)
    const formattedPolicies = result.docs.map(p => {
      // Handle potential lean vs plain object 
      const customer = p.customerId || {};
      return {
        ...p,
        holderName: customer.fullName || "Unknown",
        holderEmail: customer.email || ""
      };
    });

    res.json({
      success: true,
      data: formattedPolicies,
      policies: formattedPolicies,
      pagination: {
        page: result.page,
        limit: result.limit,
        totalPages: result.totalPages,
        totalRecords: result.totalDocs,
        hasNext: result.hasNextPage,
        hasPrev: result.hasPrevPage
      },
      filters: {
        applied: Object.keys(searchQuery).length > 0,
        query: searchQuery
      }
    });
  } catch (error) {
    console.error("Search error:", error);
    res.status(500).json({ message: "Search failed", error: error.message });
  }
});

/**
 * @route POST /api/policies/bulk-create
 * @desc Create multiple policies in bulk
 */
router.post("/bulk-create", authMiddleware, roleMiddleware(["admin", "agent"]), async (req, res) => {
  try {
    const { policies } = req.body;
    if (!Array.isArray(policies) || policies.length === 0) {
      return res.status(400).json({ message: "Policies array is required" });
    }
    if (policies.length > 100) {
      return res.status(400).json({ message: "Maximum 100 policies allowed per bulk operation" });
    }
    const createdPolicies = [];
    const errors = [];
    for (let i = 0; i < policies.length; i++) {
      try {
        const policyData = policies[i];
        const quote = ratingEngine.generateQuote(policyData.lineOfBusiness, policyData.riskDetails, policyData.sumInsured);
        const year = new Date().getFullYear();
        const sequence = Math.floor(Math.random() * 100000).toString().padStart(6, '0');
        const policyNumber = `POL-${policyData.lineOfBusiness.substr(0, 3).toUpperCase()}-${year}-${sequence}`;
        const policy = new Policy({
          policyNumber,
          ...policyData,
          premiumBreakdown: quote,
          status: "draft",
          createdBy: req.user._id
        });
        await policy.save();
        createdPolicies.push(policy);
      } catch (error) {
        errors.push({ index: i, error: error.message, data: policies[i] });
      }
    }
    res.status(201).json({
      success: true,
      message: `Created ${createdPolicies.length} policies, ${errors.length} errors`,
      created: createdPolicies.length,
      errors: errors.length,
      data: createdPolicies,
      errors: errors
    });
  } catch (error) {
    res.status(500).json({ message: "Bulk creation failed", error: error.message });
  }
});

/**
 * @route GET /api/policies/analytics
 * @desc Get policy analytics and insights
 */
router.get("/analytics", authMiddleware, roleMiddleware(["admin", "agent", "supervisor", "underwriter"]), async (req, res) => {
  try {
    const { period = "month", dateFrom, dateTo, groupBy = "lineOfBusiness" } = req.query;
    const baseMatch = {};
    const now = moment().toDate();
    const last24h = moment().subtract(24, 'hours').toDate();

    if (req.user.role === "agent") baseMatch.agentId = req.user._id;
    if (dateFrom || dateTo) {
      baseMatch.createdAt = {};
      if (dateFrom) baseMatch.createdAt.$gte = new Date(dateFrom);
      if (dateTo) baseMatch.createdAt.$lte = new Date(dateTo);
    }

    const analytics = {};

    // Consistent definition of "Pending" for underwriters
    const pendingStatuses = ["under_review", "referred", "quoted", "pending_payment"];

    // Core Counts
    const [total, active, expired, pending, approved24h, rejected24h, riskExposure, financialStats] = await Promise.all([
      Policy.countDocuments(baseMatch),
      Policy.countDocuments({ ...baseMatch, status: "active" }),
      Policy.countDocuments({ ...baseMatch, status: "expired" }),
      Policy.countDocuments({ ...baseMatch, status: { $in: pendingStatuses } }),
      Policy.countDocuments({ ...baseMatch, status: "active", updatedAt: { $gte: last24h } }),
      Policy.countDocuments({ ...baseMatch, status: "rejected", updatedAt: { $gte: last24h } }),
      Policy.aggregate([
        { $match: { ...baseMatch, status: "active" } },
        { $group: { _id: null, total: { $sum: "$sumInsured" } } }
      ]),
      Policy.aggregate([
        { $match: { ...baseMatch, status: "active" } },
        { $group: { _id: null, total: { $sum: "$premiumBreakdown.totalPayable" } } }
      ])
    ]);

    // Calculate real Loss Ratio if Claim model is available
    let realLossRatio = "0%"; // Default fallback
    try {
      const Claim = mongoose.model('Claim');
      const claimsPaid = await Claim.aggregate([
        { $match: { status: "paid" } },
        { $group: { _id: null, total: { $sum: "$paidAmount" } } }
      ]);
      const totalPremium = financialStats[0]?.total || 0;
      const totalClaims = claimsPaid[0]?.total || 0;
      if (totalPremium > 0) {
        realLossRatio = `${((totalClaims / totalPremium) * 100).toFixed(0)}%`;
      }
    } catch (e) {
      console.warn("Claim model not yet accessible for analytics");
    }

    analytics.summary = {
      totalPolicies: total,
      activePolicies: active,
      expiredPolicies: expired,
      pendingReview: pending,
      approvedToday: approved24h,
      rejectedToday: rejected24h,
      totalRiskExposure: riskExposure[0]?.total || 0,
      inactivePolicies: total - active,
      lossRatio: realLossRatio
    };

    // Calculate Avg Turnaround (Last 30 days processed)
    const turnaroundRes = await Policy.aggregate([
      {
        $match: {
          ...baseMatch,
          status: { $in: ["active", "rejected"] },
          updatedAt: { $gte: moment().subtract(30, 'days').toDate() }
        }
      },
      { $project: { diff: { $subtract: ["$updatedAt", "$createdAt"] } } },
      { $group: { _id: null, avg: { $avg: "$diff" } } }
    ]);

    const avgMs = turnaroundRes[0]?.avg || 0;
    const avgHours = avgMs > 0 ? (avgMs / (1000 * 60 * 60)).toFixed(1) : "0";
    analytics.summary.avgTurnaround = `${avgHours}h`;

    // Grouping
    const groupByResults = await Policy.aggregate([
      { $match: baseMatch },
      { $group: { _id: `$${groupBy}`, count: { $sum: 1 }, totalPremium: { $sum: "$premiumBreakdown.totalPayable" }, totalSumInsured: { $sum: "$sumInsured" }, averagePremium: { $avg: "$premiumBreakdown.totalPayable" } } },
      { $sort: { count: -1 } }
    ]);
    analytics.groupBy = groupByResults;

    // Trends
    const dateFormat = period === "month" ? "%Y-%m" : period === "day" ? "%Y-%m-%d" : "%Y-%m-%d";
    const trendResults = await Policy.aggregate([
      { $match: baseMatch },
      { $group: { _id: { $dateToString: { format: dateFormat, date: "$createdAt" } }, count: { $sum: 1 }, totalPremium: { $sum: "$premiumBreakdown.totalPayable" }, totalSumInsured: { $sum: "$sumInsured" } } },
      { $sort: { "_id": 1 } },
      { $limit: 12 }
    ]);
    analytics.trends = trendResults;

    // High Risk Alerts
    const highRiskPolicies = await Policy.find({
      ...baseMatch,
      $or: [
        { sumInsured: { $gt: 5000000 } },
        { status: "referred" }
      ]
    }).limit(5).populate("customerId", "fullName").lean();

    analytics.highRiskAlerts = highRiskPolicies.map(p => ({
      id: p._id,
      type: p.sumInsured > 10000000 ? 'critical' : 'warning',
      message: p.status === 'referred' ? `Policy referred: ${p.statusReason || 'Risk check'}` : `High value policy: ${p.productName || p.lineOfBusiness}`,
      policyRef: p.policyNumber,
      amount: p.sumInsured
    }));

    res.json({ success: true, analytics, period, generatedAt: new Date() });
  } catch (error) {
    console.error("Analytics error:", error);
    res.status(500).json({ message: "Analytics generation failed", error: error.message });
  }
});

/**
 * @route GET /api/policies/expiring-soon
 * @desc Get policies expiring within specified days
 */
router.get("/expiring-soon", authMiddleware, async (req, res) => {
  try {
    const { days = 30, status = "active" } = req.query;
    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + parseInt(days));
    const query = { status, expiryDate: { $lte: expiryDate, $gte: new Date() } };
    if (req.user.role === "agent") query.agentId = req.user._id;
    else if (req.user.role === "customer") query.customerId = req.user._id;
    const policies = await Policy.find(query).select("policyNumber productName expiryDate premiumBreakdown.totalPayable customerId agentId").populate("customerId", "fullName email phone").populate("agentId", "fullName email").sort({ expiryDate: 1 });
    res.json({ success: true, count: policies.length, policies, days });
  } catch (error) {
    console.error("Expiring policies error:", error);
    res.status(500).json({ message: "Failed to fetch expiring policies", error: error.message });
  }
});

/**
 * @route GET /api/policies/dashboard-stats
 * @desc Get dashboard statistics for policies
 */
router.get("/dashboard-stats", authMiddleware, async (req, res) => {
  try {
    const baseMatch = {};
    if (req.user.role === "agent") baseMatch.agentId = req.user._id;
    else if (req.user.role === "customer") baseMatch.customerId = req.user._id;
    const [totalPolicies, activePolicies, expiredPolicies, pendingPolicies, totalPremium, monthlyPremium, expiringThisMonth] = await Promise.all([
      Policy.countDocuments(baseMatch),
      Policy.countDocuments({ ...baseMatch, status: "active" }),
      Policy.countDocuments({ ...baseMatch, status: "expired" }),
      Policy.countDocuments({ ...baseMatch, status: { $in: ["draft", "quoted", "pending_payment"] } }),
      Policy.aggregate([{ $match: baseMatch }, { $group: { _id: null, total: { $sum: "$premiumBreakdown.totalPayable" } } }]),
      Policy.aggregate([{ $match: { ...baseMatch, createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } } }, { $group: { _id: null, total: { $sum: "$premiumBreakdown.totalPayable" } } }]),
      Policy.countDocuments({ ...baseMatch, status: "active", expiryDate: { $lte: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), $gte: new Date() } })
    ]);
    res.json({ success: true, stats: { totalPolicies, activePolicies, expiredPolicies, pendingPolicies, totalPremium: totalPremium[0]?.total || 0, monthlyPremium: monthlyPremium[0]?.total || 0, expiringThisMonth, activeRate: totalPolicies > 0 ? (activePolicies / totalPolicies * 100).toFixed(1) : 0 }, generatedAt: new Date() });
  } catch (error) {
    console.error("Dashboard stats error:", error);
    res.status(500).json({ message: "Failed to generate dashboard stats", error: error.message });
  }
});

/**
 * @route GET /api/policies/export
 * @desc Export policies to CSV/Excel
 */
router.get("/export", authMiddleware, async (req, res) => {
  try {
    const { format = "csv", status, lineOfBusiness, dateFrom, dateTo, fields = "policyNumber,productName,status,inceptionDate,expiryDate,sumInsured,premiumBreakdown.totalPayable" } = req.query;
    const query = {};
    if (req.user.role === "agent") query.agentId = req.user._id;
    else if (req.user.role === "customer") query.customerId = req.user._id;
    if (status) query.status = status;
    if (lineOfBusiness) query.lineOfBusiness = lineOfBusiness;
    if (dateFrom || dateTo) {
      query.inceptionDate = {};
      if (dateFrom) query.inceptionDate.$gte = new Date(dateFrom);
      if (dateTo) query.inceptionDate.$lte = new Date(dateTo);
    }
    const policies = await Policy.find(query).select(fields.split(',').join(' ')).populate("customerId", "fullName email").populate("agentId", "fullName").limit(10000);
    if (format === "csv") {
      const csvFields = fields.split(',');
      const csvData = [csvFields.join(','), ...policies.map(policy => csvFields.map(field => `"${String(getNestedProperty(policy, field) || '').replace(/"/g, '""')}"`).join(','))].join('\n');
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="policies.csv"');
      res.send(csvData);
    } else if (format === "excel") {
      const ExcelJS = await import("exceljs");
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Policies');
      const fieldHeaders = fields.split(',');
      worksheet.addRow(fieldHeaders);
      policies.forEach(policy => worksheet.addRow(fieldHeaders.map(field => getNestedProperty(policy, field))));
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="policies.xlsx"');
      await workbook.xlsx.write(res);
      res.end();
    }
  } catch (error) {
    console.error("Export error:", error);
    res.status(500).json({ message: "Export failed", error: error.message });
  }
});

router.get("/:id", authMiddleware, async (req, res) => {
  try {
    console.log(`[DEBUG] GET /policies/${req.params.id} - Request by: ${req.user.email}`);

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      console.warn(`[DEBUG] Invalid Policy ID format: ${req.params.id}`);
      return res.status(400).json({ message: "Invalid Policy ID format" });
    }

    const policy = await Policy.findById(req.params.id)
      .populate("customerId", "fullName email phone")
      .populate("paymentReceipt.verifiedBy", "fullName role")
      .populate("statusChangedBy", "fullName role")
      .populate("metadata.proposedBy", "fullName role");

    if (!policy) {
      console.warn(`[DEBUG] Policy not found in DB: ${req.params.id}`);
      return res.status(404).json({ message: "Policy not found" });
    }

    console.log(`[DEBUG] Policy found: ${policy.policyNumber}, Owner ID: ${policy.customerId?._id || 'NULL'}`);

    if (!policy.customerId) {
      console.error(`[DEBUG] Policy ${req.params.id} is orphaned (no customerId)`);
      return res.status(404).json({ message: "Policy has no associated owner" });
    }

    // Authorization: User ID matches or Admin/Agent/Officer/Underwriter
    const isOwner = policy.customerId._id.toString() === req.user._id.toString();
    const isAdmin = ["admin", "agent", "claim_officer", "underwriter", "supervisor", "manager"].includes(req.user.role);

    console.log(`[DEBUG] Auth Check - isOwner: ${isOwner}, isAdmin: ${isAdmin}`);

    if (!isOwner && !isAdmin) {
      console.warn(`[DEBUG] Unauthorized access attempt to policy ${req.params.id} by ${req.user.email}`);
      return res.status(403).json({ message: "Not authorized to view this policy" });
    }

    res.json({ success: true, policy });
  } catch (error) {
    console.error("[DEBUG] Error in GET /policies/:id:", error);
    res.status(500).json({ message: "Fetch Error", error: error.message });
  }
});


/**
 * @route POST /api/policies
 * @desc Create a new Policy (Proposal/Draft/Quoted)
 */
router.post("/", authMiddleware, async (req, res) => {
  try {
    const { lineOfBusiness, productName, sumInsured, riskDetails, inceptionDate, expiryDate, paymentFrequency } = req.body;

    // Recalculate quote to ensure integrity
    const quote = ratingEngine.generateQuote(lineOfBusiness, riskDetails, parseFloat(sumInsured));

    const year = new Date().getFullYear();
    const sequence = Math.floor(Math.random() * 1000000).toString().padStart(6, '0');
    const lobCode = lineOfBusiness.substring(0, 4).toUpperCase();
    const policyNumber = `${lobCode}-${year}-${sequence}`;

    const policy = new Policy({
      policyNumber,
      lineOfBusiness,
      subLineOfBusiness: riskDetails.usage || riskDetails.propertyType || "Standard",
      productCode: `PRD-${lineOfBusiness.toUpperCase()}`,
      productName,
      productVersion: "1.0",
      customerId: req.body.customerId || req.user._id,
      agentId: req.user.role === 'agent' ? req.user._id : undefined,
      createdBy: req.user._id,
      status: "under_review",
      subStatus: "awaiting_initial_review",
      statusReason: "Policy Created - Awaiting Underwriter Review",
      inceptionDate: inceptionDate ? new Date(inceptionDate) : new Date(),
      effectiveDate: inceptionDate ? new Date(inceptionDate) : new Date(), // Required field fix
      expiryDate: expiryDate ? new Date(expiryDate) : new Date(new Date().setFullYear(new Date().getFullYear() + 1)),
      sumInsured,
      premiumBreakdown: quote,
      paymentPlan: {
        frequency: paymentFrequency || 'single',
        installments: [
          {
            installmentNumber: 1,
            dueDate: inceptionDate ? new Date(inceptionDate) : new Date(),
            amount: quote.totalPayable,
            status: 'pending'
          }
        ]
      },

      // Dynamic mapping
      riskDetailsMotor: lineOfBusiness === 'motor' ? {
        make: riskDetails.make || 'Toyota',
        model: riskDetails.model || 'Corolla',
        yearOfManufacture: riskDetails.yearOfManufacture || 2022,
        usage: riskDetails.usage || 'private',
        engineNumber: `ENG-MOCK-${Math.floor(Math.random() * 10000)}`,
        chassisNumber: `CHS-MOCK-${Math.floor(Math.random() * 10000)}`,
        plateNumber: `ETH-${Math.floor(Math.random() * 10000)}`,
        seatingCapacity: 5
      } : undefined,
      riskDetailsProperty: lineOfBusiness === 'property' ? {
        propertyType: riskDetails.propertyType || 'residential',
        constructionType: riskDetails.constructionType || 'concrete',
        location: { region: 'Addis Ababa', city: 'Addis Ababa' }
      } : undefined,
      riskDetailsLife: lineOfBusiness === 'life' ? {
        lifeAssured: {
          name: req.user.fullName,
          dateOfBirth: new Date(Date.now() - 30 * 365 * 24 * 3600 * 1000),
          gender: 'male'
        },
        coverageDetails: { sumAssured: sumInsured, premiumType: 'term_life' }
      } : undefined,
    });

    await policy.save();

    // Trigger Notification
    try {
      if (typeof NotificationService !== 'undefined') {
        await NotificationService.notifyPolicyPurchase(policy, req.user);
      }
    } catch (notifyError) {
      console.error("Failed to send purchase notifications:", notifyError);
    }

    // Actually, I can use the tool to replace the import section too. But for this block:

    // Wait, I can't put import statement in the middle of code. 
    // I will just assume I added it or I will add it now in a separate call? 
    // I'll do it cleanly. First add imports, then add triggers.

    // Let's add the trigger logic first, assuming import will be there.
    // Actually, I'll use full path for now if supported? No.
    // I will add the import at the top of the file in the next step.

    res.status(201).json({ success: true, policy });

  } catch (error) {
    console.error("Policy Creation Error:", error);
    res.status(500).json({ message: "Failed to create policy", error: error.message });
  }
});

/**
 * @route PUT /api/policies/:id/activate
 * @desc Activate a policy (Manual or Post-Payment)
 */
router.put("/:id/activate", authMiddleware, roleMiddleware(["admin", "agent", "underwriter"]), async (req, res) => {
  try {
    const policy = await Policy.findById(req.params.id);
    if (!policy) return res.status(404).json({ message: "Policy not found" });

    policy.status = "active";
    policy.statusReason = "Payment Received / Manual Activation";
    policy.effectiveDate = new Date();

    // Ensure document placeholders if needed
    // policy.documents.push(...)

    await policy.save();

    await NotificationService.send(policy.customerId._id || policy.customerId, 'success', {
      title: 'Policy Activated',
      message: `Your policy ${policy.policyNumber} is now active.`,
      link: `/dashboard/policies/${policy._id}`,
      relatedId: policy._id,
      relatedModel: 'Policy'
    }, ['in-app', 'email', 'sms']);

    res.json({ success: true, message: "Policy Activated", policy });
  } catch (error) {
    res.status(500).json({ message: "Activation Failed", error: error.message });
  }
});

/**
 * @route POST /api/policies/:id/renew
 * @desc Renew an existing policy
 */
router.post("/:id/renew", authMiddleware, async (req, res) => {
  try {
    const oldPolicy = await Policy.findById(req.params.id);
    if (!oldPolicy) return res.status(404).json({ message: "Original Policy not found" });

    // Calculate new dates
    const newInception = new Date(oldPolicy.expiryDate);
    const newExpiry = new Date(oldPolicy.expiryDate);
    newExpiry.setFullYear(newExpiry.getFullYear() + 1);

    // Recalculate premium (maybe rates changed)
    // For simplicity, using same details. In real world, might ask for updates.
    // Assuming LOB and Risk Details specific logic...
    let riskDetails = oldPolicy.riskDetailsMotor || oldPolicy.riskDetailsProperty || {}; // Simplification
    const quote = ratingEngine.generateQuote(oldPolicy.lineOfBusiness, riskDetails, oldPolicy.sumInsured);

    const year = new Date().getFullYear();
    const sequence = Math.floor(Math.random() * 100000).toString().padStart(6, '0');
    const newPolicyNumber = `REN-${oldPolicy.lineOfBusiness.substr(0, 3).toUpperCase()}-${year}-${sequence}`;

    const newPolicy = new Policy({
      ...oldPolicy.toObject(),
      _id: undefined,
      createdAt: undefined,
      updatedAt: undefined,
      policyNumber: newPolicyNumber,
      previousPolicyNumber: oldPolicy.policyNumber,
      status: "pending_payment", // Renewal starts as pending
      statusReason: "Renewal Draft",
      inceptionDate: newInception,
      expiryDate: newExpiry,
      premiumBreakdown: quote,
      issueDate: new Date()
    });

    await newPolicy.save();
    res.status(201).json({ success: true, message: "Renewal Draft Created", policy: newPolicy });

  } catch (error) {
    res.status(500).json({ message: "Renewal Failed", error: error.message });
  }
});

/**
 * @route PUT /api/policies/:id/cancel
 * @desc Cancel a policy
 */
router.put("/:id/cancel", authMiddleware, async (req, res) => {
  try {
    const { reason } = req.body;
    const policy = await Policy.findById(req.params.id);

    if (!policy) return res.status(404).json({ message: "Policy not found" });

    // Auth check: Owner or Admin/Agent
    const isOwner = policy.customerId.toString() === req.user._id.toString();
    const isAdmin = ["admin", "agent"].includes(req.user.role);

    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: "Not authorized" });
    }

    policy.status = "cancelled";
    policy.statusReason = reason || "Customer Request";
    policy.statusChangedBy = req.user._id;
    policy.statusChangedAt = new Date();

    // In real world, calculate refund...

    await policy.save();
    res.json({ success: true, message: "Policy Cancelled", policy });

  } catch (error) {
    res.status(500).json({ message: "Cancellation Failed", error: error.message });
  }
});




/**
 * @route POST /api/policies/:id/documents
 * @desc Upload documents for a policy
 */
router.post("/:id/documents", authMiddleware, upload.array("documents", 10), async (req, res) => {
  try {
    const policy = await Policy.findById(req.params.id);

    if (!policy) {
      return res.status(404).json({ message: "Policy not found" });
    }

    // Authorization check
    const isOwner = policy.customerId.toString() === req.user._id.toString();
    const isAgent = policy.agentId?.toString() === req.user._id.toString();
    const isAdmin = ["admin", "agent", "claim_officer"].includes(req.user.role);

    if (!isOwner && !isAgent && !isAdmin) {
      return res.status(403).json({ message: "Not authorized" });
    }

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ message: "No files uploaded" });
    }

    const uploadedDocuments = [];

    for (const file of req.files) {
      const documentData = {
        documentId: `DOC-${policy.policyNumber}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        name: file.originalname,
        originalName: file.originalname,
        url: `/uploads/policies/${req.user._id}/${file.filename}`,
        publicId: file.filename,
        mimeType: file.mimetype,
        size: file.size,
        category: req.body.category || "general",
        uploadedAt: new Date(),
        uploadedBy: req.user._id,
        tags: req.body.tags ? req.body.tags.split(',') : []
      };

      policy.documents.push(documentData);
      uploadedDocuments.push(documentData);
    }

    await policy.save();

    res.json({
      success: true,
      message: `Uploaded ${uploadedDocuments.length} document(s)`,
      documents: uploadedDocuments
    });

  } catch (error) {
    console.error("Document upload error:", error);
    res.status(500).json({ message: "Document upload failed", error: error.message });
  }
});

/**
 * @route DELETE /api/policies/:id/documents/:documentId
 * @desc Delete a policy document
 */
router.delete("/:id/documents/:documentId", authMiddleware, async (req, res) => {
  try {
    const policy = await Policy.findById(req.params.id);

    if (!policy) {
      return res.status(404).json({ message: "Policy not found" });
    }

    // Find and remove document
    const documentIndex = policy.documents.findIndex(doc => doc.documentId === req.params.documentId);

    if (documentIndex === -1) {
      return res.status(404).json({ message: "Document not found" });
    }

    const document = policy.documents[documentIndex];

    // Authorization check
    const canDelete = document.uploadedBy.toString() === req.user._id.toString() ||
      ["admin", "agent"].includes(req.user.role);

    if (!canDelete) {
      return res.status(403).json({ message: "Not authorized to delete this document" });
    }

    // Remove file from filesystem
    const fs = await import("fs");
    const path = await import("path");
    const filePath = path.join(__dirname, "..", "uploads", "policies", req.user._id, document.publicId);

    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    // Remove from policy
    policy.documents.splice(documentIndex, 1);
    await policy.save();

    res.json({
      success: true,
      message: "Document deleted successfully"
    });

  } catch (error) {
    console.error("Document deletion error:", error);
    res.status(500).json({ message: "Document deletion failed", error: error.message });
  }
});

/**
 * @route POST /api/policies/:id/notes
 * @desc Add a note to a policy
 */
router.post("/:id/notes", authMiddleware, async (req, res) => {
  try {
    const { content, category = "general", isPrivate = false, isImportant = false, tags = [] } = req.body;

    if (!content || content.trim().length === 0) {
      return res.status(400).json({ message: "Note content is required" });
    }

    const policy = await Policy.findById(req.params.id);

    if (!policy) {
      return res.status(404).json({ message: "Policy not found" });
    }

    // Authorization check
    const isOwner = policy.customerId.toString() === req.user._id.toString();
    const isAgent = policy.agentId?.toString() === req.user._id.toString();
    const isAdmin = ["admin", "agent", "claim_officer"].includes(req.user.role);

    if (!isOwner && !isAgent && !isAdmin) {
      return res.status(403).json({ message: "Not authorized" });
    }

    const noteId = `NOTE-${policy.policyNumber}-${Date.now()}`;
    const note = {
      noteId,
      content: content.trim(),
      category,
      author: req.user._id,
      isPrivate,
      isImportant,
      tags: Array.isArray(tags) ? tags : tags.split(',').map(t => t.trim())
    };

    policy.notes.push(note);
    await policy.save();

    // Populate author details
    await policy.populate('notes.author', 'fullName role');

    res.status(201).json({
      success: true,
      note: policy.notes[policy.notes.length - 1]
    });

  } catch (error) {
    console.error("Note creation error:", error);
    res.status(500).json({ message: "Failed to add note", error: error.message });
  }
});

/**
 * @route PUT /api/policies/:id/notes/:noteId
 * @desc Update a policy note
 */
router.put("/:id/notes/:noteId", authMiddleware, async (req, res) => {
  try {
    const { content, category, isPrivate, isImportant, tags } = req.body;

    const policy = await Policy.findById(req.params.id);

    if (!policy) {
      return res.status(404).json({ message: "Policy not found" });
    }

    const note = policy.notes.id(req.params.noteId);

    if (!note) {
      return res.status(404).json({ message: "Note not found" });
    }

    // Authorization check
    const canEdit = note.author.toString() === req.user._id.toString() ||
      ["admin", "supervisor"].includes(req.user.role);

    if (!canEdit) {
      return res.status(403).json({ message: "Not authorized to edit this note" });
    }

    // Update note
    if (content !== undefined) note.content = content.trim();
    if (category !== undefined) note.category = category;
    if (isPrivate !== undefined) note.isPrivate = isPrivate;
    if (isImportant !== undefined) note.isImportant = isImportant;
    if (tags !== undefined) note.tags = Array.isArray(tags) ? tags : tags.split(',').map(t => t.trim());

    note.updatedAt = new Date();

    await policy.save();

    res.json({
      success: true,
      note
    });

  } catch (error) {
    console.error("Note update error:", error);
    res.status(500).json({ message: "Failed to update note", error: error.message });
  }
});

/**
 * @route POST /api/policies/:id/endorse
 * @desc Create an endorsement for a policy
 */
router.post("/:id/endorse", authMiddleware, roleMiddleware(["admin", "agent"]), async (req, res) => {
  try {
    const {
      type,
      description,
      premiumAdjustment = 0,
      sumInsuredAdjustment = 0,
      effectiveDate = new Date(),
      oldValues = {},
      newValues = {}
    } = req.body;

    const policy = await Policy.findById(req.params.id);

    if (!policy) {
      return res.status(404).json({ message: "Policy not found" });
    }

    if (policy.status !== "active") {
      return res.status(400).json({ message: "Only active policies can be endorsed" });
    }

    // Generate endorsement
    const endorsement = policy.generateEndorsement({
      type,
      description,
      premiumAdjustment,
      sumInsuredAdjustment,
      issuedBy: req.user._id,
      effectiveDate,
      oldValues,
      newValues
    });

    // Update policy with new values
    if (Object.keys(newValues).length > 0) {
      Object.assign(policy, newValues);
    }

    // Adjust premium and sum insured
    if (premiumAdjustment !== 0) {
      policy.premiumBreakdown.totalPayable += premiumAdjustment;
    }

    if (sumInsuredAdjustment !== 0) {
      policy.sumInsured += sumInsuredAdjustment;
    }

    await policy.save();

    // Invalidate cache
    const { cacheUtils } = await import("../middleware/cache.js");
    await cacheUtils.invalidatePolicyCaches(policy._id);

    res.json({
      success: true,
      message: "Endorsement created successfully",
      endorsement,
      policy: {
        policyNumber: policy.policyNumber,
        status: policy.status,
        sumInsured: policy.sumInsured,
        totalPayable: policy.premiumBreakdown.totalPayable
      }
    });

  } catch (error) {
    console.error("Endorsement error:", error);
    res.status(500).json({ message: "Endorsement creation failed", error: error.message });
  }
});

/**
 * @route POST /api/policies/:id/renew
 * @desc Renew an existing policy
 */
router.post("/:id/renew", authMiddleware, async (req, res) => {
  try {
    const renewalData = req.body;
    const oldPolicy = await Policy.findById(req.params.id);

    if (!oldPolicy) {
      return res.status(404).json({ message: "Policy not found" });
    }

    // Authorization check
    const isOwner = oldPolicy.customerId.toString() === req.user._id.toString();
    const isAgent = oldPolicy.agentId?.toString() === req.user._id.toString();
    const isAdmin = ["admin", "agent"].includes(req.user.role);

    if (!isOwner && !isAgent && !isAdmin) {
      return res.status(403).json({ message: "Not authorized" });
    }

    // Calculate renewal dates
    const newInception = new Date(oldPolicy.expiryDate);
    const newExpiry = new Date(oldPolicy.expiryDate);
    newExpiry.setFullYear(newExpiry.getFullYear() + 1);

    // Calculate new premium
    const riskDetails = oldPolicy.riskDetailsMotor || oldPolicy.riskDetailsProperty ||
      oldPolicy.riskDetailsMarine || oldPolicy.riskDetailsLife || {};

    const renewalPremium = oldPolicy.calculateRenewalPremium({
      inflationRate: renewalData.inflationRate,
      ncbYears: renewalData.ncbYears
    });

    // Create renewal
    const renewal = oldPolicy.createRenewal({
      newExpiryDate: newExpiry,
      renewalPremium: renewalPremium.netPremium,
      reason: renewalData.reason,
      renewedBy: req.user._id
    });

    // Generate new policy number for renewal
    const year = new Date().getFullYear();
    const sequence = Math.floor(Math.random() * 100000).toString().padStart(6, '0');
    const newPolicyNumber = `REN-${oldPolicy.lineOfBusiness.substr(0, 3).toUpperCase()}-${year}-${sequence}`;

    // Create new policy record
    const newPolicy = new Policy({
      ...oldPolicy.toObject(),
      _id: undefined,
      createdAt: undefined,
      updatedAt: undefined,
      policyNumber: newPolicyNumber,
      previousPolicyNumber: oldPolicy.policyNumber,
      status: "pending_payment",
      statusReason: "Renewal Created",
      inceptionDate: newInception,
      expiryDate: newExpiry,
      premiumBreakdown: {
        ...oldPolicy.premiumBreakdown,
        netPremium: renewalPremium.netPremium,
        grossPremium: renewalPremium.grossPremium,
        totalPayable: renewalPremium.estimatedTotal
      },
      renewalNumber: oldPolicy.renewalNumber + 1,
      issueDate: new Date(),
      endorsements: [], // Fresh endorsements array
      notes: [{
        content: `Policy renewed from ${oldPolicy.policyNumber}`,
        author: req.user._id,
        category: "renewal",
        createdAt: new Date()
      }]
    });

    await newPolicy.save();

    // Update old policy status
    oldPolicy.status = "expired";
    oldPolicy.statusReason = "Renewed";
    await oldPolicy.save();

    res.status(201).json({
      success: true,
      message: "Policy renewed successfully",
      oldPolicy: {
        policyNumber: oldPolicy.policyNumber,
        status: oldPolicy.status
      },
      newPolicy: {
        policyNumber: newPolicy.policyNumber,
        inceptionDate: newPolicy.inceptionDate,
        expiryDate: newPolicy.expiryDate,
        premium: newPolicy.premiumBreakdown.totalPayable
      }
    });

  } catch (error) {
    console.error("Renewal error:", error);
    res.status(500).json({ message: "Policy renewal failed", error: error.message });
  }
});



/**
 * @route POST /api/policies/import
 * @desc Import policies from CSV/Excel
 */
router.post("/import", authMiddleware, roleMiddleware(["admin", "agent"]), upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "No file uploaded" });
    }

    const fs = await import("fs");
    const path = await import("path");
    const ExcelJS = await import("exceljs");

    const filePath = path.join(__dirname, "..", "uploads", "temp", req.file.filename);
    const workbook = new ExcelJS.Workbook();

    await workbook.xlsx.readFile(filePath);

    const worksheet = workbook.getWorksheet(1);
    const headers = [];
    const policies = [];

    // Read headers
    worksheet.getRow(1).eachCell((cell, colNumber) => {
      headers[colNumber - 1] = cell.value;
    });

    // Read data rows
    for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber++) {
      const row = worksheet.getRow(rowNumber);
      const policyData = {};

      headers.forEach((header, index) => {
        const cellValue = row.getCell(index + 1).value;
        policyData[header] = cellValue;
      });

      if (policyData.customerId && policyData.lineOfBusiness) {
        policies.push(policyData);
      }
    }

    // Clean up uploaded file
    fs.unlinkSync(filePath);

    // Process policies in batches
    const batchSize = 10;
    const results = {
      successful: [],
      failed: []
    };

    for (let i = 0; i < policies.length; i += batchSize) {
      const batch = policies.slice(i, i + batchSize);

      for (const policyData of batch) {
        try {
          // Generate quote and create policy
          const riskDetails = {
            // Map Excel columns to risk details
          };

          const quote = ratingEngine.generateQuote(policyData.lineOfBusiness, riskDetails, policyData.sumInsured);

          const year = new Date().getFullYear();
          const sequence = Math.floor(Math.random() * 100000).toString().padStart(6, '0');
          const policyNumber = `IMP-${policyData.lineOfBusiness.substr(0, 3).toUpperCase()}-${year}-${sequence}`;

          const policy = new Policy({
            policyNumber,
            ...policyData,
            premiumBreakdown: quote,
            status: "draft",
            createdBy: req.user._id,
            metadata: {
              ...policyData.metadata,
              source: "import",
              importedBy: req.user._id,
              importedAt: new Date()
            }
          });

          await policy.save();
          results.successful.push(policy.policyNumber);

        } catch (error) {
          results.failed.push({
            data: policyData,
            error: error.message
          });
        }
      }
    }

    res.json({
      success: true,
      message: `Imported ${results.successful.length} policies, ${results.failed.length} failed`,
      results
    });

  } catch (error) {
    console.error("Import error:", error);
    res.status(500).json({ message: "Import failed", error: error.message });
  }
});


/**
 * @route PATCH /api/policies/:id/attach-receipt
 * @desc Customer/Agent uploads a payment receipt for verification
 */
router.patch("/:id/attach-receipt", authMiddleware, upload.single("receipt"), async (req, res) => {
  try {
    const policy = await Policy.findById(req.params.id);
    if (!policy) return res.status(404).json({ message: "Policy not found" });

    // Auth checkout
    const isOwner = policy.customerId.toString() === req.user._id.toString();
    const isAgent = policy.agentId?.toString() === req.user._id.toString();
    if (!isOwner && !isAgent && req.user.role !== 'admin') {
      return res.status(403).json({ message: "Unauthorized" });
    }

    if (!req.file) {
      return res.status(400).json({ message: "Please upload a receipt file" });
    }

    policy.paymentReceipt = {
      url: `/uploads/policies/${req.user._id.toString()}/${req.file.filename}`,
      uploadedAt: new Date(),
    };
    policy.status = "under_review";
    policy.subStatus = "payment_verification";
    policy.statusReason = "Awaiting Final Activation - Payment Receipt Uploaded";

    // Create a Payment record in 'processing' status
    const payment = new Payment({
      transactionId: Payment.generateTransactionId(),
      policyId: policy._id,
      userId: policy.customerId.toString(),
      amount: policy.premiumBreakdown.totalPayable,
      description: `Premium payment for policy ${policy.policyNumber}`,
      paymentType: 'premium',
      paymentPurpose: 'new_policy',
      status: 'processing',
      paymentDate: new Date(),
      paymentMethod: { type: 'bank_transfer', provider: 'Manual' },
      paymentGateway: 'manual',
      metadata: { createdBy: req.user._id }
    });

    try {
      console.log("[DEBUG] Attempting to save payment record:", payment.toObject());
      await payment.save();
    } catch (saveErr) {
      console.error("[CRITICAL] Payment save failed during receipt attach. Validation errors:", saveErr.errors || saveErr);
      throw new Error(`Payment record creation failed: ${saveErr.message}`);
    }

    await policy.save();

    // Notify Underwriters
    try {
      const underwriters = await User.find({ role: 'underwriter', isActive: true });
      for (const uw of underwriters) {
        await NotificationService.send(uw._id, 'policy_receipt', {
          title: "New Payment Receipt",
          message: `Customer ${req.user.fullName} uploaded a receipt for policy ${policy.policyNumber}. Review it now.`,
          link: `/dashboard/policies/${policy._id}`
        });
      }
    } catch (err) { console.error("UW Notification failed", err); }

    res.json({ success: true, message: "Receipt uploaded successfully. Your policy is now under review for activation.", policy });
  } catch (error) {
    res.status(500).json({ message: "Upload failed", error: error.message });
  }
});

/**
 * @route PATCH /api/policies/:id/propose-premium
 * @desc Officer proposes a premium adjustment
 */
router.patch("/:id/propose-premium", authMiddleware, roleMiddleware(["admin", "underwriter", "claim_officer"]), async (req, res) => {
  try {
    const { newPremium, reason } = req.body;
    const policy = await Policy.findById(req.params.id);
    if (!policy) return res.status(404).json({ message: "Policy not found" });

    // Store proposal in subStatus and meta
    policy.status = "under_review";
    policy.subStatus = "premium_proposal";
    policy.statusReason = reason || "Underwriter suggested a premium adjustment";
    policy.statusChangedBy = req.user._id;
    policy.statusChangedAt = new Date();

    // Temporarily store the proposed value
    const currentMeta = policy.metadata ? policy.metadata.toObject() : {};
    policy.metadata = {
      ...currentMeta,
      proposedNetPremium: newPremium,
      proposalDate: new Date(),
      proposalReason: reason,
      proposedBy: req.user._id
    };
    policy.markModified('metadata');

    await policy.save();

    await policy.save();

    // Notify Customer
    try {
      await NotificationService.send(policy.customerId, 'info', {
        title: "Premium Adjustment Proposed",
        message: `Our underwriting team has reviewed your policy and suggested an updated premium. Please review and accept to continue.`,
        link: `/dashboard/policies/${policy._id}`
      });
    } catch (err) { console.error("Proposal notification failed", err); }

    res.json({ success: true, message: "Premium proposal sent to customer", policy });
  } catch (error) {
    res.status(500).json({ message: "Proposal failed", error: error.message });
  }
});

/**
 * @route PATCH /api/policies/:id/status
 * @desc Generic status update (Refer/Reject) from Admin/Officer
 */
/**
 * @route PATCH /api/policies/:id/status
 * @desc Generic status update (Refer/Reject/Cancel)
 */
router.patch("/:id/status", authMiddleware, roleMiddleware(["admin", "underwriter", "claim_officer", "agent", "customer"]), async (req, res) => {
  try {
    const { status, statusReason } = req.body;
    const policy = await Policy.findById(req.params.id);
    if (!policy) return res.status(404).json({ message: "Policy not found" });

    // Authorization & Validation
    if (req.user.role === 'customer') {
      if (policy.customerId.toString() !== req.user._id.toString()) {
        return res.status(403).json({ message: "Unauthorized" });
      }
      if (status !== 'cancelled') {
        return res.status(403).json({ message: "Customers can only cancel/reject policies" });
      }
    }

    // Store previous status for history
    const oldStatus = policy.status;

    policy.status = status;
    if (statusReason) policy.statusReason = statusReason;

    policy.statusChangedBy = req.user._id;
    policy.statusChangedAt = new Date();

    if (status === 'cancelled' || status === 'rejected') {
      // Clear any pending proposals if rejected/cancelled
      if (policy.metadata) {
        policy.metadata.proposedNetPremium = undefined;
        policy.markModified('metadata');
      }
    }

    await policy.save();

    // Notify Customer if status changed significantly
    if (['active', 'rejected', 'cancelled', 'referred'].includes(status)) {
      try {
        await NotificationService.send(policy.customerId, 'info', {
          title: `Policy Status Update: ${status.toUpperCase().replace('_', ' ')}`,
          message: `Your policy status has been updated to ${status}. Reason: ${statusReason || 'Administrative Action'}`,
          link: `/dashboard/policies/${policy._id}`
        });
      } catch (e) { console.error("Notification failed", e); }
    }

    res.json({ success: true, message: `Policy updated to ${status}`, policy });
  } catch (error) {
    res.status(500).json({ message: "Status update failed", error: error.message });
  }
});

/**
 * @route PATCH /api/policies/:id/approve-quote
 * @desc Officer approves the current premium as-is
 */
router.patch("/:id/approve-quote", authMiddleware, roleMiddleware(["admin", "underwriter", "claim_officer"]), async (req, res) => {
  try {
    const policy = await Policy.findById(req.params.id);
    if (!policy) return res.status(404).json({ message: "Policy not found" });

    policy.status = "pending_payment";
    policy.subStatus = "proposal_approved";
    policy.statusReason = "Premium approved by underwriter. Awaiting customer payment.";
    policy.statusChangedBy = req.user._id;
    policy.statusChangedAt = new Date();

    await policy.save();

    // Notify Customer
    try {
      await NotificationService.send(policy.customerId, 'success', {
        title: "Policy Review Complete!",
        message: `Our underwriting team has approved your policy quote. You can now proceed to payment to activate your coverage.`,
        link: `/dashboard/policies/${policy._id}`
      });
    } catch (err) { console.error("Approval notification failed", err); }

    res.json({ success: true, message: "Quote approved. User can now pay.", policy });
  } catch (error) {
    res.status(500).json({ message: "Approval failed", error: error.message });
  }
});

/**
 * @route PATCH /api/policies/:id/accept-premium
 * @desc Customer accepts the proposed premium adjustment
 */
router.patch("/:id/accept-premium", authMiddleware, async (req, res) => {
  try {
    const policy = await Policy.findById(req.params.id);
    if (!policy) return res.status(404).json({ message: "Policy not found" });

    if (policy.customerId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Unauthorized" });
    }

    if (policy.subStatus !== "premium_proposal") {
      return res.status(400).json({ message: "No active premium proposal found" });
    }

    const proposedAmount = policy.metadata.proposedNetPremium;
    if (!proposedAmount) return res.status(400).json({ message: "Proposed premium missing" });

    // Apply the new premium (Simple replacement for now)
    policy.premiumBreakdown.netPremium = proposedAmount;
    policy.premiumBreakdown.totalPayable = proposedAmount + (policy.premiumBreakdown.taxes?.vat || 0) + (policy.premiumBreakdown.fees?.adminFee || 0);

    policy.status = "pending_payment";
    policy.subStatus = "accepted_proposal";
    policy.statusReason = "Premium proposal accepted by customer. Awaiting payment.";
    policy.statusChangedBy = req.user._id;
    policy.statusChangedAt = new Date();

    await policy.save();

    res.json({ success: true, message: "Premium accepted. You can now proceed to payment.", policy });
  } catch (error) {
    res.status(500).json({ message: "Acceptance failed", error: error.message });
  }
});

/**
 * @route PATCH /api/policies/:id/activate
 * @desc Underwriter/Admin activates a policy after reviewing payment
 */
router.patch("/:id/activate", authMiddleware, roleMiddleware(["admin", "underwriter"]), async (req, res) => {
  try {
    const { notes } = req.body;
    const policy = await Policy.findById(req.params.id);
    if (!policy) return res.status(404).json({ message: "Policy not found" });

    policy.status = "active";
    policy.statusReason = "Policy Activated - Payment Verified";
    policy.issueDate = new Date();

    policy.paymentReceipt.verifiedBy = req.user._id;
    policy.paymentReceipt.verifiedAt = new Date();
    policy.paymentReceipt.notes = notes || "Payment verified by underwriter";

    await policy.save();

    // Mark associated payment as completed
    try {
      const payment = await Payment.findOne({ policyId: policy._id, status: 'processing' }).sort({ createdAt: -1 });
      if (payment) {
        payment.status = 'completed';
        payment.processedBy = req.user._id;
        payment.processedDate = new Date();
        await payment.save();
      }
    } catch (e) { console.error("Payment status update failed", e); }

    // Trigger Notifications
    try {
      await NotificationService.notifyPolicyActivation(policy, { _id: policy.customerId });

      // Also notify specific customer if populate fails in service
      await NotificationService.send(policy.customerId, 'success', {
        title: "Policy Activated! 🎊",
        message: `Your policy ${policy.policyNumber} is now active. You are officially covered by Tsehay Insurance.`,
        link: `/dashboard/policies/${policy._id}`
      });
    } catch (e) {
      console.error("Activation notification failed:", e.message);
    }

    res.json({ success: true, message: "Policy has been activated successfully.", policy });
  } catch (error) {
    res.status(500).json({ message: "Activation failed", error: error.message });
  }
});

// Helper function to get nested properties
function getNestedProperty(obj, path) {
  return path.split('.').reduce((current, key) => current?.[key], obj);
}

export default router;
