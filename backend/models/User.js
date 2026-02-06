import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import moment from "moment";

// Comprehensive User Schema for Insurance Portal
const userSchema = new mongoose.Schema({
  // Basic Information
  fullName: {
    type: String,
    required: [true, 'Full name is required'],
    trim: true,
    maxlength: [100, 'Full name cannot exceed 100 characters'],
    minlength: [2, 'Full name must be at least 2 characters']
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please provide a valid email']
  },
  phone: {
    type: String,
    required: [true, 'Phone number is required'],
    trim: true,
    match: [/^\+?[\d\s\-\(\)]+$/, 'Please provide a valid phone number']
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [8, 'Password must be at least 8 characters'],
    select: false // Don't include in queries by default
  },
  role: {
    type: String,
    enum: {
      values: ["customer", "agent", "admin", "claim_officer", "underwriter", "supervisor", "manager"],
      message: 'Role must be one of: customer, agent, admin, claim_officer, underwriter, supervisor, manager'
    },
    default: "customer"
  },

  // Personal Information
  dateOfBirth: {
    type: Date,
    validate: {
      validator: function (value) {
        return value <= new Date(Date.now() - 18 * 365 * 24 * 60 * 60 * 1000); // At least 18 years old
      },
      message: 'User must be at least 18 years old'
    }
  },
  gender: {
    type: String,
    enum: ['male', 'female', 'other', 'prefer_not_to_say'],
    default: 'prefer_not_to_say'
  },
  nationality: {
    type: String,
    default: 'Ethiopian',
    trim: true
  },
  maritalStatus: {
    type: String,
    enum: ['single', 'married', 'divorced', 'widowed', 'prefer_not_to_say'],
    default: 'prefer_not_to_say'
  },
  occupation: {
    type: String,
    trim: true,
    maxlength: [100, 'Occupation cannot exceed 100 characters']
  },
  employer: {
    type: String,
    trim: true,
    maxlength: [100, 'Employer cannot exceed 100 characters']
  },

  // Address Information (Comprehensive)
  address: {
    street: {
      type: String,
      trim: true,
      maxlength: [200, 'Street address cannot exceed 200 characters']
    },
    city: {
      type: String,
      trim: true,
      maxlength: [50, 'City cannot exceed 50 characters']
    },
    state: {
      type: String,
      trim: true,
      maxlength: [50, 'State cannot exceed 50 characters']
    },
    zipCode: {
      type: String,
      trim: true,
      match: [/^\d{5}(-\d{4})?$/, 'Please provide a valid zip code']
    },
    country: {
      type: String,
      default: "Ethiopia",
      trim: true
    },
    coordinates: {
      latitude: Number,
      longitude: Number
    },
    isVerified: { type: Boolean, default: false },
    verificationDate: Date
  },

  // Emergency Contact
  emergencyContact: {
    name: {
      type: String,
      trim: true,
      maxlength: [100, 'Emergency contact name cannot exceed 100 characters']
    },
    relationship: {
      type: String,
      trim: true,
      maxlength: [50, 'Relationship cannot exceed 50 characters']
    },
    phone: {
      type: String,
      trim: true,
      match: [/^\+?[\d\s\-\(\)]+$/, 'Please provide a valid phone number']
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
      match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please provide a valid email']
    }
  },

  // Identification Documents
  identification: {
    idType: {
      type: String,
      enum: ['national_id', 'passport', 'drivers_license', 'birth_certificate'],
      required: function () { return this.role === 'customer' && this.isVerified; }
    },
    idNumber: {
      type: String,
      required: function () { return this.role === 'customer' && this.isVerified; },
      unique: true,
      sparse: true
    },
    issueDate: Date,
    expiryDate: Date,
    issuingAuthority: String,
    documents: [{
      type: {
        type: String,
        enum: ['front', 'back', 'selfie', 'proof_of_address']
      },
      url: String,
      uploadedAt: { type: Date, default: Date.now },
      verified: { type: Boolean, default: false },
      verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      verifiedAt: Date
    }],
    isVerified: { type: Boolean, default: false },
    verificationStatus: {
      type: String,
      enum: ['pending', 'verified', 'rejected', 'expired'],
      default: 'pending'
    },
    verificationNotes: String
  },

  // Financial Information
  financialInfo: {
    annualIncome: {
      type: Number,
      min: [0, 'Annual income cannot be negative']
    },
    incomeSource: {
      type: String,
      enum: ['employment', 'business', 'investment', 'pension', 'other']
    },
    creditScore: {
      type: Number,
      min: 300,
      max: 850,
      select: false // Sensitive information
    },
    creditScoreLastUpdated: Date,
    riskProfile: {
      type: String,
      enum: ['low', 'medium', 'high', 'very_high'],
      default: 'medium'
    },
    bankruptcyHistory: {
      hasHistory: { type: Boolean, default: false },
      details: String,
      date: Date
    }
  },

  // Payment Methods (Enhanced)
  paymentMethods: [{
    type: {
      type: String,
      enum: ['telebirr', 'bank_transfer', 'credit_card', 'debit_card', 'mobile_money'],
      required: true
    },
    provider: {
      type: String,
      required: true,
      enum: ['CBE', 'Dashen', 'Awash', 'Wegagen', 'Telebirr', 'M-Pesa', 'Visa', 'Mastercard']
    },
    accountNumber: {
      type: String,
      required: true,
      select: false // Sensitive information
    },
    accountName: String,
    expiryDate: {
      type: String,
      match: [/^(0[1-9]|1[0-2])\/\d{2}$/, 'Expiry date must be in MM/YY format']
    },
    cvv: {
      type: String,
      select: false,
      match: [/^\d{3,4}$/, 'CVV must be 3 or 4 digits']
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
  }],

  // Profile and Media
  profilePicture: {
    url: String,
    publicId: String, // For cloud storage
    uploadedAt: { type: Date, default: Date.now }
  },
  coverPhoto: {
    url: String,
    publicId: String,
    uploadedAt: { type: Date, default: Date.now }
  },
  bio: {
    type: String,
    maxlength: [500, 'Bio cannot exceed 500 characters'],
    trim: true
  },

  // Account Status
  isActive: { type: Boolean, default: true },
  isVerified: { type: Boolean, default: false },
  isSuspended: { type: Boolean, default: false },
  suspensionReason: String,
  suspensionDate: Date,
  suspensionEndDate: Date,
  lastLogin: Date,
  lastActivity: Date,
  accountCreatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // For agent-created accounts

  // Security Features (Enhanced)
  security: {
    passwordChangedAt: Date,
    passwordResetToken: String,
    passwordResetExpires: Date,
    emailVerificationToken: String,
    emailVerificationExpires: Date,
    phoneVerificationToken: String,
    phoneVerificationExpires: Date,

    // Two-Factor Authentication
    twoFactorEnabled: { type: Boolean, default: false },
    twoFactorSecret: { type: String, select: false },
    twoFactorBackupCodes: [{ type: String, select: false }],
    twoFactorMethod: {
      type: String,
      enum: ['app', 'sms', 'email'],
      default: 'app'
    },

    // Login Security
    loginAttempts: { type: Number, default: 0 },
    lockUntil: Date,
    lastFailedLogin: Date,
    suspiciousActivity: [{
      type: { type: String, enum: ['unusual_login', 'password_reset', 'account_access', 'ip_change', 'unusual_time', 'rapid_logins'] },
      timestamp: { type: Date, default: Date.now },
      ip: String,
      userAgent: String,
      location: String,
      action: String
    }],

    // Session Management
    activeSessions: [{
      sessionId: String,
      deviceInfo: {
        type: String,
        browser: String,
        os: String,
        ip: String
      },
      createdAt: { type: Date, default: Date.now },
      lastActivity: { type: Date, default: Date.now },
      isCurrent: { type: Boolean, default: false }
    }]
  },

  // Login History (Enhanced)
  loginHistory: [{
    timestamp: { type: Date, default: Date.now, index: true },
    ip: {
      type: String,
      required: true
    },
    userAgent: String,
    deviceType: {
      type: String,
      enum: ['desktop', 'mobile', 'tablet'],
      default: 'desktop'
    },
    browser: String,
    os: String,
    location: {
      country: String,
      city: String,
      region: String,
      coordinates: {
        latitude: Number,
        longitude: Number
      }
    },
    success: { type: Boolean, default: true },
    failureReason: String,
    sessionId: String
  }],

  // Preferences (Comprehensive)
  preferences: {
    language: { type: String, default: 'en', enum: ['en', 'am', 'ti'] },
    timezone: { type: String, default: 'Africa/Addis_Ababa' },
    currency: { type: String, default: 'ETB', enum: ['ETB', 'USD', 'EUR'] },
    dateFormat: { type: String, default: 'DD/MM/YYYY', enum: ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'] },

    notifications: {
      emailEnabled: {
        marketing: { type: Boolean, default: true },
        policyUpdates: { type: Boolean, default: true },
        claimUpdates: { type: Boolean, default: true },
        paymentReminders: { type: Boolean, default: true },
        securityAlerts: { type: Boolean, default: true },
        newsletters: { type: Boolean, default: false }
      },
      sms: {
        policyUpdates: { type: Boolean, default: true },
        claimUpdates: { type: Boolean, default: true },
        paymentReminders: { type: Boolean, default: true },
        securityAlerts: { type: Boolean, default: true }
      },
      push: {
        policyUpdates: { type: Boolean, default: true },
        claimUpdates: { type: Boolean, default: true },
        paymentReminders: { type: Boolean, default: true }
      },
      frequency: {
        type: String,
        enum: ['immediate', 'daily', 'weekly'],
        default: 'immediate'
      }
    },

    dashboard: {
      defaultView: { type: String, enum: ['overview', 'policies', 'claims', 'payments'], default: 'overview' },
      itemsPerPage: { type: Number, default: 10, min: 5, max: 100 },
      theme: { type: String, enum: ['light', 'dark', 'auto'], default: 'auto' }
    },

    privacy: {
      profileVisibility: { type: String, enum: ['public', 'private', 'agents_only'], default: 'private' },
      showOnlineStatus: { type: Boolean, default: true },
      allowDirectMessages: { type: Boolean, default: true }
    }
  },

  // Business Information (For Agents and Staff)
  businessInfo: {
    employeeId: {
      type: String,
      unique: true,
      sparse: true,
      uppercase: true
    },
    department: {
      type: String,
      enum: ['sales', 'claims', 'underwriting', 'customer_service', 'management', 'it', 'finance']
    },
    position: String,
    supervisor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    subordinates: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    officeLocation: String,
    workPhone: String,
    workEmail: String,

    // Performance Metrics
    performanceMetrics: {
      policiesSold: { type: Number, default: 0 },
      claimsProcessed: { type: Number, default: 0 },
      customerSatisfaction: { type: Number, min: 0, max: 5, default: 0 },
      targetAchievement: { type: Number, min: 0, max: 100, default: 0 },
      lastReviewDate: Date,
      nextReviewDate: Date
    },

    // Commission Structure
    commissionStructure: {
      baseSalary: Number,
      commissionRate: { type: Number, min: 0, max: 1 }, // Percentage
      bonusStructure: {
        monthlyTarget: Number,
        quarterlyBonus: Number,
        annualBonus: Number
      }
    },

    // Working Hours
    workingHours: {
      monday: { start: String, end: String, isWorking: { type: Boolean, default: true } },
      tuesday: { start: String, end: String, isWorking: { type: Boolean, default: true } },
      wednesday: { start: String, end: String, isWorking: { type: Boolean, default: true } },
      thursday: { start: String, end: String, isWorking: { type: Boolean, default: true } },
      friday: { start: String, end: String, isWorking: { type: Boolean, default: true } },
      saturday: { start: String, end: String, isWorking: { type: Boolean, default: false } },
      sunday: { start: String, end: String, isWorking: { type: Boolean, default: false } }
    }
  },

  // Agent/Customer Relationship
  relationships: {
    // For customers: assigned agents
    assignedAgents: [{
      agent: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
      assignedDate: { type: Date, default: Date.now },
      assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      relationshipType: {
        type: String,
        enum: ['primary', 'secondary', 'temporary'],
        default: 'primary'
      },
      notes: String,
      isActive: { type: Boolean, default: true }
    }],

    // For agents: assigned customers
    assignedCustomers: [{
      customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
      assignedDate: { type: Date, default: Date.now },
      assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      relationshipType: {
        type: String,
        enum: ['primary', 'secondary', 'temporary'],
        default: 'primary'
      },
      commissionSplit: { type: Number, min: 0, max: 1, default: 1 }, // 1 = 100% commission
      notes: String,
      isActive: { type: Boolean, default: true }
    }],

    // Customer segments/tags
    segments: [{
      type: String,
      enum: ['high_value', 'loyal', 'new', 'at_risk', 'vip', 'corporate', 'individual']
    }],

    // Customer lifetime value
    lifetimeValue: {
      totalPremium: { type: Number, default: 0 },
      totalClaims: { type: Number, default: 0 },
      totalPaid: { type: Number, default: 0 },
      profitMargin: { type: Number, default: 0 },
      lastCalculated: { type: Date, default: Date.now }
    }
  },

  // Communication History
  communicationHistory: [{
    type: {
      type: String,
      enum: ['email', 'sms', 'call', 'meeting', 'note'],
      required: true
    },
    direction: {
      type: String,
      enum: ['inbound', 'outbound'],
      required: true
    },
    subject: String,
    content: String,
    attachments: [{
      name: String,
      url: String,
      size: Number
    }],
    timestamp: { type: Date, default: Date.now },
    agent: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    duration: Number, // For calls
    outcome: {
      type: String,
      enum: ['successful', 'unsuccessful', 'pending', 'no_answer', 'callback_requested']
    },
    followUpDate: Date,
    isPrivate: { type: Boolean, default: false }
  }],

  // Marketing and Campaigns
  marketing: {
    leadSource: {
      type: String,
      enum: ['website', 'referral', 'social_media', 'advertisement', 'cold_call', 'event', 'partner']
    },
    leadSourceDetails: String,
    firstContactDate: Date,
    conversionDate: Date,

    campaigns: [{
      campaignId: String,
      campaignName: String,
      joinedDate: Date,
      status: {
        type: String,
        enum: ['active', 'completed', 'cancelled']
      },
      response: {
        type: String,
        enum: ['positive', 'negative', 'neutral', 'no_response']
      }
    }],

    interests: [{
      type: String,
      enum: ['motor_insurance', 'property_insurance', 'life_insurance', 'health_insurance', 'travel_insurance']
    }],

    unsubscribed: { type: Boolean, default: false },
    unsubscribeDate: Date,
    unsubscribeReason: String
  },

  // Compliance and Legal
  compliance: {
    gdprConsent: {
      given: { type: Boolean, default: false },
      givenAt: Date,
      version: String
    },
    termsAccepted: {
      accepted: { type: Boolean, default: false },
      acceptedAt: Date,
      version: String,
      ip: String
    },
    privacyPolicyAccepted: {
      accepted: { type: Boolean, default: false },
      acceptedAt: Date,
      version: String
    },
    dataProcessingConsent: {
      given: { type: Boolean, default: false },
      givenAt: Date,
      purposes: [String]
    },

    sanctionsCheck: {
      checked: { type: Boolean, default: false },
      checkedAt: Date,
      result: {
        type: String,
        enum: ['clear', 'hit', 'pending'],
        default: 'pending'
      },
      details: String
    },

    pepCheck: {
      checked: { type: Boolean, default: false },
      checkedAt: Date,
      isPEP: { type: Boolean, default: false },
      details: String
    }
  },

  // Integration Data
  integrations: {
    crmId: String,
    externalId: String,
    thirdPartyIds: {
      salesforce: String,
      hubspot: String,
      zapier: String
    },

    webhooks: [{
      url: String,
      events: [String],
      secret: String,
      isActive: { type: Boolean, default: true },
      createdAt: { type: Date, default: Date.now }
    }]
  },

  // Analytics and Metrics
  analytics: {
    pageViews: { type: Number, default: 0 },
    sessionDuration: { type: Number, default: 0 }, // in minutes
    featuresUsed: [String],
    lastActivityDate: Date,
    engagementScore: { type: Number, min: 0, max: 100, default: 50 },

    // Customer Journey
    journey: {
      stage: {
        type: String,
        enum: ['awareness', 'consideration', 'purchase', 'retention', 'advocacy'],
        default: 'awareness'
      },
      touchpoints: [{
        type: String,
        timestamp: Date,
        channel: String
      }],
      conversionEvents: [{
        event: String,
        timestamp: Date,
        value: Number
      }]
    }
  },

  // Tags and Categories
  tags: [String],
  categories: [{
    type: String,
    enum: ['individual', 'corporate', 'family', 'group', 'sme', 'enterprise']
  }],

  // Metadata
  metadata: {
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    source: { type: String, enum: ['web', 'mobile', 'api', 'import', 'migration'], default: 'web' },
    version: { type: Number, default: 1 },
    migratedFrom: String,
    importBatch: String
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for performance
userSchema.index({ email: 1, isActive: 1 });
userSchema.index({ phone: 1 });
userSchema.index({ role: 1, isActive: 1 });
userSchema.index({ createdAt: -1 });
userSchema.index({ lastLogin: -1 });
userSchema.index({ 'address.city': 1, 'address.state': 1 });
userSchema.index({ 'preferences.language': 1 });
userSchema.index({ 'marketing.leadSource': 1 });
userSchema.index({ 'compliance.sanctionsCheck.result': 1 });

// Virtuals
userSchema.virtual('age').get(function () {
  if (!this.dateOfBirth) return null;
  return moment().diff(moment(this.dateOfBirth), 'years');
});

userSchema.virtual('fullAddress').get(function () {
  if (!this.address) return '';
  const { street, city, state, zipCode, country } = this.address;
  return [street, city, state, zipCode, country].filter(Boolean).join(', ');
});

userSchema.virtual('isAccountLocked').get(function () {
  return !!(this.security.lockUntil && this.security.lockUntil > Date.now());
});

userSchema.virtual('daysSinceLastLogin').get(function () {
  if (!this.lastLogin) return null;
  return moment().diff(moment(this.lastLogin), 'days');
});

userSchema.virtual('accountAge').get(function () {
  return moment().diff(moment(this.createdAt), 'days');
});

userSchema.virtual('isMinor').get(function () {
  return this.age < 18;
});

userSchema.virtual('isSenior').get(function () {
  return this.age >= 65;
});

userSchema.virtual('hasActivePolicies').get(function () {
  // This would need to be populated or calculated via aggregation
  return false; // Placeholder
});

// Pre-save middleware
userSchema.pre('save', async function () {
  // Hash password if modified
  if (this.isModified('password')) {
    if (this.password.length < 8) {
      const error = new Error('Password must be at least 8 characters long');
      throw error;
    }
    this.password = await bcrypt.hash(this.password, 12);
    this.security.passwordChangedAt = new Date();
  }

  // Set default payment method
  if (this.isModified('paymentMethods') && this.paymentMethods.length > 0) {
    const hasDefault = this.paymentMethods.some(method => method.isDefault);
    if (!hasDefault) {
      this.paymentMethods[0].isDefault = true;
    }
  }

  // Update lastActivity
  this.lastActivity = new Date();

  // Generate employee ID for staff
  if (this.isModified('role') && ['agent', 'admin', 'claim_officer', 'underwriter', 'supervisor', 'manager'].includes(this.role) && !this.businessInfo.employeeId) {
    const rolePrefix = this.role.substring(0, 2).toUpperCase();
    const timestamp = Date.now().toString().slice(-4);
    const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    this.businessInfo.employeeId = `${rolePrefix}${timestamp}${random}`;
  }


});

// Pre-remove middleware
userSchema.pre('remove', async function () {
  // Clean up related data
  // This would cascade delete related records in a real implementation
  console.log(`Removing user ${this._id} and related data`);
});

// Instance methods
userSchema.methods.comparePassword = async function (candidatePassword) {
  if (!this.password) return false;
  return await bcrypt.compare(candidatePassword, this.password);
};

userSchema.methods.generateAuthToken = function () {
  const payload = {
    userId: this._id,
    email: this.email,
    role: this.role,
    fullName: this.fullName
  };

  return jwt.sign(payload, process.env.JWT_SECRET || 'fallback_secret', {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d'
  });
};

userSchema.methods.generatePasswordResetToken = function () {
  const resetToken = crypto.randomBytes(32).toString('hex');
  this.security.passwordResetToken = crypto.createHash('sha256').update(resetToken).digest('hex');
  this.security.passwordResetExpires = Date.now() + 10 * 60 * 1000; // 10 minutes
  return resetToken;
};

userSchema.methods.generateEmailVerificationToken = function () {
  const verificationToken = crypto.randomBytes(32).toString('hex');
  this.security.emailVerificationToken = crypto.createHash('sha256').update(verificationToken).digest('hex');
  this.security.emailVerificationExpires = Date.now() + 24 * 60 * 60 * 1000; // 24 hours
  return verificationToken;
};

userSchema.methods.generatePhoneVerificationToken = function () {
  const verificationToken = Math.floor(100000 + Math.random() * 900000).toString(); // 6-digit OTP
  this.security.phoneVerificationToken = crypto.createHash('sha256').update(verificationToken).digest('hex');
  this.security.phoneVerificationExpires = Date.now() + 10 * 60 * 1000; // 10 minutes
  return verificationToken;
};

userSchema.methods.incLoginAttempts = function () {
  if (this.security.loginAttempts >= 5) {
    this.security.lockUntil = Date.now() + 2 * 60 * 60 * 1000; // 2 hours
    this.security.loginAttempts = 0;
  } else {
    this.security.loginAttempts += 1;
  }
  return this.save({ validateBeforeSave: false });
};

userSchema.methods.resetLoginAttempts = function () {
  this.security.loginAttempts = 0;
  this.security.lockUntil = undefined;
  return this.save({ validateBeforeSave: false });
};

userSchema.methods.addLoginHistory = function (loginData) {
  this.loginHistory.unshift({
    timestamp: new Date(),
    ip: loginData.ip,
    userAgent: loginData.userAgent,
    deviceType: loginData.deviceType || 'desktop',
    browser: loginData.browser,
    os: loginData.os,
    location: loginData.location,
    success: loginData.success !== false,
    failureReason: loginData.failureReason,
    sessionId: loginData.sessionId
  });

  // Keep only last 100 entries
  if (this.loginHistory.length > 100) {
    this.loginHistory = this.loginHistory.slice(0, 100);
  }

  this.lastLogin = new Date();
  return this.save({ validateBeforeSave: false });
};

userSchema.methods.addSuspiciousActivity = function (activityData) {
  this.security.suspiciousActivity.unshift({
    type: activityData.type,
    timestamp: new Date(),
    ip: activityData.ip,
    userAgent: activityData.userAgent,
    location: activityData.location,
    action: activityData.action
  });

  // Keep only last 50 entries
  if (this.security.suspiciousActivity.length > 50) {
    this.security.suspiciousActivity = this.security.suspiciousActivity.slice(0, 50);
  }

  return this.save({ validateBeforeSave: false });
};

userSchema.methods.verifyEmail = function () {
  this.isVerified = true;
  this.security.emailVerificationToken = undefined;
  this.security.emailVerificationExpires = undefined;
  return this.save({ validateBeforeSave: false });
};

userSchema.methods.verifyPhone = function () {
  this.identification.isVerified = true;
  this.security.phoneVerificationToken = undefined;
  this.security.phoneVerificationExpires = undefined;
  return this.save({ validateBeforeSave: false });
};

userSchema.methods.updateProfile = function (updateData) {
  Object.assign(this, updateData);
  this.metadata.updatedBy = updateData.updatedBy;
  return this.save();
};

userSchema.methods.deactivate = function (reason) {
  this.isActive = false;
  this.isSuspended = true;
  this.suspensionReason = reason;
  this.suspensionDate = new Date();
  return this.save();
};

userSchema.methods.reactivate = function () {
  this.isActive = true;
  this.isSuspended = false;
  this.suspensionReason = undefined;
  this.suspensionDate = undefined;
  this.suspensionEndDate = undefined;
  return this.save();
};

userSchema.methods.getAssignedCustomers = function () {
  return this.relationships.assignedCustomers.filter(rel => rel.isActive);
};

userSchema.methods.getAssignedAgents = function () {
  return this.relationships.assignedAgents.filter(rel => rel.isActive);
};

userSchema.methods.assignCustomer = function (customerId, options = {}) {
  const existingIndex = this.relationships.assignedCustomers.findIndex(
    rel => rel.customer.toString() === customerId.toString()
  );

  if (existingIndex >= 0) {
    // Update existing assignment
    Object.assign(this.relationships.assignedCustomers[existingIndex], options);
  } else {
    // Add new assignment
    this.relationships.assignedCustomers.push({
      customer: customerId,
      ...options,
      assignedDate: new Date(),
      isActive: true
    });
  }

  return this.save();
};

userSchema.methods.unassignCustomer = function (customerId) {
  const index = this.relationships.assignedCustomers.findIndex(
    rel => rel.customer.toString() === customerId.toString()
  );

  if (index >= 0) {
    this.relationships.assignedCustomers[index].isActive = false;
  }

  return this.save();
};

userSchema.methods.addCommunication = function (communicationData) {
  this.communicationHistory.unshift({
    ...communicationData,
    timestamp: new Date()
  });

  // Keep only last 200 entries
  if (this.communicationHistory.length > 200) {
    this.communicationHistory = this.communicationHistory.slice(0, 200);
  }

  return this.save();
};

userSchema.methods.getRecentCommunications = function (limit = 10) {
  return this.communicationHistory.slice(0, limit);
};

userSchema.methods.calculateLifetimeValue = function () {
  // This would typically involve aggregation queries
  // For now, return current values
  return {
    totalPremium: this.relationships.lifetimeValue.totalPremium,
    totalClaims: this.relationships.lifetimeValue.totalClaims,
    totalPaid: this.relationships.lifetimeValue.totalPaid,
    profitMargin: this.relationships.lifetimeValue.profitMargin,
    netWorth: this.relationships.lifetimeValue.totalPremium - this.relationships.lifetimeValue.totalPaid
  };
};

userSchema.methods.isInSegment = function (segment) {
  return this.relationships.segments.includes(segment);
};

userSchema.methods.addToSegment = function (segment) {
  if (!this.relationships.segments.includes(segment)) {
    this.relationships.segments.push(segment);
    return this.save();
  }
  return this;
};

userSchema.methods.removeFromSegment = function (segment) {
  const index = this.relationships.segments.indexOf(segment);
  if (index > -1) {
    this.relationships.segments.splice(index, 1);
    return this.save();
  }
  return this;
};

userSchema.methods.hasPermission = function (permission) {
  // Simple permission system based on role
  const rolePermissions = {
    customer: ['view_own_profile', 'view_own_policies', 'view_own_claims', 'create_claim', 'update_profile'],
    agent: [
      'view_own_profile', 'view_assigned_customers', 'view_customer_policies', 'view_customer_claims',
      'create_policy', 'update_policy', 'create_claim', 'update_claim', 'view_reports'
    ],
    claim_officer: [
      'view_all_claims', 'update_claim_status', 'process_claims', 'view_claim_reports',
      'view_customer_details', 'create_claim_notes'
    ],
    underwriter: [
      'review_policies', 'approve_policies', 'reject_policies', 'view_underwriting_reports',
      'set_premium_rates', 'view_risk_assessments'
    ],
    admin: ['*'], // All permissions
    supervisor: [
      'view_team_performance', 'manage_team', 'approve_actions', 'view_advanced_reports',
      'manage_permissions', 'audit_actions'
    ],
    manager: [
      'view_department_performance', 'manage_department', 'strategic_planning',
      'budget_management', 'policy_approval', 'executive_reports'
    ]
  };

  const userPermissions = rolePermissions[this.role] || [];
  return userPermissions.includes('*') || userPermissions.includes(permission);
};

userSchema.methods.getDashboardStats = function () {
  // This would typically aggregate data from related collections
  return {
    policiesCount: 0, // Would be calculated
    activePoliciesCount: 0,
    claimsCount: 0,
    pendingClaimsCount: 0,
    totalPremium: 0,
    totalPaid: 0,
    lastActivity: this.lastActivity
  };
};

userSchema.methods.exportData = function (fields = []) {
  const exportableData = {
    basicInfo: {
      fullName: this.fullName,
      email: this.email,
      phone: this.phone,
      role: this.role,
      isActive: this.isActive,
      createdAt: this.createdAt
    }
  };

  if (fields.includes('address') && this.address) {
    exportableData.address = this.address;
  }

  if (fields.includes('financial') && this.financialInfo) {
    exportableData.financialInfo = {
      ...this.financialInfo,
      creditScore: undefined // Never export sensitive data
    };
  }

  if (fields.includes('business') && this.businessInfo) {
    exportableData.businessInfo = this.businessInfo;
  }

  if (fields.includes('preferences')) {
    exportableData.preferences = this.preferences;
  }

  return exportableData;
};

userSchema.methods.anonymize = function () {
  // GDPR compliance - anonymize user data
  this.fullName = `Anonymous User ${this._id.toString().slice(-6)}`;
  this.email = `anonymous${this._id.toString().slice(-6)}@deleted.local`;
  this.phone = null;
  this.address = {};
  this.financialInfo = {};
  this.identification = {};
  this.paymentMethods = [];
  this.security = {};
  this.communicationHistory = [];
  this.relationships = {};
  this.isActive = false;
  this.isSuspended = true;
  this.suspensionReason = 'Data anonymized for GDPR compliance';

  return this.save();
};

userSchema.methods.addSuspiciousActivity = function (activity) {
  if (!this.security.suspiciousActivity) {
    this.security.suspiciousActivity = [];
  }
  const location = typeof activity.location === 'object'
    ? JSON.stringify(activity.location)
    : activity.location;

  this.security.suspiciousActivity.push({
    type: activity.type,
    timestamp: new Date(),
    ip: activity.ip,
    userAgent: activity.userAgent,
    location: location,
    action: activity.action
  });

  // Bypass validation to ensure critical security logging persists
  return this.save({ validateBeforeSave: false });
};

// Duplicate hook removed

// Compare password
userSchema.methods.comparePassword = async function (enteredPassword) {
  try {
    return await bcrypt.compare(enteredPassword, this.password);
  } catch (error) {
    return false;
  }
};

// Generate Password Reset Token
userSchema.methods.getResetPasswordToken = function () {
  const resetToken = crypto.randomBytes(20).toString('hex');
  this.security.passwordResetToken = crypto.createHash('sha256').update(resetToken).digest('hex');
  this.security.passwordResetExpires = Date.now() + 10 * 60 * 1000; // 10 minutes
  return resetToken;
};

// Static methods
userSchema.statics.findByEmail = function (email) {
  return this.findOne({ email: email.toLowerCase() });
};

userSchema.statics.findByPhone = function (phone) {
  return this.findOne({ phone });
};

userSchema.statics.findByEmployeeId = function (employeeId) {
  return this.findOne({ 'businessInfo.employeeId': employeeId.toUpperCase() });
};

userSchema.statics.findActiveUsers = function () {
  return this.find({ isActive: true, isSuspended: false });
};

userSchema.statics.findUsersByRole = function (role) {
  return this.find({ role, isActive: true });
};

userSchema.statics.getUserStats = async function () {
  const stats = await this.aggregate([
    {
      $group: {
        _id: null,
        totalUsers: { $sum: 1 },
        activeUsers: { $sum: { $cond: ['$isActive', 1, 0] } },
        verifiedUsers: { $sum: { $cond: ['$isVerified', 1, 0] } },
        suspendedUsers: { $sum: { $cond: ['$isSuspended', 1, 0] } }
      }
    },
    {
      $project: {
        _id: 0,
        totalUsers: 1,
        activeUsers: 1,
        verifiedUsers: 1,
        suspendedUsers: 1,
        inactiveUsers: { $subtract: ['$totalUsers', '$activeUsers'] }
      }
    }
  ]);

  return stats[0] || {
    totalUsers: 0,
    activeUsers: 0,
    verifiedUsers: 0,
    suspendedUsers: 0,
    inactiveUsers: 0
  };
};

userSchema.statics.searchUsers = function (searchTerm, filters = {}) {
  const query = {
    $and: [
      {
        $or: [
          { fullName: new RegExp(searchTerm, 'i') },
          { email: new RegExp(searchTerm, 'i') },
          { phone: new RegExp(searchTerm, 'i') },
          { 'businessInfo.employeeId': new RegExp(searchTerm, 'i') }
        ]
      }
    ]
  };

  // Add filters
  if (filters.role) query.$and.push({ role: filters.role });
  if (filters.isActive !== undefined) query.$and.push({ isActive: filters.isActive });
  if (filters.isVerified !== undefined) query.$and.push({ isVerified: filters.isVerified });

  return this.find(query).limit(50);
};

userSchema.statics.createUser = async function (userData) {
  const user = new this(userData);

  // Set metadata
  user.metadata.createdBy = userData.createdBy;
  user.metadata.source = userData.source || 'web';

  await user.save();
  return user;
};

userSchema.statics.bulkCreateUsers = async function (usersData, createdBy) {
  const users = usersData.map(data => ({
    ...data,
    metadata: {
      ...data.metadata,
      createdBy,
      source: 'import',
      importBatch: new Date().toISOString()
    }
  }));

  return this.insertMany(users);
};

// Plugins and additional functionality would go here
// userSchema.plugin(mongoosePaginate);
// userSchema.plugin(mongooseAggregatePaginate);

export default mongoose.model("User", userSchema);
