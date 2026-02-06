import mongoose from "mongoose";
import moment from "moment";

// Comprehensive Agent Schema for Insurance Portal
const commissionStructureSchema = new mongoose.Schema({
  lineOfBusiness: {
    type: String,
    enum: ["motor", "property", "medical", "life", "travel", "liability"],
    required: true
  },
  baseRate: { type: Number, required: true, min: 0, max: 1 }, // 0.05 = 5%
  overrideRate: { type: Number, default: 0, min: 0, max: 1 },
  renewalRate: { type: Number, default: 0, min: 0, max: 1 },
  volumeBonus: {
    threshold: Number, // Premium amount threshold
    bonusRate: { type: Number, min: 0, max: 1 }
  },
  effectiveDate: { type: Date, default: Date.now },
  expiryDate: Date
});

const targetSchema = new mongoose.Schema({
  period: {
    type: String,
    enum: ["monthly", "quarterly", "annual"],
    required: true
  },
  year: { type: Number, required: true },
  month: Number, // For monthly targets
  quarter: Number, // For quarterly targets
  targetType: {
    type: String,
    enum: ["premium", "policies", "clients", "claims"],
    required: true
  },
  targetValue: { type: Number, required: true },
  achievedValue: { type: Number, default: 0 },
  status: {
    type: String,
    enum: ["active", "achieved", "missed", "cancelled"],
    default: "active"
  },
  bonus: Number, // Bonus for achieving target
  createdAt: { type: Date, default: Date.now }
});

const clientSchema = new mongoose.Schema({
  clientId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  assignedDate: { type: Date, default: Date.now },
  relationshipType: {
    type: String,
    enum: ["primary", "secondary", "temporary"],
    default: "primary"
  },
  status: {
    type: String,
    enum: ["active", "inactive", "transferred"],
    default: "active"
  },
  notes: String,
  lastInteraction: Date
});

const agentSchema = new mongoose.Schema({
  // Basic Information
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    unique: true
  },
  agentId: {
    type: String,
    required: true,
    unique: true,
    match: /^AG-\d{4}-\d{6}$/
  },
  agentCode: String, // Short code for quick reference

  // Personal Information
  title: {
    type: String,
    enum: ["Mr", "Mrs", "Ms", "Dr", "Prof"]
  },
  dateOfBirth: Date,
  gender: {
    type: String,
    enum: ["male", "female", "other"]
  },
  nationality: { type: String, default: "Ethiopian" },
  maritalStatus: {
    type: String,
    enum: ["single", "married", "divorced", "widowed"]
  },

  // Contact Information
  phoneNumber: { type: String, required: true },
  alternatePhone: String,
  emergencyContact: {
    name: String,
    relationship: String,
    phone: String
  },

  // Address Information
  address: {
    street: String,
    city: String,
    region: { type: String, required: true },
    woreda: String,
    houseNumber: String,
    postalCode: String
  },
  workAddress: {
    street: String,
    city: String,
    region: String,
    woreda: String,
    houseNumber: String,
    postalCode: String
  },

  // Professional Information
  license: {
    number: { type: String, required: true, unique: true },
    issueDate: { type: Date, required: true },
    expiryDate: { type: Date, required: true },
    issuingAuthority: { type: String, default: "Insurance Commission" },
    status: {
      type: String,
      enum: ["active", "expired", "suspended", "revoked"],
      default: "active"
    }
  },

  employment: {
    joinDate: { type: Date, required: true },
    employmentType: {
      type: String,
      enum: ["permanent", "contract", "commission_only"],
      default: "permanent"
    },
    department: String,
    supervisor: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    subordinates: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    baseSalary: Number,
    employmentStatus: {
      type: String,
      enum: ["active", "inactive", "terminated", "resigned"],
      default: "active"
    }
  },

  // Business Information
  specialization: [{
    type: String,
    enum: ["motor", "property", "medical", "life", "travel", "liability", "corporate", "individual"]
  }],
  territories: [String], // Regions/locations they can operate in
  languages: [{
    language: String,
    proficiency: {
      type: String,
      enum: ["native", "fluent", "intermediate", "basic"]
    }
  }],

  // Commission Structure
  commissionStructure: [commissionStructureSchema],
  defaultCommissionRate: { type: Number, default: 0.05, min: 0, max: 1 },

  // Performance Metrics
  performance: {
    totalPolicies: { type: Number, default: 0 },
    activePolicies: { type: Number, default: 0 },
    totalPremium: { type: Number, default: 0 },
    monthlyPremium: { type: Number, default: 0 },
    quarterlyPremium: { type: Number, default: 0 },
    annualPremium: { type: Number, default: 0 },
    totalCommissions: { type: Number, default: 0 },
    monthlyCommissions: { type: Number, default: 0 },
    quarterlyCommissions: { type: Number, default: 0 },
    annualCommissions: { type: Number, default: 0 },
    totalClients: { type: Number, default: 0 },
    activeClients: { type: Number, default: 0 },
    claimsHandled: { type: Number, default: 0 },
    customerSatisfactionScore: { type: Number, min: 0, max: 5, default: 0 },
    retentionRate: { type: Number, min: 0, max: 100, default: 0 },
    lastPerformanceReview: Date,
    nextPerformanceReview: Date
  },

  // Targets and Goals
  targets: [targetSchema],

  // Client Management
  clients: [clientSchema],

  // Sales Pipeline
  pipeline: [{
    leadId: String,
    clientName: String,
    productType: String,
    expectedPremium: Number,
    stage: {
      type: String,
      enum: ["prospect", "quote", "proposal", "negotiation", "closed_won", "closed_lost"]
    },
    probability: { type: Number, min: 0, max: 100 },
    expectedCloseDate: Date,
    lastActivity: Date,
    notes: String
  }],

  // Commission History
  commissionHistory: [{
    period: {
      type: String,
      enum: ["monthly", "quarterly", "annual"],
      required: true
    },
    year: { type: Number, required: true },
    month: Number,
    quarter: Number,
    grossPremium: { type: Number, default: 0 },
    netCommission: { type: Number, default: 0 },
    adjustments: { type: Number, default: 0 },
    finalCommission: { type: Number, default: 0 },
    paidDate: Date,
    status: {
      type: String,
      enum: ["pending", "calculated", "paid", "adjusted"],
      default: "pending"
    }
  }],

  // Training and Certification
  training: [{
    courseName: { type: String, required: true },
    provider: String,
    completionDate: { type: Date, required: true },
    expiryDate: Date,
    certificateNumber: String,
    status: {
      type: String,
      enum: ["completed", "in_progress", "expired"],
      default: "completed"
    }
  }],

  // Status and Compliance
  status: {
    type: String,
    enum: ["active", "inactive", "suspended", "terminated", "on_leave"],
    default: "active"
  },
  suspensionDetails: {
    reason: String,
    startDate: Date,
    endDate: Date,
    liftedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    notes: String
  },

  // Marketing and Leads
  marketing: {
    leadSources: [String],
    campaignsParticipated: [{
      campaignName: String,
      startDate: Date,
      endDate: Date,
      leadsGenerated: Number,
      conversions: Number
    }],
    referralCode: String,
    referralCount: { type: Number, default: 0 },
    referralCommission: { type: Number, default: 0 }
  },

  // Communication Preferences
  communication: {
    preferredMethod: {
      type: String,
      enum: ["email", "phone", "sms", "in_person"],
      default: "email"
    },
    newsletterSubscription: { type: Boolean, default: true },
    marketingEmails: { type: Boolean, default: true },
    commissionStatements: { type: Boolean, default: true },
    performanceReports: { type: Boolean, default: true }
  },

  // Documents and Compliance
  documents: [{
    documentId: String,
    name: String,
    originalName: String,
    url: String,
    publicId: String,
    category: {
      type: String,
      enum: ["license", "certification", "contract", "id", "photo", "training", "compliance"]
    },
    uploadedAt: { type: Date, default: Date.now },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    verified: { type: Boolean, default: false },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    verifiedAt: Date,
    expiryDate: Date,
    tags: [String]
  }],

  // Activity Log
  activityLog: [{
    activityId: String,
    type: {
      type: String,
      enum: ["login", "policy_created", "claim_handled", "client_added", "commission_paid", "target_achieved"]
    },
    description: String,
    timestamp: { type: Date, default: Date.now },
    ipAddress: String,
    metadata: mongoose.Schema.Types.Mixed
  }],

  // Quality Assurance
  qualityMetrics: {
    auditScore: { type: Number, min: 0, max: 100 },
    lastAuditDate: Date,
    nextAuditDate: Date,
    correctiveActions: [{
      actionId: String,
      description: String,
      dueDate: Date,
      status: {
        type: String,
        enum: ["pending", "completed", "overdue"],
        default: "pending"
      },
      assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
    }]
  },

  // Metadata
  metadata: {
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    source: { type: String, enum: ["web", "mobile", "api", "import"], default: "web" },
    version: { type: Number, default: 1 },
    tags: [String],
    customFields: mongoose.Schema.Types.Mixed
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for performance
agentSchema.index({ region: 1, status: 1 });
agentSchema.index({ 'employment.supervisor': 1 });
agentSchema.index({ 'performance.totalPremium': -1 });
agentSchema.index({ createdAt: -1 });
agentSchema.index({ status: 1 });

// Virtuals
agentSchema.virtual('age').get(function () {
  if (!this.dateOfBirth) return null;
  return moment().diff(moment(this.dateOfBirth), 'years');
});

agentSchema.virtual('tenure').get(function () {
  if (!this.employment.joinDate) return null;
  return moment().diff(moment(this.employment.joinDate), 'years');
});

agentSchema.virtual('licenseExpiryDays').get(function () {
  if (!this.license.expiryDate) return null;
  return Math.ceil((this.license.expiryDate - Date.now()) / (1000 * 60 * 60 * 24));
});

agentSchema.virtual('isLicenseExpired').get(function () {
  return this.licenseExpiryDays < 0;
});

agentSchema.virtual('commissionRate').get(function () {
  // Return default rate or calculate based on current structure
  return this.defaultCommissionRate;
});

agentSchema.virtual('activeClientCount').get(function () {
  return this.clients.filter(client => client.status === 'active').length;
});

agentSchema.virtual('currentTargets').get(function () {
  const currentMonth = moment().month() + 1;
  const currentYear = moment().year();

  return this.targets.filter(target =>
    target.year === currentYear &&
    target.month === currentMonth &&
    target.status === 'active'
  );
});

agentSchema.virtual('targetAchievementRate').get(function () {
  const currentTargets = this.currentTargets;
  if (currentTargets.length === 0) return 0;

  const totalAchievement = currentTargets.reduce((sum, target) => {
    if (target.targetValue === 0) return sum;
    return sum + (target.achievedValue / target.targetValue);
  }, 0);

  return (totalAchievement / currentTargets.length) * 100;
});

// Pre-save middleware
agentSchema.pre('save', async function () {
  // Auto-generate agent ID if not provided
  if (!this.agentId && this.isNew) {
    const year = new Date().getFullYear();
    const sequence = Math.floor(Math.random() * 1000000).toString().padStart(6, '0');
    this.agentId = `AG-${year}-${sequence}`;
  }

  // Generate agent code if not provided
  if (!this.agentCode) {
    this.agentCode = this.agentId.split('-')[2]; // Last part of agent ID
  }

  // Update performance metrics
  if (this.isModified('clients')) {
    this.performance.totalClients = this.clients.length;
    this.performance.activeClients = this.clients.filter(c => c.status === 'active').length;
  }
});

// Instance methods
agentSchema.methods.addClient = function (clientData) {
  const existingClient = this.clients.find(c => c.clientId.toString() === clientData.clientId.toString());
  if (existingClient) {
    existingClient.status = 'active';
    existingClient.lastInteraction = new Date();
  } else {
    this.clients.push({
      clientId: clientData.clientId,
      assignedDate: new Date(),
      relationshipType: clientData.relationshipType || 'primary',
      status: 'active',
      notes: clientData.notes
    });
  }

  this.performance.totalClients = this.clients.length;
  this.performance.activeClients = this.clients.filter(c => c.status === 'active').length;

  return this.save();
};

agentSchema.methods.removeClient = function (clientId) {
  const clientIndex = this.clients.findIndex(c => c.clientId.toString() === clientId.toString());
  if (clientIndex > -1) {
    this.clients[clientIndex].status = 'inactive';
    this.performance.activeClients = this.clients.filter(c => c.status === 'active').length;
  }

  return this.save();
};

agentSchema.methods.updatePerformance = function (performanceData) {
  Object.assign(this.performance, performanceData);
  return this.save();
};

agentSchema.methods.addCommission = function (commissionData) {
  this.commissionHistory.push({
    period: commissionData.period,
    year: commissionData.year,
    month: commissionData.month,
    quarter: commissionData.quarter,
    grossPremium: commissionData.grossPremium,
    netCommission: commissionData.netCommission,
    adjustments: commissionData.adjustments || 0,
    finalCommission: commissionData.finalCommission,
    status: 'calculated'
  });

  this.performance.totalCommissions += commissionData.finalCommission;

  return this.save();
};

agentSchema.methods.setTarget = function (targetData) {
  this.targets.push({
    period: targetData.period,
    year: targetData.year,
    month: targetData.month,
    quarter: targetData.quarter,
    targetType: targetData.targetType,
    targetValue: targetData.targetValue,
    bonus: targetData.bonus
  });

  return this.save();
};

agentSchema.methods.updateTargetProgress = function (targetId, achievedValue) {
  const target = this.targets.id(targetId);
  if (target) {
    target.achievedValue = achievedValue;
    if (achievedValue >= target.targetValue) {
      target.status = 'achieved';
    }
  }

  return this.save();
};

agentSchema.methods.addActivity = function (activityData) {
  this.activityLog.unshift({
    activityId: `ACT-${this.agentId}-${this.activityLog.length + 1}`,
    type: activityData.type,
    description: activityData.description,
    timestamp: new Date(),
    ipAddress: activityData.ipAddress,
    metadata: activityData.metadata
  });

  // Keep only last 500 activities
  if (this.activityLog.length > 500) {
    this.activityLog = this.activityLog.slice(0, 500);
  }

  return this.save();
};

agentSchema.methods.suspend = function (reason, suspendedBy) {
  this.status = 'suspended';
  this.suspensionDetails = {
    reason,
    startDate: new Date(),
    liftedBy: suspendedBy
  };

  this.addActivity({
    type: 'suspension',
    description: `Agent suspended: ${reason}`,
    metadata: { suspendedBy, reason }
  });

  return this.save();
};

agentSchema.methods.reactivate = function (reactivatedBy) {
  this.status = 'active';
  if (this.suspensionDetails) {
    this.suspensionDetails.endDate = new Date();
  }

  this.addActivity({
    type: 'reactivation',
    description: 'Agent reactivated',
    metadata: { reactivatedBy }
  });

  return this.save();
};

agentSchema.methods.calculateCommission = function (premium, lineOfBusiness = 'motor') {
  let commissionRate = this.defaultCommissionRate;

  // Check if there's a specific commission structure for this line of business
  const specificStructure = this.commissionStructure.find(
    cs => cs.lineOfBusiness === lineOfBusiness &&
      (!cs.expiryDate || cs.expiryDate > new Date())
  );

  if (specificStructure) {
    commissionRate = specificStructure.baseRate;

    // Apply volume bonus if applicable
    if (specificStructure.volumeBonus &&
      this.performance.annualPremium >= specificStructure.volumeBonus.threshold) {
      commissionRate += specificStructure.volumeBonus.bonusRate;
    }
  }

  return premium * commissionRate;
};

agentSchema.methods.getMonthlyReport = function (month, year) {
  const monthlyCommissions = this.commissionHistory.filter(
    c => c.month === month && c.year === year
  );

  const monthlyTargets = this.targets.filter(
    t => t.month === month && t.year === year
  );

  return {
    agentId: this.agentId,
    month,
    year,
    totalCommissions: monthlyCommissions.reduce((sum, c) => sum + c.finalCommission, 0),
    totalPremium: monthlyCommissions.reduce((sum, c) => sum + c.grossPremium, 0),
    targets: monthlyTargets,
    targetAchievement: this.targetAchievementRate,
    activeClients: this.performance.activeClients,
    policiesSold: 0 // Would need to be calculated from policies
  };
};

agentSchema.methods.exportData = function (fields = []) {
  const exportableData = {
    basicInfo: {
      agentId: this.agentId,
      userId: this.userId,
      status: this.status,
      joinDate: this.employment.joinDate
    }
  };

  if (fields.includes('performance')) {
    exportableData.performance = this.performance;
  }

  if (fields.includes('commission')) {
    exportableData.commissionHistory = this.commissionHistory;
  }

  if (fields.includes('clients')) {
    exportableData.clients = this.clients;
  }

  if (fields.includes('targets')) {
    exportableData.targets = this.targets;
  }

  return exportableData;
};

// Static methods
agentSchema.statics.generateAgentId = function (year = null) {
  year = year || new Date().getFullYear();
  const sequence = Math.floor(Math.random() * 1000000).toString().padStart(6, '0');
  return `AG-${year}-${sequence}`;
};

agentSchema.statics.findActiveAgents = function () {
  return this.find({ status: 'active' });
};

agentSchema.statics.findAgentsByRegion = function (region) {
  return this.find({ 'address.region': region, status: 'active' });
};

agentSchema.statics.getAgentStats = async function () {
  const stats = await this.aggregate([
    { $match: { status: 'active' } },
    {
      $group: {
        _id: null,
        totalAgents: { $sum: 1 },
        totalClients: { $sum: '$performance.activeClients' },
        totalPremium: { $sum: '$performance.totalPremium' },
        totalCommissions: { $sum: '$performance.totalCommissions' },
        averageCommissionRate: { $avg: '$defaultCommissionRate' }
      }
    }
  ]);

  return stats[0] || {
    totalAgents: 0,
    totalClients: 0,
    totalPremium: 0,
    totalCommissions: 0,
    averageCommissionRate: 0
  };
};

agentSchema.statics.searchAgents = function (searchTerm, filters = {}) {
  const query = {
    $and: [
      {
        $or: [
          { agentId: new RegExp(searchTerm, 'i') },
          { 'license.number': new RegExp(searchTerm, 'i') }
        ]
      }
    ]
  };

  // Add filters
  if (filters.region) query.$and.push({ 'address.region': filters.region });
  if (filters.status) query.$and.push({ status: filters.status });
  if (filters.specialization) query.$and.push({ specialization: filters.specialization });

  return this.find(query).limit(50);
};

export default mongoose.model("Agent", agentSchema);
