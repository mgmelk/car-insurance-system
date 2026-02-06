import mongoose from "mongoose";
import moment from "moment";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import Policy from "../models/Policy.js";
import Claim from "../models/Claim.js";
import Payment from "../models/Payment.js";
import User from "../models/User.js";

// Report configurations
const reportConfigs = {
  policy_summary: {
    name: "Policy Summary Report",
    fields: [
      'policyNumber', 'lineOfBusiness', 'status', 'customerName', 'sumInsured',
      'premium', 'effectiveDate', 'expiryDate', 'agentName'
    ],
    filters: ['dateRange', 'lineOfBusiness', 'status', 'agentId'],
    groupBy: ['lineOfBusiness', 'status', 'month']
  },

  claims_report: {
    name: "Claims Report",
    fields: [
      'claimNumber', 'policyNumber', 'incidentDate', 'claimAmount', 'approvedAmount',
      'status', 'customerName', 'lossType', 'settledDate'
    ],
    filters: ['dateRange', 'status', 'lossType', 'agentId'],
    groupBy: ['status', 'lossType', 'month']
  },

  financial_report: {
    name: "Financial Report",
    fields: [
      'transactionId', 'amount', 'paymentType', 'status', 'paymentDate',
      'customerName', 'policyNumber', 'paymentMethod'
    ],
    filters: ['dateRange', 'paymentType', 'status', 'paymentMethod'],
    groupBy: ['paymentType', 'paymentMethod', 'month']
  },

  agent_performance: {
    name: "Agent Performance Report",
    fields: [
      'agentId', 'agentName', 'policiesSold', 'totalPremium', 'claimsHandled',
      'commissionEarned', 'customerSatisfaction', 'activeClients'
    ],
    filters: ['dateRange', 'agentId', 'region'],
    groupBy: ['region', 'month']
  },

  customer_analytics: {
    name: "Customer Analytics",
    fields: [
      'customerId', 'customerName', 'totalPolicies', 'totalPremium', 'totalClaims',
      'totalPaid', 'customerLifetimeValue', 'joinDate', 'lastActivity'
    ],
    filters: ['dateRange', 'segment', 'region'],
    groupBy: ['segment', 'joinMonth', 'region']
  }
};

// Dashboard metrics configurations
const dashboardMetrics = {
  total_policies: {
    name: "Total Policies",
    type: "count",
    model: "Policy",
    filters: {},
    trend: true
  },

  active_policies: {
    name: "Active Policies",
    type: "count",
    model: "Policy",
    filters: { status: "active" },
    trend: true
  },

  total_premium: {
    name: "Total Premium",
    type: "sum",
    model: "Policy",
    field: "premiumBreakdown.totalPayable",
    filters: {},
    trend: true
  },

  monthly_premium: {
    name: "Monthly Premium",
    type: "sum",
    model: "Policy",
    field: "premiumBreakdown.totalPayable",
    filters: { createdAt: { $gte: moment().startOf('month').toDate() } },
    trend: true
  },

  total_claims: {
    name: "Total Claims",
    type: "count",
    model: "Claim",
    filters: {},
    trend: true
  },

  pending_claims: {
    name: "Pending Claims",
    type: "count",
    model: "Claim",
    filters: { status: { $in: ["submitted", "under_review"] } },
    trend: false
  },

  total_payments: {
    name: "Total Payments",
    type: "sum",
    model: "Payment",
    field: "amount",
    filters: { status: "completed" },
    trend: true
  },

  total_users: {
    name: "Total Users",
    type: "count",
    model: "User",
    filters: {},
    trend: true
  },

  active_users: {
    name: "Active Users",
    type: "count",
    model: "User",
    filters: { isActive: true },
    trend: true
  }
};

class AnalyticsService {
  constructor() {
    this.cache = new Map();
    this.cacheTTL = 10 * 60 * 1000; // 10 minutes
  }

  /**
   * Generate comprehensive dashboard data
   */
  async getDashboardData(userRole = 'admin', userId = null, filters = {}) {
    try {
      const dashboard = {
        metrics: {},
        charts: {},
        alerts: [],
        generatedAt: new Date()
      };

      // Get metrics based on user role
      const metrics = this.getMetricsForRole(userRole);
      dashboard.metrics = await this.calculateMetrics(metrics, userId, filters);

      // Get chart data
      dashboard.charts = await this.generateChartData(userRole, userId, filters);

      // Get alerts and notifications
      dashboard.alerts = await this.generateAlerts(userRole, userId);

      return dashboard;

    } catch (error) {
      console.error('Dashboard data generation error:', error);
      throw new Error(`Dashboard generation failed: ${error.message}`);
    }
  }

  /**
   * Generate specific report
   */
  async generateReport(reportType, filters = {}, format = 'json', userRole = 'admin', userId = null) {
    try {
      const config = reportConfigs[reportType];
      if (!config) {
        throw new Error(`Report type '${reportType}' not found`);
      }

      // Apply role-based filters
      const authorizedFilters = this.applyRoleBasedFilters(filters, userRole, userId);

      // Get data
      const data = await this.getReportData(reportType, authorizedFilters);

      // Format data
      const formattedData = this.formatReportData(data, config);

      // Generate output based on format
      switch (format) {
        case 'excel':
          return await this.generateExcelReport(formattedData, config);

        case 'pdf':
          return await this.generatePDFReport(formattedData, config);

        case 'csv':
          return this.generateCSVReport(formattedData, config);

        default:
          return {
            reportType,
            config,
            filters: authorizedFilters,
            data: formattedData,
            summary: this.generateReportSummary(formattedData, config),
            generatedAt: new Date()
          };
      }

    } catch (error) {
      console.error('Report generation error:', error);
      throw new Error(`Report generation failed: ${error.message}`);
    }
  }

  /**
   * Calculate dashboard metrics
   */
  async calculateMetrics(metrics, userId, filters) {
    const results = {};

    for (const [key, config] of Object.entries(metrics)) {
      try {
        const cacheKey = `metric_${key}_${userId}_${JSON.stringify(filters)}`;
        const cached = this.getCached(cacheKey);

        if (cached) {
          results[key] = cached;
          continue;
        }

        // Apply role-based filters
        const metricFilters = this.applyRoleBasedFilters(config.filters, null, userId);

        // Calculate metric
        const value = await this.calculateMetric(config, metricFilters);

        // Calculate trend if enabled
        let trend = null;
        if (config.trend) {
          trend = await this.calculateTrend(config, metricFilters);
        }

        const metricData = {
          name: config.name,
          value,
          trend,
          unit: config.unit || 'count',
          lastUpdated: new Date()
        };

        this.setCached(cacheKey, metricData);
        results[key] = metricData;

      } catch (error) {
        console.error(`Metric calculation error for ${key}:`, error);
        results[key] = {
          name: config.name,
          value: 0,
          error: error.message,
          lastUpdated: new Date()
        };
      }
    }

    return results;
  }

  /**
   * Calculate single metric
   */
  async calculateMetric(config, filters) {
    const Model = mongoose.model(config.model);

    switch (config.type) {
      case 'count':
        return await Model.countDocuments(filters);

      case 'sum':
        const result = await Model.aggregate([
          { $match: filters },
          { $group: { _id: null, total: { $sum: `$${config.field}` } } }
        ]);
        return result[0]?.total || 0;

      case 'avg':
        const avgResult = await Model.aggregate([
          { $match: filters },
          { $group: { _id: null, avg: { $avg: `$${config.field}` } } }
        ]);
        return Math.round((avgResult[0]?.avg || 0) * 100) / 100;

      default:
        return 0;
    }
  }

  /**
   * Calculate metric trend
   */
  async calculateTrend(config, filters) {
    const Model = mongoose.model(config.model);

    // Get current period
    const now = moment();
    const currentStart = now.clone().startOf('month');
    const currentEnd = now.clone().endOf('month');

    // Get previous period
    const previousStart = currentStart.clone().subtract(1, 'month');
    const previousEnd = currentEnd.clone().subtract(1, 'month');

    const currentFilters = {
      ...filters,
      createdAt: { $gte: currentStart.toDate(), $lte: currentEnd.toDate() }
    };

    const previousFilters = {
      ...filters,
      createdAt: { $gte: previousStart.toDate(), $lte: previousEnd.toDate() }
    };

    const [currentValue, previousValue] = await Promise.all([
      this.calculateMetric(config, currentFilters),
      this.calculateMetric(config, previousFilters)
    ]);

    const change = previousValue > 0 ? ((currentValue - previousValue) / previousValue) * 100 : 0;

    return {
      current: currentValue,
      previous: previousValue,
      change: Math.round(change * 100) / 100,
      direction: change > 0 ? 'up' : change < 0 ? 'down' : 'stable',
      period: 'monthly'
    };
  }

  /**
   * Generate chart data
   */
  async generateChartData(userRole, userId, filters) {
    const charts = {};

    // Policy distribution by line of business
    charts.policyDistribution = await this.generatePolicyDistributionChart(userId, filters);

    // Claims status distribution
    charts.claimsStatus = await this.generateClaimsStatusChart(userId, filters);

    // Premium trends over time
    charts.premiumTrends = await this.generatePremiumTrendsChart(userId, filters);

    // Agent performance (if admin/supervisor)
    if (['admin', 'supervisor'].includes(userRole)) {
      charts.agentPerformance = await this.generateAgentPerformanceChart(filters);
    }

    // Customer segments (if admin)
    if (userRole === 'admin') {
      charts.customerSegments = await this.generateCustomerSegmentsChart(filters);
    }

    return charts;
  }

  /**
   * Generate policy distribution chart
   */
  async generatePolicyDistributionChart(userId, filters) {
    const matchFilters = this.applyRoleBasedFilters({}, 'admin', userId);

    const data = await Policy.aggregate([
      { $match: matchFilters },
      {
        $group: {
          _id: '$lineOfBusiness',
          count: { $sum: 1 },
          totalPremium: { $sum: '$premiumBreakdown.totalPayable' }
        }
      },
      {
        $project: {
          lineOfBusiness: '$_id',
          count: 1,
          totalPremium: 1,
          _id: 0
        }
      },
      { $sort: { count: -1 } }
    ]);

    return {
      type: 'pie',
      title: 'Policies by Line of Business',
      data: data.map(item => ({
        label: item.lineOfBusiness,
        value: item.count,
        premium: item.totalPremium
      }))
    };
  }

  /**
   * Generate claims status chart
   */
  async generateClaimsStatusChart(userId, filters) {
    const matchFilters = this.applyRoleBasedFilters({}, 'admin', userId);

    const data = await Claim.aggregate([
      { $match: matchFilters },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 }
        }
      },
      {
        $project: {
          status: '$_id',
          count: 1,
          _id: 0
        }
      }
    ]);

    return {
      type: 'bar',
      title: 'Claims by Status',
      data: data.map(item => ({
        label: item.status.replace('_', ' ').toUpperCase(),
        value: item.count
      }))
    };
  }

  /**
   * Generate premium trends chart
   */
  async generatePremiumTrendsChart(userId, filters) {
    const matchFilters = this.applyRoleBasedFilters({}, 'admin', userId);

    // Last 12 months
    const data = [];
    for (let i = 11; i >= 0; i--) {
      const monthStart = moment().subtract(i, 'months').startOf('month');
      const monthEnd = moment().subtract(i, 'months').endOf('month');

      const monthFilters = {
        ...matchFilters,
        createdAt: { $gte: monthStart.toDate(), $lte: monthEnd.toDate() }
      };

      const result = await Policy.aggregate([
        { $match: monthFilters },
        { $group: { _id: null, total: { $sum: '$premiumBreakdown.totalPayable' } } }
      ]);

      data.push({
        month: monthStart.format('MMM YYYY'),
        premium: result[0]?.total || 0
      });
    }

    return {
      type: 'line',
      title: 'Premium Trends',
      data
    };
  }

  /**
   * Generate agent performance chart
   */
  async generateAgentPerformanceChart(filters) {
    const data = await Policy.aggregate([
      {
        $match: {
          agentId: { $exists: true },
          createdAt: { $gte: moment().subtract(6, 'months').toDate() }
        }
      },
      {
        $group: {
          _id: '$agentId',
          policiesSold: { $sum: 1 },
          totalPremium: { $sum: '$premiumBreakdown.totalPayable' }
        }
      },
      { $sort: { totalPremium: -1 } },
      { $limit: 10 },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'agent'
        }
      },
      { $unwind: '$agent' },
      {
        $project: {
          agentName: '$agent.fullName',
          policiesSold: 1,
          totalPremium: 1
        }
      }
    ]);

    return {
      type: 'bar',
      title: 'Top Agent Performance',
      data: data.map(item => ({
        label: item.agentName,
        policies: item.policiesSold,
        premium: item.totalPremium
      }))
    };
  }

  /**
   * Generate customer segments chart
   */
  async generateCustomerSegmentsChart(filters) {
    // This would analyze customer data and create segments
    // Placeholder implementation
    return {
      type: 'pie',
      title: 'Customer Segments',
      data: [
        { label: 'High Value', value: 25 },
        { label: 'Regular', value: 45 },
        { label: 'New', value: 15 },
        { label: 'At Risk', value: 10 },
        { label: 'Inactive', value: 5 }
      ]
    };
  }

  /**
   * Generate alerts
   */
  async generateAlerts(userRole, userId) {
    const alerts = [];

    // Check for expiring policies
    const expiringPolicies = await Policy.countDocuments({
      status: 'active',
      expiryDate: { $lte: moment().add(30, 'days').toDate(), $gte: new Date() }
    });

    if (expiringPolicies > 0) {
      alerts.push({
        type: 'warning',
        title: 'Policies Expiring Soon',
        message: `${expiringPolicies} policies will expire within 30 days`,
        action: 'View Expiring Policies',
        priority: 'medium'
      });
    }

    // Check for pending claims
    const pendingClaims = await Claim.countDocuments({
      status: { $in: ['submitted', 'under_review'] },
      createdAt: { $lt: moment().subtract(5, 'days').toDate() }
    });

    if (pendingClaims > 0) {
      alerts.push({
        type: 'info',
        title: 'Pending Claims',
        message: `${pendingClaims} claims are pending review for more than 5 days`,
        action: 'Review Claims',
        priority: 'high'
      });
    }

    // Check for unpaid installments
    const overduePayments = await Payment.countDocuments({
      status: 'pending',
      dueDate: { $lt: new Date() }
    });

    if (overduePayments > 0) {
      alerts.push({
        type: 'error',
        title: 'Overdue Payments',
        message: `${overduePayments} payments are overdue`,
        action: 'View Overdue Payments',
        priority: 'high'
      });
    }

    return alerts;
  }

  /**
   * Get report data
   */
  async getReportData(reportType, filters) {
    switch (reportType) {
      case 'policy_summary':
        return await this.getPolicyReportData(filters);

      case 'claims_report':
        return await this.getClaimsReportData(filters);

      case 'financial_report':
        return await this.getFinancialReportData(filters);

      case 'agent_performance':
        return await this.getAgentPerformanceData(filters);

      case 'customer_analytics':
        return await this.getCustomerAnalyticsData(filters);

      default:
        return [];
    }
  }

  /**
   * Get policy report data
   */
  async getPolicyReportData(filters) {
    const query = this.buildQuery(filters, Policy);

    return await Policy.find(query)
      .populate('customerId', 'fullName email')
      .populate('agentId', 'fullName businessInfo.employeeId')
      .select('policyNumber lineOfBusiness productName status sumInsured premiumBreakdown.totalPayable inceptionDate expiryDate effectiveDate')
      .sort({ createdAt: -1 })
      .limit(10000);
  }

  /**
   * Get claims report data
   */
  async getClaimsReportData(filters) {
    const query = this.buildQuery(filters, Claim);

    return await Claim.find(query)
      .populate('customerId', 'fullName email')
      .populate('policyId', 'policyNumber lineOfBusiness')
      .select('claimNumber incidentDate estimatedLoss approvedAmount paidAmount status typeOfLoss timeline createdAt')
      .sort({ createdAt: -1 })
      .limit(10000);
  }

  /**
   * Get financial report data
   */
  async getFinancialReportData(filters) {
    const query = this.buildQuery(filters, Payment);

    return await Payment.find(query)
      .populate('userId', 'fullName email')
      .populate('policyId', 'policyNumber')
      .select('transactionId amount currency paymentType status paymentDate description paymentMethod.type')
      .sort({ paymentDate: -1 })
      .limit(10000);
  }

  /**
   * Get agent performance data
   */
  async getAgentPerformanceData(filters) {
    // This would aggregate agent performance data
    return [];
  }

  /**
   * Get customer analytics data
   */
  async getCustomerAnalyticsData(filters) {
    // This would analyze customer data
    return [];
  }

  /**
   * Build query from filters
   */
  buildQuery(filters, Model) {
    const query = {};

    if (filters.dateFrom || filters.dateTo) {
      query.createdAt = {};
      if (filters.dateFrom) query.createdAt.$gte = new Date(filters.dateFrom);
      if (filters.dateTo) query.createdAt.$lte = new Date(filters.dateTo);
    }

    if (filters.status) {
      query.status = filters.status;
    }

    if (filters.lineOfBusiness) {
      query.lineOfBusiness = filters.lineOfBusiness;
    }

    if (filters.agentId) {
      query.agentId = filters.agentId;
    }

    if (filters.paymentType) {
      query.paymentType = filters.paymentType;
    }

    return query;
  }

  /**
   * Format report data
   */
  formatReportData(data, config) {
    return data.map(item => {
      const formatted = {};

      config.fields.forEach(field => {
        const value = this.getNestedProperty(item, field);
        formatted[field] = this.formatFieldValue(value, field);
      });

      return formatted;
    });
  }

  /**
   * Generate Excel report
   */
  async generateExcelReport(data, config) {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet(config.name);

    // Add headers
    worksheet.addRow(config.fields);

    // Add data
    data.forEach(row => {
      worksheet.addRow(config.fields.map(field => row[field]));
    });

    // Style headers
    const headerRow = worksheet.getRow(1);
    headerRow.font = { bold: true };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE6E6FA' }
    };

    // Generate buffer
    const buffer = await workbook.xlsx.writeBuffer();

    return {
      filename: `${config.name.replace(/\s+/g, '_')}_${moment().format('YYYY-MM-DD')}.xlsx`,
      buffer,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    };
  }

  /**
   * Generate PDF report
   */
  async generatePDFReport(data, config) {
    const doc = new PDFDocument();
    const buffers = [];

    doc.on('data', buffers.push.bind(buffers));
    doc.on('end', () => {});

    // Add title
    doc.fontSize(20).text(config.name, { align: 'center' });
    doc.moveDown();

    // Add metadata
    doc.fontSize(10).text(`Generated: ${moment().format('YYYY-MM-DD HH:mm:ss')}`);
    doc.text(`Records: ${data.length}`);
    doc.moveDown();

    // Add table headers
    const headers = config.fields;
    const colWidth = 550 / headers.length;

    doc.fontSize(8);
    headers.forEach((header, index) => {
      doc.text(header, 50 + (index * colWidth), doc.y, { width: colWidth });
    });

    doc.moveDown();

    // Add horizontal line
    doc.moveTo(50, doc.y).lineTo(600, doc.y).stroke();

    // Add data rows
    data.slice(0, 100).forEach((row, rowIndex) => {
      if (doc.y > 700) { // New page if needed
        doc.addPage();
      }

      headers.forEach((header, colIndex) => {
        const value = String(row[header] || '');
        doc.text(value.substring(0, 20), 50 + (colIndex * colWidth), doc.y, { width: colWidth });
      });

      doc.moveDown();
    });

    doc.end();

    return new Promise((resolve) => {
      doc.on('end', () => {
        const pdfBuffer = Buffer.concat(buffers);
        resolve({
          filename: `${config.name.replace(/\s+/g, '_')}_${moment().format('YYYY-MM-DD')}.pdf`,
          buffer: pdfBuffer,
          mimeType: 'application/pdf'
        });
      });
    });
  }

  /**
   * Generate CSV report
   */
  generateCSVReport(data, config) {
    const headers = config.fields.join(',');
    const rows = data.map(row =>
      config.fields.map(field => `"${String(row[field] || '').replace(/"/g, '""')}"`).join(',')
    );

    const csv = [headers, ...rows].join('\n');

    return {
      filename: `${config.name.replace(/\s+/g, '_')}_${moment().format('YYYY-MM-DD')}.csv`,
      content: csv,
      mimeType: 'text/csv'
    };
  }

  /**
   * Generate report summary
   */
  generateReportSummary(data, config) {
    const summary = {
      totalRecords: data.length,
      dateRange: 'All time',
      generatedAt: new Date()
    };

    // Calculate numeric summaries
    const numericFields = ['sumInsured', 'premium', 'claimAmount', 'approvedAmount', 'paidAmount', 'amount'];

    numericFields.forEach(field => {
      if (data.some(row => typeof row[field] === 'number')) {
        const values = data.map(row => row[field]).filter(val => typeof val === 'number');
        summary[field] = {
          total: values.reduce((sum, val) => sum + val, 0),
          average: values.length > 0 ? values.reduce((sum, val) => sum + val, 0) / values.length : 0,
          min: values.length > 0 ? Math.min(...values) : 0,
          max: values.length > 0 ? Math.max(...values) : 0
        };
      }
    });

    return summary;
  }

  /**
   * Get metrics for user role
   */
  getMetricsForRole(userRole) {
    const allMetrics = { ...dashboardMetrics };

    // Filter metrics based on role
    switch (userRole) {
      case 'agent':
        return {
          total_policies: allMetrics.total_policies,
          active_policies: allMetrics.active_policies,
          total_premium: allMetrics.total_premium,
          monthly_premium: allMetrics.monthly_premium,
          total_claims: allMetrics.total_claims,
          pending_claims: allMetrics.pending_claims
        };

      case 'claim_officer':
        return {
          total_claims: allMetrics.total_claims,
          pending_claims: allMetrics.pending_claims,
          total_payments: allMetrics.total_payments
        };

      case 'admin':
      case 'supervisor':
      case 'manager':
        return allMetrics;

      default:
        return {
          total_policies: allMetrics.total_policies,
          active_policies: allMetrics.active_policies
        };
    }
  }

  /**
   * Apply role-based filters
   */
  applyRoleBasedFilters(filters, userRole, userId) {
    const filtered = { ...filters };

    // Apply user-specific filters
    if (userRole === 'agent' && userId) {
      filtered.agentId = userId;
    } else if (userRole === 'customer' && userId) {
      filtered.customerId = userId;
    }

    return filtered;
  }

  /**
   * Cache management
   */
  getCached(key) {
    const cached = this.cache.get(key);
    if (cached && (Date.now() - cached.timestamp) < this.cacheTTL) {
      return cached.data;
    }
    this.cache.delete(key);
    return null;
  }

  setCached(key, data) {
    this.cache.set(key, {
      data,
      timestamp: Date.now()
    });
  }

  /**
   * Utility functions
   */
  getNestedProperty(obj, path) {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }

  formatFieldValue(value, field) {
    if (value instanceof Date) {
      return moment(value).format('YYYY-MM-DD');
    }

    if (typeof value === 'number' && field.includes('premium')) {
      return Number(value).toFixed(2);
    }

    return value;
  }

  /**
   * Clean up old cache entries
   */
  cleanupCache() {
    const now = Date.now();
    for (const [key, value] of this.cache.entries()) {
      if (now - value.timestamp > this.cacheTTL) {
        this.cache.delete(key);
      }
    }
  }
}

// Export singleton instance
const analyticsService = new AnalyticsService();

// Periodic cache cleanup
setInterval(() => analyticsService.cleanupCache(), 30 * 60 * 1000); // Every 30 minutes

export default analyticsService;

// Export class for testing
export { AnalyticsService };