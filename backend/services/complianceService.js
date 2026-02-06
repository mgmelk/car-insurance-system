import { AuditLog } from '../models/AuditLog.js';
import { Policy } from '../models/Policy.js';
import { Claim } from '../models/Claim.js';
import { User } from '../models/User.js';
import { Payment } from '../models/Payment.js';
import fs from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import { fileURLToPath } from 'url';
import crypto from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

class ComplianceService {
  constructor() {
    this.regulatoryReports = new Map();
    this.auditTrailConfig = {
      retentionPeriod: 7 * 365 * 24 * 60 * 60 * 1000, // 7 years
      encryptionKey: process.env.AUDIT_ENCRYPTION_KEY || 'default-key-change-in-production',
      hashAlgorithm: 'sha256'
    };

    this.initializeComplianceChecks();
  }

  initializeComplianceChecks() {
    // Initialize regulatory compliance checks
    this.complianceChecks = {
      // Ethiopian Insurance Regulatory Requirements
      'data_protection': this.checkDataProtectionCompliance.bind(this),
      'financial_reporting': this.checkFinancialReportingCompliance.bind(this),
      'claims_processing': this.checkClaimsProcessingCompliance.bind(this),
      'customer_protection': this.checkCustomerProtectionCompliance.bind(this),
      'anti_fraud': this.checkAntiFraudCompliance.bind(this),

      // International Standards
      'gdpr_compliance': this.checkGDPRCompliance.bind(this),
      'aml_compliance': this.checkAMLCompliance.bind(this),
      'risk_management': this.checkRiskManagementCompliance.bind(this)
    };
  }

  // Comprehensive Audit Trail Management
  async logAuditEvent(eventData) {
    try {
      const {
        userId,
        action,
        resource,
        resourceId,
        details = {},
        ipAddress,
        userAgent,
        sessionId,
        level = 'info'
      } = eventData;

      // Create audit entry with integrity protection
      const auditEntry = {
        userId,
        action,
        resource,
        resourceId,
        details: this.sanitizeAuditDetails(details),
        ipAddress,
        userAgent,
        sessionId,
        level,
        timestamp: new Date()
      };

      // Generate integrity hash
      auditEntry.integrityHash = this.generateIntegrityHash(auditEntry);

      // Encrypt sensitive data if needed
      if (this.containsSensitiveData(details)) {
        auditEntry.details = this.encryptSensitiveData(auditEntry.details);
        auditEntry.isEncrypted = true;
      }

      // Add compliance metadata
      auditEntry.compliance = {
        regulatoryRequirement: this.determineRegulatoryRequirement(action, resource),
        dataClassification: this.classifyData(details),
        retentionCategory: this.determineRetentionCategory(action)
      };

      // Store audit entry
      const auditLog = new AuditLog(auditEntry);
      await auditLog.save();

      // Check for compliance violations
      await this.checkComplianceViolation(auditEntry);

      // Archive old entries if needed
      await this.manageAuditRetention();

      return auditLog;
    } catch (error) {
      console.error('Audit logging error:', error);
      // Ensure audit failures are logged to alternative system
      await this.logAuditFailure(error, eventData);
      throw error;
    }
  }

  sanitizeAuditDetails(details) {
    const sanitized = { ...details };

    // Remove or mask sensitive information
    const sensitiveFields = [
      'password', 'ssn', 'creditCard', 'bankAccount',
      'socialSecurity', 'passport', 'license'
    ];

    sensitiveFields.forEach(field => {
      if (sanitized[field]) {
        sanitized[field] = '[REDACTED]';
      }
    });

    // Truncate large data fields
    Object.keys(sanitized).forEach(key => {
      if (typeof sanitized[key] === 'string' && sanitized[key].length > 1000) {
        sanitized[key] = sanitized[key].substring(0, 1000) + '...[TRUNCATED]';
      }
    });

    return sanitized;
  }

  generateIntegrityHash(data) {
    const hashData = JSON.stringify({
      ...data,
      timestamp: data.timestamp.toISOString()
    });

    return crypto.createHash(this.auditTrailConfig.hashAlgorithm)
      .update(hashData)
      .digest('hex');
  }

  containsSensitiveData(details) {
    const sensitivePatterns = [
      /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/, // Credit card
      /\b\d{3}[\s-]?\d{2}[\s-]?\d{4}\b/, // SSN
      /\b[A-Z]{2}\d{7}\b/, // Passport
      /\b\d{9}\b/, // License number
      /password/i,
      /secret/i,
      /key/i
    ];

    const detailsString = JSON.stringify(details);
    return sensitivePatterns.some(pattern => pattern.test(detailsString));
  }

  encryptSensitiveData(data) {
    const algorithm = 'aes-256-gcm';
    const key = crypto.scryptSync(this.auditTrailConfig.encryptionKey, 'salt', 32);
    const iv = crypto.randomBytes(16);

    const cipher = crypto.createCipher(algorithm, key);
    let encrypted = cipher.update(JSON.stringify(data), 'utf8', 'hex');
    encrypted += cipher.final('hex');

    const authTag = cipher.getAuthTag();

    return {
      encrypted,
      iv: iv.toString('hex'),
      authTag: authTag.toString('hex'),
      algorithm
    };
  }

  decryptSensitiveData(encryptedData) {
    try {
      const algorithm = encryptedData.algorithm;
      const key = crypto.scryptSync(this.auditTrailConfig.encryptionKey, 'salt', 32);
      const iv = Buffer.from(encryptedData.iv, 'hex');
      const authTag = Buffer.from(encryptedData.authTag, 'hex');

      const decipher = crypto.createDecipher(algorithm, key);
      decipher.setAuthTag(authTag);

      let decrypted = decipher.update(encryptedData.encrypted, 'hex', 'utf8');
      decrypted += decipher.final('utf8');

      return JSON.parse(decrypted);
    } catch (error) {
      console.error('Data decryption error:', error);
      return null;
    }
  }

  determineRegulatoryRequirement(action, resource) {
    const regulatoryMap = {
      'user_create': 'data_protection',
      'user_update': 'data_protection',
      'policy_create': 'financial_reporting',
      'policy_update': 'financial_reporting',
      'claim_create': 'claims_processing',
      'claim_update': 'claims_processing',
      'payment_process': 'financial_reporting',
      'data_export': 'data_protection',
      'admin_login': 'access_control'
    };

    return regulatoryMap[`${resource}_${action}`] || regulatoryMap[action] || 'general_compliance';
  }

  classifyData(details) {
    if (this.containsPersonalData(details)) return 'personal';
    if (this.containsFinancialData(details)) return 'financial';
    if (this.containsHealthData(details)) return 'health';
    return 'general';
  }

  containsPersonalData(details) {
    const personalFields = ['name', 'email', 'phone', 'address', 'dob', 'nationality'];
    return personalFields.some(field => details.hasOwnProperty(field));
  }

  containsFinancialData(details) {
    const financialFields = ['amount', 'premium', 'payment', 'bank', 'salary'];
    return financialFields.some(field => details.hasOwnProperty(field));
  }

  containsHealthData(details) {
    const healthFields = ['medical', 'health', 'condition', 'treatment', 'diagnosis'];
    return healthFields.some(field => details.hasOwnProperty(field));
  }

  determineRetentionCategory(action) {
    const retentionMap = {
      'user_delete': 'permanent',
      'data_breach': 'permanent',
      'fraud_alert': 'long_term',
      'financial_transaction': 'long_term',
      'admin_action': 'long_term',
      'user_action': 'standard'
    };

    return retentionMap[action] || 'standard';
  }

  async checkComplianceViolation(auditEntry) {
    const violations = [];

    // Check for suspicious patterns
    if (auditEntry.action === 'login_failed' && auditEntry.details?.attempts > 5) {
      violations.push({
        type: 'brute_force_attempt',
        severity: 'high',
        description: 'Multiple failed login attempts detected'
      });
    }

    if (auditEntry.action === 'data_access' && auditEntry.details?.unauthorized) {
      violations.push({
        type: 'unauthorized_access',
        severity: 'critical',
        description: 'Unauthorized data access attempt'
      });
    }

    if (auditEntry.resource === 'financial' && !auditEntry.details?.auditApproved) {
      violations.push({
        type: 'missing_audit_trail',
        severity: 'medium',
        description: 'Financial transaction without proper audit approval'
      });
    }

    // Log violations
    for (const violation of violations) {
      await this.logComplianceViolation(violation, auditEntry);
    }

    return violations;
  }

  async logComplianceViolation(violation, auditEntry) {
    await AuditLog.create({
      userId: auditEntry.userId,
      action: 'compliance_violation',
      resource: 'compliance_system',
      details: {
        violation,
        originalEntry: auditEntry._id,
        timestamp: new Date()
      },
      level: 'error',
      ipAddress: auditEntry.ipAddress,
      userAgent: 'Compliance Monitor'
    });
  }

  async manageAuditRetention() {
    try {
      const cutoffDate = new Date(Date.now() - this.auditTrailConfig.retentionPeriod);

      // Find entries older than retention period
      const oldEntries = await AuditLog.find({
        createdAt: { $lt: cutoffDate },
        'compliance.retentionCategory': { $ne: 'permanent' }
      });

      if (oldEntries.length > 0) {
        // Archive entries (in production, move to long-term storage)
        console.log(`Archiving ${oldEntries.length} audit entries`);

        // Create archive file
        const archivePath = path.join(__dirname, '../archives');
        if (!fs.existsSync(archivePath)) {
          fs.mkdirSync(archivePath, { recursive: true });
        }

        const archiveFile = path.join(archivePath, `audit_archive_${Date.now()}.json`);
        fs.writeFileSync(archiveFile, JSON.stringify(oldEntries, null, 2));

        // Remove from database
        await AuditLog.deleteMany({
          _id: { $in: oldEntries.map(e => e._id) }
        });
      }
    } catch (error) {
      console.error('Audit retention management error:', error);
    }
  }

  async logAuditFailure(error, originalEvent) {
    // Log to file system as fallback
    const logEntry = {
      timestamp: new Date(),
      error: error.message,
      originalEvent,
      level: 'critical'
    };

    const logPath = path.join(__dirname, '../logs/audit_failures.log');
    const logDir = path.dirname(logPath);

    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }

    fs.appendFileSync(logPath, JSON.stringify(logEntry) + '\n');
  }

  // Regulatory Reporting
  async generateRegulatoryReport(reportType, period) {
    try {
      const reportData = await this.collectReportData(reportType, period);
      const validatedData = await this.validateReportData(reportData, reportType);
      const formattedReport = await this.formatRegulatoryReport(validatedData, reportType);

      // Generate digital signature for report integrity
      const signature = this.generateReportSignature(formattedReport);

      const report = {
        ...formattedReport,
        signature,
        generatedAt: new Date(),
        compliance: {
          standard: this.getComplianceStandard(reportType),
          validationStatus: 'passed',
          retentionPeriod: '7_years'
        }
      };

      // Store report for audit trail
      await this.storeRegulatoryReport(report);

      return report;
    } catch (error) {
      console.error(`Regulatory report generation error for ${reportType}:`, error);
      throw error;
    }
  }

  async collectReportData(reportType, period) {
    const { startDate, endDate } = this.parsePeriod(period);

    switch (reportType) {
      case 'financial_performance':
        return await this.collectFinancialData(startDate, endDate);

      case 'claims_experience':
        return await this.collectClaimsData(startDate, endDate);

      case 'customer_protection':
        return await this.collectCustomerData(startDate, endDate);

      case 'data_protection':
        return await this.collectDataProtectionData(startDate, endDate);

      case 'anti_fraud':
        return await this.collectFraudData(startDate, endDate);

      default:
        throw new Error(`Unknown report type: ${reportType}`);
    }
  }

  async collectFinancialData(startDate, endDate) {
    const policies = await Policy.find({
      createdAt: { $gte: startDate, $lte: endDate }
    });

    const payments = await Payment.find({
      createdAt: { $gte: startDate, $lte: endDate },
      status: 'completed'
    });

    const totalPremium = policies.reduce((sum, policy) =>
      sum + (policy.premiumBreakdown?.totalPayable || 0), 0
    );

    const totalPayments = payments.reduce((sum, payment) => sum + payment.amount, 0);

    return {
      totalPolicies: policies.length,
      totalPremium,
      totalPayments,
      outstandingPremium: totalPremium - totalPayments,
      premiumByLineOfBusiness: this.groupByLineOfBusiness(policies),
      paymentMethods: this.groupByPaymentMethod(payments)
    };
  }

  async collectClaimsData(startDate, endDate) {
    const claims = await Claim.find({
      createdAt: { $gte: startDate, $lte: endDate }
    });

    const approvedClaims = claims.filter(c => c.status === 'approved');
    const totalClaimAmount = approvedClaims.reduce((sum, claim) => sum + (claim.approvedAmount || 0), 0);

    return {
      totalClaims: claims.length,
      approvedClaims: approvedClaims.length,
      rejectedClaims: claims.filter(c => c.status === 'rejected').length,
      pendingClaims: claims.filter(c => c.status === 'pending').length,
      totalClaimAmount,
      averageClaimAmount: approvedClaims.length > 0 ? totalClaimAmount / approvedClaims.length : 0,
      claimsByType: this.groupClaimsByType(claims),
      claimsByRegion: this.groupClaimsByRegion(claims),
      processingTime: this.calculateAverageProcessingTime(claims)
    };
  }

  async collectCustomerData(startDate, endDate) {
    const users = await User.find({
      createdAt: { $gte: startDate, $lte: endDate }
    });

    const complaints = await AuditLog.find({
      action: 'complaint_filed',
      createdAt: { $gte: startDate, $lte: endDate }
    });

    return {
      totalCustomers: users.length,
      newCustomers: users.length,
      activeCustomers: users.filter(u => u.isActive).length,
      complaintsReceived: complaints.length,
      complaintsResolved: complaints.filter(c => c.details?.status === 'resolved').length,
      averageResolutionTime: this.calculateAverageResolutionTime(complaints),
      customerSatisfaction: await this.calculateCustomerSatisfaction(startDate, endDate)
    };
  }

  async collectDataProtectionData(startDate, endDate) {
    const dataAccessLogs = await AuditLog.find({
      action: { $in: ['data_access', 'data_export', 'data_deletion'] },
      createdAt: { $gte: startDate, $lte: endDate }
    });

    const dataBreaches = await AuditLog.find({
      action: 'data_breach',
      createdAt: { $gte: startDate, $lte: endDate }
    });

    return {
      dataAccessRequests: dataAccessLogs.length,
      dataExports: dataAccessLogs.filter(log => log.action === 'data_export').length,
      dataDeletions: dataAccessLogs.filter(log => log.action === 'data_deletion').length,
      dataBreaches: dataBreaches.length,
      consentRecords: await this.countConsentRecords(startDate, endDate),
      privacyComplaints: await this.countPrivacyComplaints(startDate, endDate)
    };
  }

  async collectFraudData(startDate, endDate) {
    const fraudAlerts = await AuditLog.find({
      action: 'fraud_alert',
      createdAt: { $gte: startDate, $lte: endDate }
    });

    const suspiciousActivities = await AuditLog.find({
      level: 'warning',
      details: { $regex: /suspicious|fraud/ },
      createdAt: { $gte: startDate, $lte: endDate }
    });

    return {
      fraudAlerts: fraudAlerts.length,
      suspiciousActivities: suspiciousActivities.length,
      investigationsInitiated: fraudAlerts.filter(alert => alert.details?.investigationStarted).length,
      fraudLossesPrevented: this.calculateFraudLossesPrevented(fraudAlerts),
      fraudDetectionAccuracy: await this.calculateFraudDetectionAccuracy(startDate, endDate)
    };
  }

  groupByLineOfBusiness(policies) {
    const groups = {};
    policies.forEach(policy => {
      const lob = policy.lineOfBusiness || 'unknown';
      if (!groups[lob]) groups[lob] = { count: 0, premium: 0 };
      groups[lob].count++;
      groups[lob].premium += policy.premiumBreakdown?.totalPayable || 0;
    });
    return groups;
  }

  groupByPaymentMethod(payments) {
    const groups = {};
    payments.forEach(payment => {
      const method = payment.paymentMethod || 'unknown';
      if (!groups[method]) groups[method] = { count: 0, amount: 0 };
      groups[method].count++;
      groups[method].amount += payment.amount;
    });
    return groups;
  }

  groupClaimsByType(claims) {
    const groups = {};
    claims.forEach(claim => {
      const type = claim.typeOfLoss || 'unknown';
      if (!groups[type]) groups[type] = { count: 0, amount: 0 };
      groups[type].count++;
      groups[type].amount += claim.approvedAmount || 0;
    });
    return groups;
  }

  groupClaimsByRegion(claims) {
    const groups = {};
    claims.forEach(claim => {
      const region = this.extractRegionFromLocation(claim.incidentLocation);
      if (!groups[region]) groups[region] = { count: 0, amount: 0 };
      groups[region].count++;
      groups[region].amount += claim.approvedAmount || 0;
    });
    return groups;
  }

  extractRegionFromLocation(location) {
    if (!location) return 'unknown';

    const regionMap = {
      'Addis Ababa': 'Addis Ababa',
      'Oromia': 'Oromia',
      'Amhara': 'Amhara',
      'Tigray': 'Tigray',
      'SNNPR': 'SNNPR',
      'Afar': 'Afar',
      'Somali': 'Somali',
      'Gambella': 'Gambella',
      'Benishangul': 'Benishangul',
      'Harari': 'Harari',
      'Dire Dawa': 'Dire Dawa'
    };

    for (const [key, value] of Object.entries(regionMap)) {
      if (location.toLowerCase().includes(key.toLowerCase())) {
        return value;
      }
    }

    return 'other';
  }

  calculateAverageProcessingTime(claims) {
    const processedClaims = claims.filter(c => c.status === 'approved' || c.status === 'rejected');

    if (processedClaims.length === 0) return 0;

    const totalTime = processedClaims.reduce((sum, claim) => {
      const created = new Date(claim.createdAt);
      const processed = new Date(claim.updatedAt || claim.createdAt);
      return sum + (processed - created);
    }, 0);

    return totalTime / processedClaims.length / (1000 * 60 * 60 * 24); // Convert to days
  }

  calculateAverageResolutionTime(complaints) {
    const resolvedComplaints = complaints.filter(c => c.details?.status === 'resolved');

    if (resolvedComplaints.length === 0) return 0;

    const totalTime = resolvedComplaints.reduce((sum, complaint) => {
      const created = new Date(complaint.createdAt);
      const resolved = new Date(complaint.details?.resolvedAt || complaint.createdAt);
      return sum + (resolved - created);
    }, 0);

    return totalTime / resolvedComplaints.length / (1000 * 60 * 60 * 24); // Convert to days
  }

  async calculateCustomerSatisfaction(startDate, endDate) {
    // Simplified customer satisfaction calculation
    // In real implementation, this would analyze survey responses, complaint resolution rates, etc.
    const surveys = await AuditLog.find({
      action: 'satisfaction_survey',
      createdAt: { $gte: startDate, $lte: endDate }
    });

    if (surveys.length === 0) return 0;

    const totalScore = surveys.reduce((sum, survey) => sum + (survey.details?.score || 0), 0);
    return totalScore / surveys.length;
  }

  async countConsentRecords(startDate, endDate) {
    return await AuditLog.countDocuments({
      action: 'consent_given',
      createdAt: { $gte: startDate, $lte: endDate }
    });
  }

  async countPrivacyComplaints(startDate, endDate) {
    return await AuditLog.countDocuments({
      action: 'privacy_complaint',
      createdAt: { $gte: startDate, $lte: endDate }
    });
  }

  calculateFraudLossesPrevented(fraudAlerts) {
    return fraudAlerts.reduce((sum, alert) => sum + (alert.details?.potentialLoss || 0), 0);
  }

  async calculateFraudDetectionAccuracy(startDate, endDate) {
    // Simplified accuracy calculation
    const totalAlerts = await AuditLog.countDocuments({
      action: 'fraud_alert',
      createdAt: { $gte: startDate, $lte: endDate }
    });

    const confirmedFraud = await AuditLog.countDocuments({
      action: 'fraud_confirmed',
      createdAt: { $gte: startDate, $lte: endDate }
    });

    return totalAlerts > 0 ? (confirmedFraud / totalAlerts) * 100 : 0;
  }

  parsePeriod(period) {
    const now = new Date();
    let startDate, endDate;

    switch (period) {
      case 'monthly':
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
        endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0);
        break;
      case 'quarterly':
        const quarterStart = Math.floor(now.getMonth() / 3) * 3;
        startDate = new Date(now.getFullYear(), quarterStart, 1);
        endDate = new Date(now.getFullYear(), quarterStart + 3, 0);
        break;
      case 'yearly':
        startDate = new Date(now.getFullYear(), 0, 1);
        endDate = new Date(now.getFullYear(), 11, 31);
        break;
      default:
        // Last 30 days
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        endDate = now;
    }

    return { startDate, endDate };
  }

  async validateReportData(data, reportType) {
    const validationRules = this.getValidationRules(reportType);
    const errors = [];

    // Check required fields
    for (const field of validationRules.required) {
      if (!data.hasOwnProperty(field) || data[field] === null || data[field] === undefined) {
        errors.push(`Missing required field: ${field}`);
      }
    }

    // Check data ranges
    for (const [field, rule] of Object.entries(validationRules.ranges || {})) {
      const value = data[field];
      if (value !== undefined) {
        if (rule.min !== undefined && value < rule.min) {
          errors.push(`Field ${field} is below minimum value: ${rule.min}`);
        }
        if (rule.max !== undefined && value > rule.max) {
          errors.push(`Field ${field} exceeds maximum value: ${rule.max}`);
        }
      }
    }

    // Check data consistency
    if (data.totalPremium && data.totalPayments && data.totalPayments > data.totalPremium) {
      errors.push('Total payments cannot exceed total premium');
    }

    if (errors.length > 0) {
      throw new Error(`Report validation failed: ${errors.join(', ')}`);
    }

    return data;
  }

  getValidationRules(reportType) {
    const baseRules = {
      required: ['totalPolicies', 'totalPremium'],
      ranges: {
        totalPolicies: { min: 0 },
        totalPremium: { min: 0 },
        totalPayments: { min: 0 }
      }
    };

    const specificRules = {
      financial_performance: {
        required: ['totalPolicies', 'totalPremium', 'totalPayments', 'premiumByLineOfBusiness'],
        ranges: {
          totalPolicies: { min: 0 },
          totalPremium: { min: 0 },
          totalPayments: { min: 0, max: 10000000 } // Max 10M for validation
        }
      },
      claims_experience: {
        required: ['totalClaims', 'approvedClaims', 'totalClaimAmount'],
        ranges: {
          totalClaims: { min: 0 },
          approvedClaims: { min: 0 },
          totalClaimAmount: { min: 0 }
        }
      }
    };

    return specificRules[reportType] || baseRules;
  }

  async formatRegulatoryReport(data, reportType) {
    const templates = {
      financial_performance: this.formatFinancialReport.bind(this),
      claims_experience: this.formatClaimsReport.bind(this),
      customer_protection: this.formatCustomerReport.bind(this),
      data_protection: this.formatDataProtectionReport.bind(this),
      anti_fraud: this.formatFraudReport.bind(this)
    };

    const formatter = templates[reportType];
    if (!formatter) {
      throw new Error(`No formatter available for report type: ${reportType}`);
    }

    return await formatter(data);
  }

  formatFinancialReport(data) {
    return {
      reportType: 'Financial Performance Report',
      period: 'Monthly',
      summary: {
        totalPremiumWritten: data.totalPremium,
        totalPremiumCollected: data.totalPayments,
        outstandingPremium: data.outstandingPremium,
        collectionRate: data.totalPremium > 0 ? (data.totalPayments / data.totalPremium) * 100 : 0
      },
      breakdown: {
        byLineOfBusiness: data.premiumByLineOfBusiness,
        byPaymentMethod: data.paymentMethods
      },
      keyMetrics: {
        policiesIssued: data.totalPolicies,
        averagePremium: data.totalPolicies > 0 ? data.totalPremium / data.totalPolicies : 0
      }
    };
  }

  formatClaimsReport(data) {
    return {
      reportType: 'Claims Experience Report',
      period: 'Monthly',
      summary: {
        claimsReceived: data.totalClaims,
        claimsApproved: data.approvedClaims,
        claimsRejected: data.rejectedClaims,
        claimsPending: data.pendingClaims,
        approvalRate: data.totalClaims > 0 ? (data.approvedClaims / data.totalClaims) * 100 : 0
      },
      financials: {
        totalClaimAmount: data.totalClaimAmount,
        averageClaimAmount: data.averageClaimAmount,
        lossRatio: 0 // Would be calculated based on earned premium
      },
      breakdown: {
        byTypeOfLoss: data.claimsByType,
        byRegion: data.claimsByRegion
      },
      performance: {
        averageProcessingTime: data.processingTime
      }
    };
  }

  formatCustomerReport(data) {
    return {
      reportType: 'Customer Protection Report',
      period: 'Monthly',
      customerBase: {
        totalCustomers: data.totalCustomers,
        newCustomers: data.newCustomers,
        activeCustomers: data.activeCustomers,
        customerRetentionRate: data.totalCustomers > 0 ? (data.activeCustomers / data.totalCustomers) * 100 : 0
      },
      complaints: {
        received: data.complaintsReceived,
        resolved: data.complaintsResolved,
        resolutionRate: data.complaintsReceived > 0 ? (data.complaintsResolved / data.complaintsReceived) * 100 : 0,
        averageResolutionTime: data.averageResolutionTime
      },
      satisfaction: {
        overallScore: data.customerSatisfaction,
        scoreInterpretation: this.interpretSatisfactionScore(data.customerSatisfaction)
      }
    };
  }

  formatDataProtectionReport(data) {
    return {
      reportType: 'Data Protection Compliance Report',
      period: 'Monthly',
      dataHandling: {
        accessRequests: data.dataAccessRequests,
        dataExports: data.dataExports,
        dataDeletions: data.dataDeletions
      },
      securityIncidents: {
        dataBreaches: data.dataBreaches,
        breachDetails: [] // Would include sanitized breach information
      },
      privacyCompliance: {
        consentRecords: data.consentRecords,
        privacyComplaints: data.privacyComplaints,
        consentRate: data.consentRecords // Simplified calculation
      }
    };
  }

  formatFraudReport(data) {
    return {
      reportType: 'Anti-Fraud Report',
      period: 'Monthly',
      fraudDetection: {
        alertsGenerated: data.fraudAlerts,
        suspiciousActivities: data.suspiciousActivities,
        investigationsInitiated: data.investigationsInitiated
      },
      impact: {
        lossesPrevented: data.fraudLossesPrevented,
        detectionAccuracy: data.fraudDetectionAccuracy
      },
      trends: {
        alertTrend: 'increasing', // Would be calculated from historical data
        effectivenessRating: data.fraudDetectionAccuracy > 80 ? 'high' : data.fraudDetectionAccuracy > 60 ? 'medium' : 'low'
      }
    };
  }

  interpretSatisfactionScore(score) {
    if (score >= 4.5) return 'Excellent';
    if (score >= 4.0) return 'Very Good';
    if (score >= 3.5) return 'Good';
    if (score >= 3.0) return 'Fair';
    return 'Needs Improvement';
  }

  generateReportSignature(report) {
    const reportString = JSON.stringify(report, Object.keys(report).sort());
    return crypto.createHash('sha256')
      .update(reportString)
      .digest('hex');
  }

  getComplianceStandard(reportType) {
    const standards = {
      financial_performance: 'Ethiopian Insurance Proclamation No. 86/1994',
      claims_experience: 'Insurance Claims Processing Guidelines',
      customer_protection: 'Consumer Protection Proclamation No. 685/2010',
      data_protection: 'Data Protection Proclamation No. 442/2000',
      anti_fraud: 'Anti-Fraud and Anti-Corruption Proclamation'
    };

    return standards[reportType] || 'General Regulatory Requirements';
  }

  async storeRegulatoryReport(report) {
    const reportPath = path.join(__dirname, '../reports/regulatory');
    if (!fs.existsSync(reportPath)) {
      fs.mkdirSync(reportPath, { recursive: true });
    }

    const filename = `${report.reportType.toLowerCase().replace(/\s+/g, '_')}_${Date.now()}.json`;
    const filePath = path.join(reportPath, filename);

    fs.writeFileSync(filePath, JSON.stringify(report, null, 2));

    // Log report generation
    await this.logAuditEvent({
      userId: null,
      action: 'regulatory_report_generated',
      resource: 'compliance_system',
      details: {
        reportType: report.reportType,
        filename,
        signature: report.signature
      },
      level: 'info',
      ipAddress: 'system',
      userAgent: 'Compliance Service'
    });
  }

  // Compliance Monitoring
  async runComplianceChecks() {
    const results = {};

    for (const [checkName, checkFunction] of Object.entries(this.complianceChecks)) {
      try {
        results[checkName] = await checkFunction();
      } catch (error) {
        console.error(`Compliance check ${checkName} failed:`, error);
        results[checkName] = {
          status: 'error',
          error: error.message,
          timestamp: new Date()
        };
      }
    }

    // Generate compliance report
    const complianceReport = {
      timestamp: new Date(),
      overallStatus: this.calculateOverallComplianceStatus(results),
      checks: results,
      recommendations: this.generateComplianceRecommendations(results)
    };

    // Store compliance report
    await this.storeComplianceReport(complianceReport);

    return complianceReport;
  }

  async checkDataProtectionCompliance() {
    const violations = [];
    const recommendations = [];

    // Check for unencrypted sensitive data
    const recentAudits = await AuditLog.find({
      createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
      'compliance.dataClassification': 'personal'
    });

    const unencryptedEntries = recentAudits.filter(entry => !entry.isEncrypted);
    if (unencryptedEntries.length > 0) {
      violations.push({
        type: 'unencrypted_personal_data',
        severity: 'high',
        description: `${unencryptedEntries.length} personal data entries found unencrypted`
      });
      recommendations.push('Implement automatic encryption for personal data fields');
    }

    // Check data retention compliance
    const oldData = await AuditLog.countDocuments({
      createdAt: { $lt: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000) }, // 1 year
      'compliance.dataClassification': 'personal'
    });

    if (oldData > 0) {
      recommendations.push('Review and implement data retention policies');
    }

    return {
      status: violations.length === 0 ? 'compliant' : 'non_compliant',
      violations,
      recommendations,
      score: Math.max(0, 100 - (violations.length * 20)),
      timestamp: new Date()
    };
  }

  async checkFinancialReportingCompliance() {
    const violations = [];
    const recommendations = [];

    // Check for required financial reports
    const recentReports = await AuditLog.find({
      action: 'regulatory_report_generated',
      'details.reportType': 'Financial Performance Report',
      createdAt: { $gte: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000) } // Last 90 days
    });

    if (recentReports.length === 0) {
      violations.push({
        type: 'missing_financial_reports',
        severity: 'critical',
        description: 'No financial performance reports generated in the last 90 days'
      });
      recommendations.push('Generate quarterly financial reports as required by regulations');
    }

    return {
      status: violations.length === 0 ? 'compliant' : 'non_compliant',
      violations,
      recommendations,
      score: recentReports.length > 0 ? 100 : 0,
      timestamp: new Date()
    };
  }

  async checkClaimsProcessingCompliance() {
    const violations = [];
    const recommendations = [];

    // Check claims processing times
    const recentClaims = await Claim.find({
      createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
      status: { $in: ['approved', 'rejected'] }
    });

    const averageProcessingTime = this.calculateAverageProcessingTime(recentClaims);

    if (averageProcessingTime > 30) { // 30 days
      violations.push({
        type: 'excessive_processing_time',
        severity: 'medium',
        description: `Average claims processing time (${averageProcessingTime.toFixed(1)} days) exceeds regulatory limit of 30 days`
      });
      recommendations.push('Implement claims processing workflow optimization');
    }

    return {
      status: violations.length === 0 ? 'compliant' : 'non_compliant',
      violations,
      recommendations,
      score: Math.max(0, 100 - (averageProcessingTime - 30) * 2),
      timestamp: new Date()
    };
  }

  async checkCustomerProtectionCompliance() {
    const violations = [];
    const recommendations = [];

    // Check complaint resolution times
    const recentComplaints = await AuditLog.find({
      action: 'complaint_filed',
      createdAt: { $gte: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000) }
    });

    const unresolvedComplaints = recentComplaints.filter(c =>
      !c.details?.resolvedAt ||
      new Date(c.details.resolvedAt) > new Date(c.createdAt.getTime() + 30 * 24 * 60 * 60 * 1000)
    );

    if (unresolvedComplaints.length > 0) {
      violations.push({
        type: 'unresolved_complaints',
        severity: 'medium',
        description: `${unresolvedComplaints.length} complaints unresolved within 30 days`
      });
      recommendations.push('Improve complaint resolution processes and staff training');
    }

    return {
      status: violations.length === 0 ? 'compliant' : 'non_compliant',
      violations,
      recommendations,
      score: Math.max(0, 100 - (unresolvedComplaints.length * 5)),
      timestamp: new Date()
    };
  }

  async checkAntiFraudCompliance() {
    const violations = [];
    const recommendations = [];

    // Check fraud detection systems
    const recentFraudChecks = await AuditLog.find({
      action: 'fraud_detection_run',
      createdAt: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } // Last week
    });

    if (recentFraudChecks.length === 0) {
      violations.push({
        type: 'missing_fraud_detection',
        severity: 'high',
        description: 'No fraud detection checks performed in the last week'
      });
      recommendations.push('Implement automated fraud detection system');
    }

    return {
      status: violations.length === 0 ? 'compliant' : 'non_compliant',
      violations,
      recommendations,
      score: recentFraudChecks.length > 0 ? 100 : 0,
      timestamp: new Date()
    };
  }

  async checkGDPRCompliance() {
    // Simplified GDPR compliance check
    const consentRecords = await AuditLog.countDocuments({
      action: 'consent_given',
      createdAt: { $gte: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000) }
    });

    const dataProcessingRecords = await AuditLog.countDocuments({
      action: 'data_processing',
      createdAt: { $gte: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000) }
    });

    return {
      status: consentRecords > 0 && dataProcessingRecords > 0 ? 'compliant' : 'needs_review',
      score: Math.min(100, (consentRecords / 100) * 50 + (dataProcessingRecords / 100) * 50),
      timestamp: new Date()
    };
  }

  async checkAMLCompliance() {
    // Simplified AML compliance check
    const suspiciousTransactions = await AuditLog.find({
      action: 'suspicious_transaction',
      createdAt: { $gte: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000) }
    });

    const investigations = await AuditLog.find({
      action: 'aml_investigation',
      createdAt: { $gte: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000) }
    });

    return {
      status: 'compliant', // Simplified
      suspiciousActivities: suspiciousTransactions.length,
      investigations: investigations.length,
      score: 95,
      timestamp: new Date()
    };
  }

  async checkRiskManagementCompliance() {
    const riskAssessments = await AuditLog.find({
      action: 'risk_assessment',
      createdAt: { $gte: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000) }
    });

    return {
      status: riskAssessments.length > 0 ? 'compliant' : 'needs_improvement',
      riskAssessments: riskAssessments.length,
      score: riskAssessments.length > 0 ? 100 : 50,
      timestamp: new Date()
    };
  }

  calculateOverallComplianceStatus(results) {
    const scores = Object.values(results).map(r => r.score || 0);
    const averageScore = scores.reduce((sum, score) => sum + score, 0) / scores.length;

    const criticalViolations = Object.values(results)
      .flatMap(r => r.violations || [])
      .filter(v => v.severity === 'critical')
      .length;

    if (criticalViolations > 0) return 'critical_violations';
    if (averageScore >= 90) return 'fully_compliant';
    if (averageScore >= 75) return 'mostly_compliant';
    if (averageScore >= 60) return 'needs_improvement';
    return 'non_compliant';
  }

  generateComplianceRecommendations(results) {
    const recommendations = [];

    Object.entries(results).forEach(([checkName, result]) => {
      if (result.recommendations) {
        recommendations.push(...result.recommendations.map(rec => ({
          check: checkName,
          recommendation: rec,
          priority: result.violations?.length > 0 ? 'high' : 'medium'
        })));
      }
    });

    return recommendations;
  }

  async storeComplianceReport(report) {
    const reportPath = path.join(__dirname, '../reports/compliance');
    if (!fs.existsSync(reportPath)) {
      fs.mkdirSync(reportPath, { recursive: true });
    }

    const filename = `compliance_report_${Date.now()}.json`;
    const filePath = path.join(reportPath, filename);

    fs.writeFileSync(filePath, JSON.stringify(report, null, 2));

    // Log compliance report generation
    await this.logAuditEvent({
      userId: null,
      action: 'compliance_report_generated',
      resource: 'compliance_system',
      details: {
        filename,
        overallStatus: report.overallStatus,
        checksCount: Object.keys(report.checks).length
      },
      level: 'info',
      ipAddress: 'system',
      userAgent: 'Compliance Service'
    });
  }

  // Document Management for Compliance
  async generateComplianceDocument(docType, data) {
    const documents = {
      'audit_trail_report': this.generateAuditTrailReport.bind(this),
      'data_inventory': this.generateDataInventory.bind(this),
      'risk_register': this.generateRiskRegister.bind(this),
      'incident_response_plan': this.generateIncidentResponsePlan.bind(this)
    };

    const generator = documents[docType];
    if (!generator) {
      throw new Error(`Unknown document type: ${docType}`);
    }

    const document = await generator(data);

    // Generate PDF version
    const pdfBuffer = await this.generatePDFDocument(document);

    // Store document
    const docPath = path.join(__dirname, '../documents/compliance');
    if (!fs.existsSync(docPath)) {
      fs.mkdirSync(docPath, { recursive: true });
    }

    const filename = `${docType}_${Date.now()}`;
    const pdfPath = path.join(docPath, `${filename}.pdf`);
    const jsonPath = path.join(docPath, `${filename}.json`);

    fs.writeFileSync(pdfPath, pdfBuffer);
    fs.writeFileSync(jsonPath, JSON.stringify(document, null, 2));

    return {
      filename,
      pdfPath,
      jsonPath,
      generatedAt: new Date(),
      signature: this.generateDocumentSignature(document)
    };
  }

  async generateAuditTrailReport(data) {
    const { startDate, endDate } = this.parsePeriod(data.period || 'monthly');

    const auditEntries = await AuditLog.find({
      createdAt: { $gte: startDate, $lte: endDate }
    }).sort({ createdAt: -1 }).limit(1000);

    return {
      documentType: 'Audit Trail Report',
      period: { startDate, endDate },
      summary: {
        totalEntries: auditEntries.length,
        uniqueUsers: new Set(auditEntries.map(e => e.userId)).size,
        criticalEvents: auditEntries.filter(e => e.level === 'error' || e.level === 'critical').length,
        complianceEvents: auditEntries.filter(e => e.action.includes('compliance')).length
      },
      entries: auditEntries.map(entry => ({
        id: entry._id,
        timestamp: entry.createdAt,
        userId: entry.userId,
        action: entry.action,
        resource: entry.resource,
        level: entry.level,
        ipAddress: entry.ipAddress,
        compliance: entry.compliance
      }))
    };
  }

  async generateDataInventory(data) {
    const collections = ['users', 'policies', 'claims', 'payments', 'audit_logs'];
    const inventory = {};

    for (const collection of collections) {
      const count = await this.getCollectionCount(collection);
      const sensitiveFields = await this.analyzeSensitiveFields(collection);

      inventory[collection] = {
        recordCount: count,
        sensitiveFields,
        classification: this.classifyDataCollection(collection),
        lastUpdated: new Date()
      };
    }

    return {
      documentType: 'Data Inventory Report',
      generatedAt: new Date(),
      inventory,
      summary: {
        totalRecords: Object.values(inventory).reduce((sum, coll) => sum + coll.recordCount, 0),
        sensitiveCollections: Object.values(inventory).filter(coll => coll.sensitiveFields.length > 0).length
      }
    };
  }

  async generateRiskRegister(data) {
    const risks = await AuditLog.find({
      action: 'risk_identified',
      createdAt: { $gte: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000) }
    });

    return {
      documentType: 'Risk Register',
      generatedAt: new Date(),
      risks: risks.map(risk => ({
        id: risk._id,
        description: risk.details?.description,
        category: risk.details?.category,
        likelihood: risk.details?.likelihood,
        impact: risk.details?.impact,
        mitigation: risk.details?.mitigation,
        owner: risk.details?.owner,
        status: risk.details?.status
      })),
      summary: {
        totalRisks: risks.length,
        highRiskCount: risks.filter(r => r.details?.impact === 'high').length,
        mitigatedRisks: risks.filter(r => r.details?.status === 'mitigated').length
      }
    };
  }

  async generateIncidentResponsePlan(data) {
    return {
      documentType: 'Incident Response Plan',
      version: '1.0',
      lastUpdated: new Date(),
      objectives: [
        'Minimize impact of security incidents',
        'Ensure rapid response and recovery',
        'Maintain regulatory compliance',
        'Protect customer data and trust'
      ],
      roles: {
        incidentResponseTeam: ['IT Security Lead', 'Compliance Officer', 'Legal Counsel', 'Communications Lead'],
        escalationContacts: ['CEO', 'Board Members', 'Regulatory Authorities']
      },
      procedures: {
        identification: 'Monitor systems for unusual activity',
        containment: 'Isolate affected systems and stop data breach',
        eradication: 'Remove threats and vulnerabilities',
        recovery: 'Restore systems and validate integrity',
        lessonsLearned: 'Document incident and improve processes'
      },
      communicationPlan: {
        internal: 'Notify management within 1 hour',
        external: 'Notify customers within 72 hours if PII affected',
        regulatory: 'Report to authorities as required by law'
      }
    };
  }

  async getCollectionCount(collectionName) {
    const models = {
      users: User,
      policies: Policy,
      claims: Claim,
      payments: Payment,
      audit_logs: AuditLog
    };

    const model = models[collectionName];
    return model ? await model.countDocuments() : 0;
  }

  async analyzeSensitiveFields(collectionName) {
    // Simplified sensitive field analysis
    const sensitiveFieldMap = {
      users: ['password', 'ssn', 'phone', 'address', 'dateOfBirth'],
      policies: ['premiumBreakdown', 'customerId'],
      claims: ['approvedAmount', 'customerId'],
      payments: ['amount', 'paymentMethod'],
      audit_logs: ['details']
    };

    return sensitiveFieldMap[collectionName] || [];
  }

  classifyDataCollection(collectionName) {
    const classifications = {
      users: 'personal',
      policies: 'financial',
      claims: 'claims',
      payments: 'financial',
      audit_logs: 'operational'
    };

    return classifications[collectionName] || 'general';
  }

  generateDocumentSignature(document) {
    const docString = JSON.stringify(document, Object.keys(document).sort());
    return crypto.createHash('sha256')
      .update(docString)
      .digest('hex');
  }

  async generatePDFDocument(document) {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument();
      const chunks = [];

      doc.on('data', chunk => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Add content to PDF
      doc.fontSize(20).text(document.documentType, 50, 50);
      doc.fontSize(12).text(`Generated: ${document.generatedAt || new Date().toISOString()}`, 50, 80);

      let yPosition = 120;

      // Add document content
      if (document.summary) {
        doc.fontSize(14).text('Summary', 50, yPosition);
        yPosition += 30;

        Object.entries(document.summary).forEach(([key, value]) => {
          doc.fontSize(10).text(`${key}: ${value}`, 70, yPosition);
          yPosition += 20;
        });
      }

      doc.end();
    });
  }
}

export default ComplianceService;