import mongoose from "mongoose";
import moment from "moment";

// Comprehensive Payment Schema for Insurance Portal
const paymentMethodSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ["bank_transfer", "mobile_money", "credit_card", "debit_card", "cash", "cheque", "direct_debit", "standing_order"],
    required: true
  },
  provider: {
    type: String,
    enum: ["CBE", "Dashen", "Awash", "Wegagen", "Telebirr", "M-Pesa", "Visa", "Mastercard", "American_Express", "Cash", "Cheque", "Manual"],
    required: true
  },
  accountNumber: {
    type: String,
    select: false // Sensitive information
  },
  accountName: String,
  bankCode: String,
  branchCode: String,
  routingNumber: String,
  expiryDate: String,
  cvv: {
    type: String,
    select: false
  },
  cardToken: {
    type: String,
    select: false // For tokenized payments
  },
  isDefault: { type: Boolean, default: false },
  isVerified: { type: Boolean, default: false },
  verificationDate: Date,
  lastUsed: Date,
  billingAddress: {
    street: String,
    city: String,
    state: String,
    zipCode: String,
    country: String
  }
});

const installmentSchema = new mongoose.Schema({
  installmentNumber: { type: Number, required: true },
  dueDate: { type: Date, required: true },
  amount: { type: Number, required: true },
  status: {
    type: String,
    enum: ["pending", "paid", "overdue", "cancelled", "waived"],
    default: "pending"
  },
  paymentDate: Date,
  paymentId: { type: mongoose.Schema.Types.ObjectId, ref: "Payment" },
  reminderSent: { type: Boolean, default: false },
  reminderDate: Date,
  lateFee: { type: Number, default: 0 },
  discount: { type: Number, default: 0 }
});

const paymentSchema = new mongoose.Schema({
  // Transaction Identification
  transactionId: {
    type: String,
    required: true,
    unique: true,
    match: /^[A-Z]{3}-\d{4,6}-\d{12}$/
  },
  paymentReference: String, // External reference number
  batchId: String, // For bulk payments

  // Related Entities
  policyId: { type: mongoose.Schema.Types.ObjectId, ref: "Policy" },
  claimId: { type: mongoose.Schema.Types.ObjectId, ref: "Claim" },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  agentId: { type: mongoose.Schema.Types.ObjectId, ref: "User" }, // For commission payments
  processedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }, // Staff who processed

  // Payment Details
  amount: { type: Number, required: true, min: 0 },
  currency: { type: String, default: "ETB", enum: ["ETB", "USD", "EUR", "GBP"] },
  exchangeRate: { type: Number, default: 1 },
  amountInBaseCurrency: { type: Number, min: 0 },

  // Payment Type and Purpose
  paymentType: {
    type: String,
    enum: ["premium", "claim", "commission", "refund", "fee", "penalty", "adjustment", "reimbursement"],
    required: true
  },
  paymentPurpose: {
    type: String,
    enum: ["new_policy", "renewal", "endorsement", "claim_settlement", "commission_payment", "refund", "fee_payment", "penalty", "adjustment", "reimbursement"],
    required: true
  },
  description: { type: String, required: true },
  notes: String,

  // Payment Method
  paymentMethod: paymentMethodSchema,

  // Status and Processing
  status: {
    type: String,
    enum: ["pending", "processing", "completed", "failed", "cancelled", "refunded", "chargeback"],
    default: "pending"
  },
  subStatus: String,

  // Processing Details
  paymentDate: { type: Date },
  processedDate: { type: Date },
  clearedDate: { type: Date }, // When funds are available
  dueDate: Date,
  overdue: { type: Boolean, default: false },

  // Gateway and Provider Information
  paymentGateway: {
    type: String,
    enum: ["telebirr", "cbe_mobile", "mpesa", "stripe", "paypal", "bank_transfer", "cash", "manual"]
  },
  gatewayTransactionId: String,
  gatewayResponse: mongoose.Schema.Types.Mixed,
  gatewayFees: { type: Number, default: 0 },

  // Receipt and Documentation
  receiptNumber: String,
  receiptUrl: String,
  receiptGenerated: { type: Boolean, default: false },
  receiptGeneratedDate: Date,

  // Financial Tracking
  taxAmount: { type: Number, default: 0 },
  serviceCharge: { type: Number, default: 0 },
  totalAmount: { type: Number, min: 0 }, // Amount + taxes + charges

  // Refunds and Adjustments
  refundAmount: { type: Number, default: 0 },
  refundDate: Date,
  refundReason: String,
  refundProcessedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  adjustments: [{
    adjustmentId: String,
    type: {
      type: String,
      enum: ["credit", "debit", "waiver", "discount"]
    },
    amount: { type: Number, required: true },
    reason: { type: String, required: true },
    processedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    processedDate: { type: Date, default: Date.now }
  }],

  // Reconciliation
  reconciled: { type: Boolean, default: false },
  reconciledDate: Date,
  reconciledBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  reconciliationReference: String,

  // Audit Trail
  auditTrail: [{
    action: {
      type: String,
      enum: ["created", "processed", "failed", "refunded", "adjusted", "reconciled"]
    },
    timestamp: { type: Date, default: Date.now },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    description: String,
    previousStatus: String,
    newStatus: String,
    metadata: mongoose.Schema.Types.Mixed
  }],

  // Communication
  notificationsSent: [{
    type: {
      type: String,
      enum: ["email", "sms", "push"]
    },
    sentDate: { type: Date, default: Date.now },
    status: {
      type: String,
      enum: ["sent", "delivered", "failed"],
      default: "sent"
    },
    reference: String
  }],

  // Fraud Prevention
  riskScore: { type: Number, min: 0, max: 100 },
  fraudFlags: [{
    flagType: String,
    severity: {
      type: String,
      enum: ["low", "medium", "high", "critical"]
    },
    description: String,
    flaggedDate: { type: Date, default: Date.now },
    resolved: { type: Boolean, default: false },
    resolvedDate: Date,
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
  }],

  // Compliance and Regulatory
  compliance: {
    amlChecked: { type: Boolean, default: false },
    amlCheckDate: Date,
    sanctionsChecked: { type: Boolean, default: false },
    sanctionsCheckDate: Date,
    regulatoryReporting: {
      required: { type: Boolean, default: false },
      reported: { type: Boolean, default: false },
      reportDate: Date,
      referenceNumber: String
    }
  },

  // Metadata
  metadata: {
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    source: { type: String, enum: ["web", "mobile", "api", "import", "manual"], default: "web" },
    ipAddress: String,
    userAgent: String,
    deviceId: String,
    sessionId: String,
    campaignId: String, // For marketing attribution
    tags: [String],
    customFields: mongoose.Schema.Types.Mixed
  },

  // Recurring Payments
  isRecurring: { type: Boolean, default: false },
  recurringSchedule: {
    frequency: {
      type: String,
      enum: ["daily", "weekly", "monthly", "quarterly", "annual"]
    },
    nextPaymentDate: Date,
    endDate: Date,
    remainingPayments: Number
  },

  // International Payments
  internationalPayment: {
    isInternational: { type: Boolean, default: false },
    senderCountry: String,
    recipientCountry: String,
    exchangeRateUsed: Number,
    intermediaryBank: String,
    swiftCode: String,
    correspondentBank: String
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for performance
paymentSchema.index({ policyId: 1, status: 1 });
paymentSchema.index({ userId: 1, status: 1 });
paymentSchema.index({ paymentDate: -1 });
paymentSchema.index({ dueDate: 1 });
paymentSchema.index({ status: 1, paymentDate: -1 });
paymentSchema.index({ 'paymentMethod.type': 1 });
paymentSchema.index({ 'metadata.campaignId': 1 });
paymentSchema.index({ createdAt: -1 });

// Virtuals
paymentSchema.virtual('ageInDays').get(function () {
  return Math.ceil((Date.now() - this.createdAt) / (1000 * 60 * 60 * 24));
});

paymentSchema.virtual('isOverdue').get(function () {
  if (!this.dueDate || this.status !== 'pending') return false;
  return this.dueDate < new Date();
});

paymentSchema.virtual('daysOverdue').get(function () {
  if (!this.isOverdue) return 0;
  return Math.ceil((Date.now() - this.dueDate) / (1000 * 60 * 60 * 24));
});

paymentSchema.virtual('isRefundable').get(function () {
  return ['completed', 'processing'].includes(this.status) && this.refundAmount < this.amount;
});

paymentSchema.virtual('refundableAmount').get(function () {
  return this.amount - this.refundAmount;
});

paymentSchema.virtual('netAmount').get(function () {
  return this.amount - this.taxAmount - this.serviceCharge - this.gatewayFees;
});

// Pre-save middleware
paymentSchema.pre('save', async function () {
  // Auto-generate transaction ID if not provided
  if (!this.transactionId && this.isNew) {
    const year = new Date().getFullYear();
    const month = (new Date().getMonth() + 1).toString().padStart(2, '0');
    const sequence = Math.floor(Math.random() * 100000000000).toString().padStart(12, '0');
    this.transactionId = `PAY-${year}${month}-${sequence}`;
  }

  // Calculate total amount
  this.totalAmount = this.amount + this.taxAmount + this.serviceCharge;

  // Calculate amount in base currency
  this.amountInBaseCurrency = this.amount * this.exchangeRate;

  // Set payment date when status becomes completed
  if (this.isModified('status') && this.status === 'completed' && !this.paymentDate) {
    this.paymentDate = new Date();
    this.processedDate = new Date();
  }

  // Add audit trail entry
  if (this.isModified('status')) {
    this.auditTrail.push({
      action: this.status === 'completed' ? 'processed' : this.status,
      timestamp: new Date(),
      userId: this.metadata?.updatedBy,
      description: `Payment status changed to ${this.status}`,
      previousStatus: this.get('status', null, { getters: false }),
      newStatus: this.status
    });
  }
});

// Instance methods
paymentSchema.methods.process = function (processingData = {}) {
  this.status = 'processing';
  this.processedBy = processingData.processedBy;
  this.gatewayTransactionId = processingData.gatewayTransactionId;
  this.gatewayResponse = processingData.gatewayResponse;

  this.auditTrail.push({
    action: 'processing',
    timestamp: new Date(),
    userId: processingData.processedBy,
    description: 'Payment processing initiated',
    metadata: processingData
  });

  return this.save();
};

paymentSchema.methods.complete = function (completionData = {}) {
  this.status = 'completed';
  this.paymentDate = new Date();
  this.processedDate = new Date();
  this.gatewayResponse = completionData.gatewayResponse;

  // Generate receipt number
  if (!this.receiptNumber) {
    this.receiptNumber = `RCP-${this.transactionId.split('-')[2]}`;
  }

  this.auditTrail.push({
    action: 'completed',
    timestamp: new Date(),
    userId: completionData.processedBy,
    description: 'Payment completed successfully',
    metadata: completionData
  });

  return this.save();
};

paymentSchema.methods.fail = function (failureData = {}) {
  this.status = 'failed';
  this.gatewayResponse = failureData.gatewayResponse;

  this.auditTrail.push({
    action: 'failed',
    timestamp: new Date(),
    userId: failureData.processedBy,
    description: `Payment failed: ${failureData.reason}`,
    metadata: failureData
  });

  return this.save();
};

paymentSchema.methods.refund = function (refundData) {
  if (this.refundableAmount < refundData.amount) {
    throw new Error('Refund amount exceeds available amount');
  }

  this.refundAmount += refundData.amount;
  this.refundDate = new Date();
  this.refundReason = refundData.reason;
  this.refundProcessedBy = refundData.processedBy;

  if (this.refundAmount >= this.amount) {
    this.status = 'refunded';
  }

  this.adjustments.push({
    adjustmentId: `ADJ-${this.transactionId}-${this.adjustments.length + 1}`,
    type: 'credit',
    amount: refundData.amount,
    reason: refundData.reason,
    processedBy: refundData.processedBy,
    processedDate: new Date()
  });

  this.auditTrail.push({
    action: 'refunded',
    timestamp: new Date(),
    userId: refundData.processedBy,
    description: `Refund processed: ${refundData.amount} (${refundData.reason})`,
    metadata: refundData
  });

  return this.save();
};

paymentSchema.methods.adjust = function (adjustmentData) {
  this.adjustments.push({
    adjustmentId: `ADJ-${this.transactionId}-${this.adjustments.length + 1}`,
    type: adjustmentData.type,
    amount: adjustmentData.amount,
    reason: adjustmentData.reason,
    processedBy: adjustmentData.processedBy,
    processedDate: new Date()
  });

  // Update total amount based on adjustment
  if (adjustmentData.type === 'credit') {
    this.totalAmount -= adjustmentData.amount;
  } else if (adjustmentData.type === 'debit') {
    this.totalAmount += adjustmentData.amount;
  }

  this.auditTrail.push({
    action: 'adjusted',
    timestamp: new Date(),
    userId: adjustmentData.processedBy,
    description: `Payment adjusted: ${adjustmentData.type} ${adjustmentData.amount} (${adjustmentData.reason})`,
    metadata: adjustmentData
  });

  return this.save();
};

paymentSchema.methods.reconcile = function (reconciliationData) {
  this.reconciled = true;
  this.reconciledDate = new Date();
  this.reconciledBy = reconciliationData.reconciledBy;
  this.reconciliationReference = reconciliationData.reference;

  this.auditTrail.push({
    action: 'reconciled',
    timestamp: new Date(),
    userId: reconciliationData.reconciledBy,
    description: `Payment reconciled: ${reconciliationData.reference}`,
    metadata: reconciliationData
  });

  return this.save();
};

paymentSchema.methods.sendNotification = function (notificationData) {
  this.notificationsSent.push({
    type: notificationData.type,
    sentDate: new Date(),
    status: 'sent',
    reference: notificationData.reference
  });

  return this.save();
};

paymentSchema.methods.addFraudFlag = function (flagData) {
  this.fraudFlags.push({
    flagType: flagData.type,
    severity: flagData.severity,
    description: flagData.description,
    flaggedDate: new Date()
  });

  this.riskScore = Math.min(100, (this.riskScore || 0) + (flagData.severity === 'critical' ? 50 :
    flagData.severity === 'high' ? 30 :
      flagData.severity === 'medium' ? 15 : 5));

  return this.save();
};

paymentSchema.methods.generateReceipt = function () {
  // This would generate a receipt document
  // Implementation would depend on PDF generation library
  return {
    receiptNumber: this.receiptNumber,
    transactionId: this.transactionId,
    paymentDate: this.paymentDate,
    amount: this.amount,
    paymentMethod: this.paymentMethod,
    description: this.description,
    generatedAt: new Date()
  };
};

paymentSchema.methods.exportData = function (fields = []) {
  const exportableData = {
    basicInfo: {
      transactionId: this.transactionId,
      amount: this.amount,
      status: this.status,
      paymentDate: this.paymentDate
    }
  };

  if (fields.includes('method')) {
    exportableData.paymentMethod = {
      ...this.paymentMethod,
      accountNumber: undefined, // Never export sensitive data
      cvv: undefined,
      cardToken: undefined
    };
  }

  if (fields.includes('audit')) {
    exportableData.auditTrail = this.auditTrail;
  }

  if (fields.includes('adjustments')) {
    exportableData.adjustments = this.adjustments;
  }

  return exportableData;
};

// Static methods
paymentSchema.statics.generateTransactionId = function (year = null, month = null) {
  year = year || new Date().getFullYear();
  month = month || (new Date().getMonth() + 1).toString().padStart(2, '0');
  const sequence = Math.floor(Math.random() * 100000000000).toString().padStart(12, '0');
  return `PAY-${year}${month}-${sequence}`;
};

paymentSchema.statics.findPendingPayments = function () {
  return this.find({ status: 'pending' });
};

paymentSchema.statics.findOverduePayments = function () {
  return this.find({
    status: 'pending',
    dueDate: { $lt: new Date() }
  });
};

paymentSchema.statics.getPaymentStats = async function (filters = {}) {
  const matchStage = {};
  if (filters.status) matchStage.status = filters.status;
  if (filters.paymentType) matchStage.paymentType = filters.paymentType;
  if (filters.dateFrom) matchStage.createdAt = { $gte: filters.dateFrom };
  if (filters.dateTo) matchStage.createdAt = { ...matchStage.createdAt, $lte: filters.dateTo };

  const stats = await this.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: null,
        totalPayments: { $sum: 1 },
        totalAmount: { $sum: '$amount' },
        totalProcessed: { $sum: { $cond: ['$status', 'completed', '$amount', 0] } },
        totalPending: { $sum: { $cond: ['$status', 'pending', '$amount', 0] } },
        totalFailed: { $sum: { $cond: ['$status', 'failed', '$amount', 0] } },
        averagePaymentAmount: { $avg: '$amount' }
      }
    }
  ]);

  return stats[0] || {
    totalPayments: 0,
    totalAmount: 0,
    totalProcessed: 0,
    totalPending: 0,
    totalFailed: 0,
    averagePaymentAmount: 0
  };
};

paymentSchema.statics.searchPayments = function (searchTerm, filters = {}) {
  const query = {
    $and: [
      {
        $or: [
          { transactionId: new RegExp(searchTerm, 'i') },
          { receiptNumber: new RegExp(searchTerm, 'i') },
          { description: new RegExp(searchTerm, 'i') }
        ]
      }
    ]
  };

  // Add filters
  if (filters.status) query.$and.push({ status: filters.status });
  if (filters.paymentType) query.$and.push({ paymentType: filters.paymentType });
  if (filters.userId) query.$and.push({ userId: filters.userId });
  if (filters.policyId) query.$and.push({ policyId: filters.policyId });

  return this.find(query).limit(50);
};

paymentSchema.statics.processBulkPayments = async function (paymentsData, processedBy) {
  const results = {
    successful: [],
    failed: []
  };

  for (const paymentData of paymentsData) {
    try {
      const payment = new this({
        ...paymentData,
        metadata: {
          ...paymentData.metadata,
          source: 'bulk_import'
        }
      });

      await payment.save();
      results.successful.push(payment);
    } catch (error) {
      results.failed.push({
        data: paymentData,
        error: error.message
      });
    }
  }

  return results;
};

export default mongoose.model("Payment", paymentSchema);
