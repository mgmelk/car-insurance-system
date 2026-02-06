import mongoose from "mongoose";
import moment from "moment";

// Comprehensive Claim Schema for Insurance Portal
const claimSchema = new mongoose.Schema({
  // Claim Identification
  claimNumber: {
    type: String,
    required: true,
    unique: true,
    match: /^[A-Z]{3}-\d{4}-\d{6}$/
  },
  claimId: String, // Internal ID for cross-referencing
  policyId: { type: mongoose.Schema.Types.ObjectId, ref: "Policy", required: true },
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  agentId: { type: mongoose.Schema.Types.ObjectId, ref: "User" }, // Assigned agent
  assignedOfficerId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  supervisorId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  assessorId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  adjusterId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },

  // Incident Details
  incidentDate: { type: Date, required: true },
  incidentTime: { type: String },
  reportedDate: { type: Date, default: Date.now },
  incidentLocation: {
    address: { type: String, required: true },
    city: String,
    region: String,
    coordinates: {
      latitude: Number,
      longitude: Number
    },
    landmark: String
  },
  incidentDescription: { type: String, required: true },
  incidentSeverity: {
    type: String,
    enum: ["minor", "moderate", "major", "catastrophic"],
    default: "moderate"
  },
  incidentCategory: {
    type: String,
    enum: ["accident", "theft", "fire", "flood", "storm", "earthquake", "vandalism", "glass_breakage", "personal_injury", "property_damage", "business_interruption", "liability", "motor", "machinery", "carrier", "workmen"],
    required: true
  },

  // Loss Details
  typeOfLoss: {
    type: String,
    required: true,
    enum: [
      "collision", "theft", "fire", "flood", "storm_damage", "earthquake", "explosion",
      "lightning", "windstorm", "hail", "vandalism", "glass_breakage", "personal_injury",
      "property_damage", "business_interruption", "liability_claim", "medical_expenses",
      "trip_cancellation", "baggage_loss", "marine_perils", "machinery_breakdown"
    ]
  },
  lossDescription: String,
  estimatedLoss: { type: Number, min: 0 },
  assessedLoss: { type: Number, min: 0 },
  approvedAmount: { type: Number, min: 0 },
  paidAmount: { type: Number, min: 0, default: 0 },
  outstandingAmount: { type: Number, min: 0, default: 0 },
  salvageValue: { type: Number, min: 0, default: 0 },
  deductibleApplied: { type: Number, min: 0, default: 0 },
  excessApplied: { type: Number, min: 0, default: 0 },

  // Claim Status and Workflow
  status: {
    type: String,
    enum: [
      "draft", "submitted", "acknowledged", "under_review", "documents_requested",
      "assessment_scheduled", "assessment_completed", "approved", "rejected",
      "partially_approved", "paid", "closed", "reopened", "escalated", "withdrawn"
    ],
    default: "submitted"
  },
  subStatus: String,
  priority: {
    type: String,
    enum: ["low", "medium", "high", "urgent"],
    default: "medium"
  },
  fraudIndicator: {
    type: String,
    enum: ["none", "suspected", "confirmed", "cleared"],
    default: "none"
  },

  // Assessment and Investigation
  assessment: {
    scheduledDate: Date,
    completedDate: Date,
    assessorName: String,
    assessmentReport: String,
    assessmentPhotos: [{
      url: String,
      description: String,
      uploadedAt: { type: Date, default: Date.now }
    }],
    estimatedRepairCost: Number,
    actualRepairCost: Number,
    replacementValue: Number,
    depreciationApplied: Number,
    bettermentApplied: Number
  },

  // Investigation Details
  investigation: {
    required: { type: Boolean, default: false },
    investigatorAssigned: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    investigationStartDate: Date,
    investigationEndDate: Date,
    investigationReport: String,
    findings: String,
    recommendations: String,
    fraudSuspected: { type: Boolean, default: false },
    fraudDetails: String
  },

  // Third Party Information (for liability claims)
  thirdPartyInfo: {
    involved: { type: Boolean, default: false },
    name: String,
    contact: String,
    address: String,
    vehicleDetails: {
      make: String,
      model: String,
      year: Number,
      plateNumber: String,
      chassisNumber: String
    },
    insuranceCompany: String,
    policyNumber: String,
    claimNumber: String,
    liabilityPercentage: { type: Number, min: 0, max: 100 },
    settlementAmount: Number
  },

  // Medical Information (for injury claims)
  medicalInfo: {
    injured: { type: Boolean, default: false },
    injuredPerson: {
      name: String,
      relationship: String,
      age: Number,
      occupation: String
    },
    injuries: [{
      type: String,
      severity: { type: String, enum: ["minor", "moderate", "serious", "critical"] },
      treatmentRequired: String,
      treatmentCost: Number,
      hospitalName: String,
      doctorName: String,
      dischargeDate: Date
    }],
    medicalReports: [{
      reportType: String,
      doctorName: String,
      hospitalName: String,
      reportDate: Date,
      url: String
    }],
    permanentDisability: { type: Boolean, default: false },
    disabilityPercentage: { type: Number, min: 0, max: 100 }
  },

  // Vehicle Damage Details (for motor claims)
  vehicleDamage: {
    damaged: { type: Boolean, default: false },
    damageType: [{
      type: String,
      enum: ["body_damage", "engine_damage", "transmission_damage", "electrical_damage", "interior_damage", "total_loss"]
    }],
    damageSeverity: {
      type: String,
      enum: ["minor", "moderate", "major", "total_loss"]
    },
    repairEstimate: Number,
    repairShop: String,
    repairStartDate: Date,
    repairEndDate: Date,
    totalLossDeclared: { type: Boolean, default: false },
    marketValue: Number,
    salvageValue: Number
  },

  // Property Damage Details
  propertyDamage: {
    damaged: { type: Boolean, default: false },
    propertyType: String,
    damageDescription: String,
    repairEstimate: Number,
    contractorAssigned: String,
    repairStartDate: Date,
    repairEndDate: Date,
    replacementItems: [{
      item: String,
      value: Number,
      replacementCost: Number
    }]
  },

  // Business Interruption Details
  businessInterruption: {
    affected: { type: Boolean, default: false },
    businessType: String,
    interruptionPeriod: {
      startDate: Date,
      endDate: Date,
      days: Number
    },
    grossProfitLost: Number,
    indemnityPeriod: Number, // months
    additionalExpenses: Number,
    calculationMethod: {
      type: String,
      enum: ["gross_profit", "turnover", "custom"]
    }
  },

  // Payment Information
  payments: [{
    paymentId: String,
    paymentDate: { type: Date, default: Date.now },
    amount: { type: Number, required: true },
    paymentMethod: {
      type: String,
      enum: ["cheque", "bank_transfer", "cash", "credit_card", "mobile_money"]
    },
    paymentReference: String,
    paidTo: String,
    processedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    status: {
      type: String,
      enum: ["pending", "processed", "cancelled", "reversed"],
      default: "processed"
    },
    notes: String
  }],

  // Reserve Management
  reserves: {
    initialReserve: { type: Number, default: 0 },
    currentReserve: { type: Number, default: 0 },
    reserveAdjustments: [{
      date: { type: Date, default: Date.now },
      amount: Number,
      reason: String,
      adjustedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
    }]
  },

  // Evidence and Documentation
  documents: [{
    documentId: String,
    name: String,
    originalName: String,
    url: String,
    publicId: String,
    mimeType: String,
    size: Number,
    category: {
      type: String,
      enum: [
        "claim_form", "police_report", "medical_report", "repair_estimate",
        "photos", "witness_statement", "expert_report", "correspondence",
        "receipts", "id_documents", "assessment_report", "settlement_agreement"
      ]
    },
    uploadedAt: { type: Date, default: Date.now },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    verified: { type: Boolean, default: false },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    verifiedAt: Date,
    tags: [String]
  }],

  // Communication and Notes
  notes: [{
    noteId: String,
    content: { type: String, required: true },
    category: {
      type: String,
      enum: ["general", "assessment", "investigation", "approval", "payment", "closure"],
      default: "general"
    },
    author: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    createdAt: { type: Date, default: Date.now },
    updatedAt: Date,
    isPrivate: { type: Boolean, default: false },
    isImportant: { type: Boolean, default: false },
    attachments: [{
      name: String,
      url: String,
      uploadedAt: { type: Date, default: Date.now }
    }],
    tags: [String]
  }],

  // Timeline and Status History
  timeline: [{
    statusId: String,
    status: { type: String, required: true },
    timestamp: { type: Date, default: Date.now },
    description: { type: String, required: true },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    metadata: mongoose.Schema.Types.Mixed
  }],

  // Communication History
  communications: [{
    type: {
      type: String,
      enum: ["email", "sms", "phone", "meeting", "letter", "in_person"]
    },
    direction: {
      type: String,
      enum: ["inbound", "outbound"],
      required: true
    },
    subject: String,
    content: String,
    timestamp: { type: Date, default: Date.now },
    agent: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    duration: Number, // For calls
    outcome: {
      type: String,
      enum: ["successful", "unsuccessful", "callback_requested", "no_answer", "voicemail"]
    },
    followUpRequired: { type: Boolean, default: false },
    followUpDate: Date,
    attachments: [{
      name: String,
      url: String,
      uploadedAt: { type: Date, default: Date.now }
    }]
  }],

  // Settlement Information
  settlement: {
    settlementDate: Date,
    settlementAmount: Number,
    settlementType: {
      type: String,
      enum: ["cash", "cheque", "bank_transfer", "repair", "replacement", "credit"]
    },
    settlementTerms: String,
    releaseFormSigned: { type: Boolean, default: false },
    releaseFormDate: Date,
    finalSettlement: { type: Boolean, default: false }
  },

  // Appeal Information
  appeal: {
    appealed: { type: Boolean, default: false },
    appealDate: Date,
    appealReason: String,
    appealDecision: {
      type: String,
      enum: ["pending", "approved", "rejected", "partially_approved"]
    },
    appealDecisionDate: Date,
    appealAmount: Number,
    appealHandledBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
  },

  // Subrogation (Recovery from third parties)
  subrogation: {
    applicable: { type: Boolean, default: false },
    recoveryAmount: Number,
    recoveredAmount: { type: Number, default: 0 },
    recoveryDate: Date,
    recoveryMethod: String,
    thirdPartyDetails: String
  },

  // Compliance and Regulatory
  compliance: {
    regulatoryReporting: {
      required: { type: Boolean, default: false },
      reported: { type: Boolean, default: false },
      reportDate: Date,
      referenceNumber: String
    },
    fraudInvestigation: {
      initiated: { type: Boolean, default: false },
      investigator: String,
      findings: String,
      legalAction: { type: Boolean, default: false }
    }
  },

  // Financial Impact
  financialImpact: {
    claimRatio: Number, // Percentage of sum insured
    impactOnPremium: Number, // Effect on future premiums
    reinsuranceImpact: {
      recoverable: { type: Boolean, default: false },
      amount: Number,
      reinsurerNotified: { type: Boolean, default: false }
    }
  },

  // Quality Assurance
  qualityAssurance: {
    reviewed: { type: Boolean, default: false },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    reviewedAt: Date,
    reviewScore: { type: Number, min: 1, max: 5 },
    reviewComments: String,
    correctiveActions: String
  },

  // Metadata
  metadata: {
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    source: { type: String, enum: ["web", "mobile", "api", "email", "phone"], default: "web" },
    version: { type: Number, default: 1 },
    migratedFrom: String,
    importBatch: String,
    businessUnit: String,
    department: String,
    tags: [String],
    customFields: mongoose.Schema.Types.Mixed
  },

  // Integration Data
  integrations: {
    externalClaimId: String,
    thirdPartyIds: {
      adjuster: String,
      assessor: String,
      legal: String
    },
    apiReferences: [{
      system: String,
      referenceId: String,
      lastSync: Date
    }]
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for performance
claimSchema.index({ policyId: 1, status: 1 });
claimSchema.index({ customerId: 1, status: 1 });
claimSchema.index({ assignedOfficerId: 1, status: 1 });
claimSchema.index({ incidentDate: -1 });
claimSchema.index({ status: 1, priority: 1 });
claimSchema.index({ createdAt: -1 });
claimSchema.index({ 'incidentLocation.city': 1 });

// Virtuals
claimSchema.virtual('ageInDays').get(function () {
  return Math.ceil((Date.now() - this.createdAt) / (1000 * 60 * 60 * 24));
});

claimSchema.virtual('daysSinceIncident').get(function () {
  return Math.ceil((Date.now() - this.incidentDate) / (1000 * 60 * 60 * 24));
});

claimSchema.virtual('isOverdue').get(function () {
  // Claims should typically be processed within 30 days
  return this.ageInDays > 30 && ['submitted', 'under_review', 'documents_requested'].includes(this.status);
});

claimSchema.virtual('paymentRatio').get(function () {
  if (this.approvedAmount === 0) return 0;
  return (this.paidAmount / this.approvedAmount) * 100;
});

claimSchema.virtual('reserveUtilization').get(function () {
  if (this.reserves.currentReserve === 0) return 0;
  return (this.paidAmount / this.reserves.currentReserve) * 100;
});

claimSchema.virtual('hasThirdParty').get(function () {
  return this.thirdPartyInfo && this.thirdPartyInfo.involved;
});

claimSchema.virtual('isMedicalClaim').get(function () {
  return this.medicalInfo && this.medicalInfo.injured;
});

claimSchema.virtual('isTotalLoss').get(function () {
  return this.vehicleDamage && this.vehicleDamage.totalLossDeclared;
});

// Pre-save middleware
claimSchema.pre('save', async function () {
  // Auto-generate claim number if not provided
  if (!this.claimNumber && this.isNew) {
    const year = new Date().getFullYear();
    const sequence = Math.floor(Math.random() * 1000000).toString().padStart(6, '0');
    this.claimNumber = `CLM-${year}-${sequence}`;
  }

  // Calculate outstanding amount
  this.outstandingAmount = (this.approvedAmount || 0) - this.paidAmount;

  // Add timeline entry for status changes
  if (this.isModified('status')) {
    this.timeline.push({
      statusId: `TL-${this.claimNumber}-${this.timeline.length + 1}`,
      status: this.status,
      timestamp: new Date(),
      description: `Status changed to ${this.status}`,
      changedBy: this.metadata?.updatedBy
    });
  }

  // Update reserve if payment is made
  if (this.isModified('paidAmount')) {
    this.reserves.currentReserve = Math.max(0, this.reserves.currentReserve - (this.paidAmount - (this.get('paidAmount', null, { getters: false }) || 0)));
  }


});

// Instance methods
claimSchema.methods.updateStatus = function (newStatus, description, changedBy) {
  this.status = newStatus;
  this.timeline.push({
    statusId: `TL-${this.claimNumber}-${this.timeline.length + 1}`,
    status: newStatus,
    timestamp: new Date(),
    description: description || `Status changed to ${newStatus}`,
    changedBy: changedBy
  });

  return this.save();
};

claimSchema.methods.addPayment = function (paymentData) {
  const payment = {
    paymentId: `PAY-${this.claimNumber}-${this.payments.length + 1}`,
    paymentDate: new Date(),
    amount: paymentData.amount,
    paymentMethod: paymentData.paymentMethod,
    paymentReference: paymentData.paymentReference,
    paidTo: paymentData.paidTo,
    processedBy: paymentData.processedBy,
    status: 'processed',
    notes: paymentData.notes
  };

  this.payments.push(payment);
  this.paidAmount += payment.amount;

  // Update reserve
  this.reserves.currentReserve = Math.max(0, this.reserves.currentReserve - payment.amount);

  // Add timeline entry
  this.timeline.push({
    statusId: `TL-${this.claimNumber}-${this.timeline.length + 1}`,
    status: 'paid',
    timestamp: new Date(),
    description: `Payment of ${payment.amount} processed`,
    changedBy: payment.processedBy
  });

  return this.save();
};

claimSchema.methods.adjustReserve = function (amount, reason, adjustedBy) {
  const oldReserve = this.reserves.currentReserve;
  this.reserves.currentReserve = Math.max(0, oldReserve + amount);

  this.reserves.reserveAdjustments.push({
    date: new Date(),
    amount: amount,
    reason: reason,
    adjustedBy: adjustedBy
  });

  // Add timeline entry
  this.timeline.push({
    statusId: `TL-${this.claimNumber}-${this.timeline.length + 1}`,
    status: this.status,
    timestamp: new Date(),
    description: `Reserve adjusted by ${amount} (${reason})`,
    changedBy: adjustedBy
  });

  return this.save();
};

claimSchema.methods.addNote = function (noteData) {
  const noteId = `NOTE-${this.claimNumber}-${this.notes.length + 1}`;
  this.notes.push({
    noteId,
    content: noteData.content,
    category: noteData.category,
    author: noteData.author,
    isPrivate: noteData.isPrivate,
    isImportant: noteData.isImportant,
    attachments: noteData.attachments,
    tags: noteData.tags
  });

  return this.save();
};

claimSchema.methods.addCommunication = function (commData) {
  this.communications.push({
    type: commData.type,
    direction: commData.direction,
    subject: commData.subject,
    content: commData.content,
    timestamp: new Date(),
    agent: commData.agent,
    duration: commData.duration,
    outcome: commData.outcome,
    followUpRequired: commData.followUpRequired,
    followUpDate: commData.followUpDate,
    attachments: commData.attachments
  });

  return this.save();
};

claimSchema.methods.approve = function (approvedAmount, approvedBy, notes = '') {
  this.status = 'approved';
  this.approvedAmount = approvedAmount;
  this.assignedOfficerId = approvedBy;

  // Set initial reserve
  this.reserves.initialReserve = approvedAmount;
  this.reserves.currentReserve = approvedAmount;

  // Add timeline entry
  this.timeline.push({
    statusId: `TL-${this.claimNumber}-${this.timeline.length + 1}`,
    status: 'approved',
    timestamp: new Date(),
    description: `Claim approved for ${approvedAmount}. ${notes}`,
    changedBy: approvedBy
  });

  // Add note
  this.addNote({
    content: `Claim approved for ${approvedAmount}. ${notes}`,
    category: 'approval',
    author: approvedBy
  });

  return this.save();
};

claimSchema.methods.reject = function (reason, rejectedBy) {
  this.status = 'rejected';

  // Add timeline entry
  this.timeline.push({
    statusId: `TL-${this.claimNumber}-${this.timeline.length + 1}`,
    status: 'rejected',
    timestamp: new Date(),
    description: `Claim rejected: ${reason}`,
    changedBy: rejectedBy
  });

  // Add note
  this.addNote({
    content: `Claim rejected: ${reason}`,
    category: 'approval',
    author: rejectedBy
  });

  return this.save();
};

claimSchema.methods.close = function (reason, closedBy) {
  this.status = 'closed';

  // Add timeline entry
  this.timeline.push({
    statusId: `TL-${this.claimNumber}-${this.timeline.length + 1}`,
    status: 'closed',
    timestamp: new Date(),
    description: `Claim closed: ${reason}`,
    changedBy: closedBy
  });

  // Add note
  this.addNote({
    content: `Claim closed: ${reason}`,
    category: 'closure',
    author: closedBy
  });

  return this.save();
};

claimSchema.methods.escalate = function (reason, escalatedBy) {
  this.status = 'escalated';
  this.supervisorId = escalatedBy; // Assuming escalation goes to supervisor

  // Add timeline entry
  this.timeline.push({
    statusId: `TL-${this.claimNumber}-${this.timeline.length + 1}`,
    status: 'escalated',
    timestamp: new Date(),
    description: `Claim escalated: ${reason}`,
    changedBy: escalatedBy
  });

  // Add note
  this.addNote({
    content: `Claim escalated: ${reason}`,
    category: 'general',
    author: escalatedBy,
    isImportant: true
  });

  return this.save();
};

claimSchema.methods.requestDocuments = function (requiredDocuments, requestedBy) {
  this.status = 'documents_requested';

  // Add timeline entry
  this.timeline.push({
    statusId: `TL-${this.claimNumber}-${this.timeline.length + 1}`,
    status: 'documents_requested',
    timestamp: new Date(),
    description: `Additional documents requested: ${requiredDocuments.join(', ')}`,
    changedBy: requestedBy
  });

  // Add note
  this.addNote({
    content: `Additional documents requested: ${requiredDocuments.join(', ')}`,
    category: 'general',
    author: requestedBy
  });

  return this.save();
};

claimSchema.methods.scheduleAssessment = function (assessmentData) {
  this.status = 'assessment_scheduled';
  this.assessment.scheduledDate = assessmentData.scheduledDate;
  this.assessment.assessorName = assessmentData.assessorName;

  // Add timeline entry
  this.timeline.push({
    statusId: `TL-${this.claimNumber}-${this.timeline.length + 1}`,
    status: 'assessment_scheduled',
    timestamp: new Date(),
    description: `Assessment scheduled for ${assessmentData.scheduledDate} with ${assessmentData.assessorName}`,
    changedBy: assessmentData.scheduledBy
  });

  return this.save();
};

claimSchema.methods.completeAssessment = function (assessmentData) {
  this.status = 'assessment_completed';
  this.assessment.completedDate = new Date();
  this.assessment.assessmentReport = assessmentData.report;
  this.assessment.estimatedRepairCost = assessmentData.estimatedCost;
  this.assessment.assessmentPhotos = assessmentData.photos || [];

  // Add timeline entry
  this.timeline.push({
    statusId: `TL-${this.claimNumber}-${this.timeline.length + 1}`,
    status: 'assessment_completed',
    timestamp: new Date(),
    description: `Assessment completed. Estimated cost: ${assessmentData.estimatedCost}`,
    changedBy: assessmentData.completedBy
  });

  return this.save();
};

claimSchema.methods.calculateClaimRatio = function () {
  // This would need policy information
  // For now, return placeholder
  return 0;
};

claimSchema.methods.generateClaimReport = function () {
  return {
    claimNumber: this.claimNumber,
    policyId: this.policyId,
    incidentDetails: {
      date: this.incidentDate,
      location: this.incidentLocation,
      description: this.incidentDescription
    },
    lossDetails: {
      type: this.typeOfLoss,
      estimatedLoss: this.estimatedLoss,
      approvedAmount: this.approvedAmount,
      paidAmount: this.paidAmount
    },
    status: this.status,
    timeline: this.timeline,
    generatedAt: new Date()
  };
};

claimSchema.methods.exportData = function (fields = []) {
  const exportableData = {
    basicInfo: {
      claimNumber: this.claimNumber,
      incidentDate: this.incidentDate,
      status: this.status,
      approvedAmount: this.approvedAmount,
      paidAmount: this.paidAmount
    }
  };

  if (fields.includes('incident')) {
    exportableData.incident = {
      location: this.incidentLocation,
      description: this.incidentDescription,
      severity: this.incidentSeverity
    };
  }

  if (fields.includes('assessment')) {
    exportableData.assessment = this.assessment;
  }

  if (fields.includes('payments')) {
    exportableData.payments = this.payments;
  }

  if (fields.includes('timeline')) {
    exportableData.timeline = this.timeline;
  }

  return exportableData;
};

// Static methods
claimSchema.statics.generateClaimNumber = function (year = null) {
  year = year || new Date().getFullYear();
  const sequence = Math.floor(Math.random() * 1000000).toString().padStart(6, '0');
  return `CLM-${year}-${sequence}`;
};

claimSchema.statics.findActiveClaims = function (officerId = null) {
  const query = {
    status: { $nin: ['closed', 'rejected', 'withdrawn'] }
  };

  if (officerId) {
    query.assignedOfficerId = officerId;
  }

  return this.find(query);
};

claimSchema.statics.findOverdueClaims = function () {
  const thirtyDaysAgo = moment().subtract(30, 'days').toDate();
  return this.find({
    status: { $in: ['submitted', 'under_review', 'documents_requested'] },
    createdAt: { $lt: thirtyDaysAgo }
  });
};

claimSchema.statics.getClaimStats = async function (filters = {}) {
  const matchStage = {};
  if (filters.status) matchStage.status = filters.status;
  if (filters.assignedOfficerId) matchStage.assignedOfficerId = filters.assignedOfficerId;
  if (filters.customerId) matchStage.customerId = filters.customerId;

  const stats = await this.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: null,
        totalClaims: { $sum: 1 },
        approvedClaims: { $sum: { $cond: ['$status', 'approved', 1, 0] } },
        paidClaims: { $sum: { $cond: ['$status', 'paid', 1, 0] } },
        totalApprovedAmount: { $sum: '$approvedAmount' },
        totalPaidAmount: { $sum: '$paidAmount' }
      }
    }
  ]);

  return stats[0] || {
    totalClaims: 0,
    approvedClaims: 0,
    paidClaims: 0,
    totalApprovedAmount: 0,
    totalPaidAmount: 0
  };
};

claimSchema.statics.searchClaims = function (searchTerm, filters = {}) {
  const query = {
    $and: [
      {
        $or: [
          { claimNumber: new RegExp(searchTerm, 'i') },
          { incidentDescription: new RegExp(searchTerm, 'i') }
        ]
      }
    ]
  };

  // Add filters
  if (filters.status) query.$and.push({ status: filters.status });
  if (filters.assignedOfficerId) query.$and.push({ assignedOfficerId: filters.assignedOfficerId });
  if (filters.customerId) query.$and.push({ customerId: filters.customerId });

  return this.find(query).limit(50);
};

export default mongoose.model("Claim", claimSchema);
