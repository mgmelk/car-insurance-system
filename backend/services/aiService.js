import axios from 'axios';
import { Policy } from '../models/Policy.js';
import { Claim } from '../models/Claim.js';
import { User } from '../models/User.js';
import { AuditLog } from '../models/AuditLog.js';
import natural from 'natural';
import { TfIdf } from 'natural';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

class AIService {
  constructor() {
    this.openaiApiKey = process.env.OPENAI_API_KEY;
    this.huggingfaceApiKey = process.env.HUGGINGFACE_API_KEY;
    this.modelCache = new Map();
    this.trainingData = new Map();

    // Initialize NLP components
    this.tokenizer = new natural.WordTokenizer();
    this.stemmer = natural.PorterStemmer;
    this.classifier = new natural.BayesClassifier();

    // Load pre-trained models if available
    this.loadModels();
  }

  async loadModels() {
    try {
      // Load claim classification model
      const claimModelPath = path.join(__dirname, '../models/claim-classifier.json');
      if (fs.existsSync(claimModelPath)) {
        const modelData = JSON.parse(fs.readFileSync(claimModelPath, 'utf8'));
        this.classifier = natural.BayesClassifier.restore(modelData);
        console.log('Claim classification model loaded successfully');
      }

      // Load risk assessment model data
      const riskModelPath = path.join(__dirname, '../models/risk-model.json');
      if (fs.existsSync(riskModelPath)) {
        this.riskModel = JSON.parse(fs.readFileSync(riskModelPath, 'utf8'));
      }
    } catch (error) {
      console.error('Error loading AI models:', error);
    }
  }

  // Risk Assessment Engine
  async assessRisk(policyData) {
    try {
      const features = this.extractRiskFeatures(policyData);

      // Use multiple risk assessment methods
      const statisticalRisk = await this.calculateStatisticalRisk(features);
      const behavioralRisk = await this.calculateBehavioralRisk(policyData.customerId);
      const marketRisk = await this.calculateMarketRisk(features);

      // Combine risk scores using weighted average
      const weights = { statistical: 0.5, behavioral: 0.3, market: 0.2 };
      const combinedRiskScore = (
        statisticalRisk * weights.statistical +
        behavioralRisk * weights.behavioral +
        marketRisk * weights.market
      );

      // Categorize risk level
      let riskLevel = 'low';
      if (combinedRiskScore > 0.7) riskLevel = 'high';
      else if (combinedRiskScore > 0.4) riskLevel = 'medium';

      // Generate risk insights
      const insights = await this.generateRiskInsights(features, combinedRiskScore);

      return {
        riskScore: combinedRiskScore,
        riskLevel,
        confidence: 0.85,
        factors: features,
        insights,
        recommendations: this.generateRiskRecommendations(riskLevel, features),
        timestamp: new Date()
      };
    } catch (error) {
      console.error('Risk assessment error:', error);
      return {
        riskScore: 0.5,
        riskLevel: 'medium',
        confidence: 0.5,
        error: error.message
      };
    }
  }

  extractRiskFeatures(policyData) {
    const features = {
      // Demographic factors
      age: policyData.customerId?.dateOfBirth ?
        new Date().getFullYear() - new Date(policyData.customerId.dateOfBirth).getFullYear() : 35,

      // Policy-specific factors
      sumInsured: policyData.sumInsured || 0,
      coverageType: policyData.coverageType || 'basic',
      lineOfBusiness: policyData.lineOfBusiness || 'motor',

      // Location-based factors
      location: policyData.riskDetails?.location || 'unknown',
      locationRisk: this.calculateLocationRisk(policyData.riskDetails?.location),

      // Vehicle/Property specific factors
      vehicleAge: policyData.riskDetails?.motor?.vehicleAge || 0,
      vehicleValue: policyData.riskDetails?.motor?.vehicleValue || 0,
      propertyType: policyData.riskDetails?.property?.propertyType || 'residential',
      constructionType: policyData.riskDetails?.property?.constructionType || 'standard',

      // Behavioral factors
      claimHistory: policyData.customerId?.claimHistory || [],
      paymentHistory: policyData.customerId?.paymentHistory || [],

      // Market factors
      marketConditions: this.getMarketConditions(),
      economicIndicators: this.getEconomicIndicators()
    };

    return features;
  }

  calculateLocationRisk(location) {
    // Simplified location risk assessment
    const highRiskAreas = ['addis_ababa_city_center', 'industrial_zones'];
    const mediumRiskAreas = ['suburban_areas', 'commercial_districts'];

    if (highRiskAreas.some(area => location?.toLowerCase().includes(area))) return 0.8;
    if (mediumRiskAreas.some(area => location?.toLowerCase().includes(area))) return 0.5;
    return 0.2;
  }

  async calculateStatisticalRisk(features) {
    // Statistical risk calculation using historical data patterns
    let riskScore = 0;

    // Age factor (younger drivers/higher risk)
    if (features.age < 25) riskScore += 0.2;
    else if (features.age > 65) riskScore += 0.1;

    // Sum insured factor (higher value = higher risk)
    if (features.sumInsured > 1000000) riskScore += 0.15;

    // Location risk
    riskScore += features.locationRisk * 0.2;

    // Vehicle factors
    if (features.vehicleAge > 10) riskScore += 0.1;
    if (features.vehicleValue > 500000) riskScore += 0.1;

    // Property factors
    if (features.propertyType === 'commercial') riskScore += 0.15;
    if (features.constructionType === 'wooden') riskScore += 0.1;

    return Math.min(riskScore, 1.0);
  }

  async calculateBehavioralRisk(customerId) {
    try {
      // Analyze customer's claim and payment history
      const claims = await Claim.find({ customerId }).sort({ createdAt: -1 }).limit(10);
      const policies = await Policy.find({ customerId }).sort({ createdAt: -1 }).limit(5);

      let behavioralScore = 0;

      // Claim frequency analysis
      const claimFrequency = claims.length / Math.max(policies.length, 1);
      if (claimFrequency > 0.5) behavioralScore += 0.3; // High claim frequency
      else if (claimFrequency > 0.2) behavioralScore += 0.15;

      // Payment pattern analysis
      const onTimePayments = policies.filter(p => p.paymentHistory?.every(ph => ph.status === 'paid')).length;
      const paymentReliability = onTimePayments / policies.length;
      if (paymentReliability < 0.8) behavioralScore += 0.2;

      // Recent claim activity
      const recentClaims = claims.filter(c =>
        new Date(c.createdAt) > new Date(Date.now() - 365 * 24 * 60 * 60 * 1000)
      );
      if (recentClaims.length > 2) behavioralScore += 0.2;

      return Math.min(behavioralScore, 1.0);
    } catch (error) {
      console.error('Behavioral risk calculation error:', error);
      return 0.3; // Default medium risk
    }
  }

  calculateMarketRisk(features) {
    // Market condition based risk assessment
    let marketRisk = 0;

    // Economic indicators
    if (features.economicIndicators?.inflation > 10) marketRisk += 0.1;
    if (features.economicIndicators?.unemployment > 15) marketRisk += 0.1;

    // Market saturation
    if (features.marketConditions?.competition > 0.8) marketRisk += 0.05;

    return marketRisk;
  }

  getMarketConditions() {
    // Simplified market condition data
    return {
      competition: 0.6,
      marketGrowth: 0.08,
      regulatoryChanges: 0.3
    };
  }

  getEconomicIndicators() {
    // Simplified economic indicators
    return {
      inflation: 8.5,
      unemployment: 12.3,
      gdpGrowth: 5.2,
      currencyStability: 0.7
    };
  }

  async generateRiskInsights(features, riskScore) {
    const insights = [];

    if (features.age < 25) {
      insights.push({
        type: 'warning',
        message: 'Young customer age increases risk exposure',
        impact: 'moderate'
      });
    }

    if (features.sumInsured > 1000000) {
      insights.push({
        type: 'info',
        message: 'High sum insured value requires additional risk mitigation',
        impact: 'high'
      });
    }

    if (features.locationRisk > 0.7) {
      insights.push({
        type: 'warning',
        message: 'High-risk location may increase claim probability',
        impact: 'high'
      });
    }

    if (riskScore > 0.7) {
      insights.push({
        type: 'critical',
        message: 'Overall risk score indicates need for enhanced underwriting review',
        impact: 'critical'
      });
    }

    return insights;
  }

  generateRiskRecommendations(riskLevel, features) {
    const recommendations = [];

    switch (riskLevel) {
      case 'high':
        recommendations.push(
          'Require additional documentation and verification',
          'Consider higher premium rates',
          'Implement stricter policy conditions',
          'Schedule regular risk assessments'
        );
        break;
      case 'medium':
        recommendations.push(
          'Standard underwriting review required',
          'Consider moderate premium adjustment',
          'Implement basic risk mitigation measures'
        );
        break;
      case 'low':
        recommendations.push(
          'Fast-track approval process',
          'Offer competitive premium rates',
          'Consider loyalty discounts for policy renewal'
        );
        break;
    }

    // Feature-specific recommendations
    if (features.vehicleAge > 10) {
      recommendations.push('Recommend vehicle safety inspection');
    }

    if (features.propertyType === 'commercial') {
      recommendations.push('Require commercial property risk assessment');
    }

    return recommendations;
  }

  // Fraud Detection Engine
  async detectFraud(claimData) {
    try {
      const fraudIndicators = await this.analyzeFraudIndicators(claimData);
      const riskScore = this.calculateFraudRiskScore(fraudIndicators);
      const confidence = this.calculateFraudConfidence(fraudIndicators);

      return {
        isFraudulent: riskScore > 0.7,
        riskScore,
        confidence,
        indicators: fraudIndicators,
        recommendations: this.generateFraudRecommendations(riskScore, fraudIndicators),
        timestamp: new Date()
      };
    } catch (error) {
      console.error('Fraud detection error:', error);
      return {
        isFraudulent: false,
        riskScore: 0.1,
        confidence: 0.5,
        error: error.message
      };
    }
  }

  async analyzeFraudIndicators(claimData) {
    const indicators = [];

    // Amount analysis
    if (claimData.estimatedLoss > claimData.policyId?.sumInsured * 0.9) {
      indicators.push({
        type: 'amount_anomaly',
        severity: 'high',
        description: 'Claim amount is unusually high compared to policy coverage'
      });
    }

    // Timing analysis
    const policyStartDate = new Date(claimData.policyId?.startDate);
    const incidentDate = new Date(claimData.incidentDate);
    const daysSincePolicyStart = (incidentDate - policyStartDate) / (1000 * 60 * 60 * 24);

    if (daysSincePolicyStart < 30) {
      indicators.push({
        type: 'timing_suspicious',
        severity: 'medium',
        description: 'Claim filed very early in policy period'
      });
    }

    // Frequency analysis
    const customerClaims = await Claim.find({
      customerId: claimData.customerId,
      createdAt: {
        $gte: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000)
      }
    });

    if (customerClaims.length > 3) {
      indicators.push({
        type: 'frequency_high',
        severity: 'high',
        description: 'Customer has multiple claims in short period'
      });
    }

    // Location analysis
    if (claimData.incidentLocation) {
      const locationClaims = await Claim.find({
        incidentLocation: new RegExp(claimData.incidentLocation.split(',')[0], 'i'),
        createdAt: {
          $gte: new Date(Date.now() - 180 * 24 * 60 * 60 * 1000)
        }
      });

      if (locationClaims.length > 5) {
        indicators.push({
          type: 'location_cluster',
          severity: 'medium',
          description: 'Multiple claims reported from same location area'
        });
      }
    }

    // Description analysis using NLP
    if (claimData.incidentDescription) {
      const descriptionAnalysis = this.analyzeClaimDescription(claimData.incidentDescription);
      if (descriptionAnalysis.suspicious) {
        indicators.push({
          type: 'description_suspicious',
          severity: descriptionAnalysis.severity,
          description: descriptionAnalysis.reason
        });
      }
    }

    return indicators;
  }

  analyzeClaimDescription(description) {
    // Simple NLP-based analysis for suspicious patterns
    const suspiciousPhrases = [
      'staged accident',
      'insurance fraud',
      'fake incident',
      'exaggerated damage',
      'collusion'
    ];

    const lowerDescription = description.toLowerCase();

    for (const phrase of suspiciousPhrases) {
      if (lowerDescription.includes(phrase)) {
        return {
          suspicious: true,
          severity: 'high',
          reason: `Description contains suspicious phrase: "${phrase}"`
        };
      }
    }

    // Check for unusual formality or legal language
    const legalTerms = ['hereinafter', 'whereas', 'pursuant', 'hereinafter'];
    const legalTermCount = legalTerms.filter(term => lowerDescription.includes(term)).length;

    if (legalTermCount > 2) {
      return {
        suspicious: true,
        severity: 'medium',
        reason: 'Description contains excessive legal terminology'
      };
    }

    return { suspicious: false };
  }

  calculateFraudRiskScore(indicators) {
    const weights = {
      'amount_anomaly': 0.3,
      'timing_suspicious': 0.2,
      'frequency_high': 0.25,
      'location_cluster': 0.15,
      'description_suspicious': 0.4
    };

    const severityMultipliers = {
      'low': 0.5,
      'medium': 1.0,
      'high': 1.5,
      'critical': 2.0
    };

    let totalScore = 0;
    let totalWeight = 0;

    indicators.forEach(indicator => {
      const weight = weights[indicator.type] || 0.1;
      const severity = severityMultipliers[indicator.severity] || 1.0;
      totalScore += weight * severity;
      totalWeight += weight;
    });

    return totalWeight > 0 ? Math.min(totalScore / totalWeight, 1.0) : 0;
  }

  calculateFraudConfidence(indicators) {
    // Confidence based on number and quality of indicators
    const baseConfidence = Math.min(indicators.length * 0.15, 0.8);
    const highSeverityCount = indicators.filter(i => i.severity === 'high' || i.severity === 'critical').length;
    const severityBonus = highSeverityCount * 0.1;

    return Math.min(baseConfidence + severityBonus, 0.95);
  }

  generateFraudRecommendations(riskScore, indicators) {
    const recommendations = [];

    if (riskScore > 0.8) {
      recommendations.push(
        'Immediate claim suspension and investigation required',
        'Contact law enforcement authorities',
        'Notify insurance fraud unit',
        'Deny claim payment pending investigation'
      );
    } else if (riskScore > 0.6) {
      recommendations.push(
        'Enhanced verification required',
        'Schedule field investigation',
        'Request additional documentation',
        'Flag for manual review by senior underwriter'
      );
    } else if (riskScore > 0.4) {
      recommendations.push(
        'Additional documentation requested',
        'Increased scrutiny during processing',
        'Monitor customer activity closely'
      );
    }

    // Indicator-specific recommendations
    indicators.forEach(indicator => {
      switch (indicator.type) {
        case 'amount_anomaly':
          recommendations.push('Verify actual damage assessment');
          break;
        case 'timing_suspicious':
          recommendations.push('Review policy inception timing');
          break;
        case 'frequency_high':
          recommendations.push('Analyze claim patterns across all policies');
          break;
        case 'location_cluster':
          recommendations.push('Investigate location-based claim clustering');
          break;
      }
    });

    return [...new Set(recommendations)]; // Remove duplicates
  }

  // Customer Behavior Analysis
  async analyzeCustomerBehavior(customerId) {
    try {
      const customer = await User.findById(customerId);
      if (!customer) return null;

      // Gather customer data points
      const policies = await Policy.find({ customerId });
      const claims = await Claim.find({ customerId });
      const interactions = await AuditLog.find({
        userId: customerId,
        action: { $in: ['login', 'policy_view', 'claim_submit', 'payment_made'] }
      }).sort({ createdAt: -1 }).limit(100);

      // Analyze engagement patterns
      const engagement = this.analyzeEngagement(interactions);

      // Analyze risk profile
      const riskProfile = this.analyzeRiskProfile(policies, claims);

      // Predict churn probability
      const churnProbability = this.predictChurn(customer, policies, claims, interactions);

      // Generate personalized recommendations
      const recommendations = this.generatePersonalizedRecommendations(
        customer, engagement, riskProfile, churnProbability
      );

      return {
        customerId,
        engagement,
        riskProfile,
        churnProbability,
        recommendations,
        segments: this.assignCustomerSegments(customer, engagement, riskProfile),
        nextBestActions: this.predictNextBestActions(customer, policies),
        timestamp: new Date()
      };
    } catch (error) {
      console.error('Customer behavior analysis error:', error);
      return null;
    }
  }

  analyzeEngagement(interactions) {
    const now = new Date();
    const last30Days = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const last90Days = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);

    const recentInteractions = interactions.filter(i => new Date(i.createdAt) > last30Days);
    const quarterlyInteractions = interactions.filter(i => new Date(i.createdAt) > last90Days);

    return {
      totalInteractions: interactions.length,
      recentActivity: recentInteractions.length,
      quarterlyActivity: quarterlyInteractions.length,
      engagementScore: this.calculateEngagementScore(interactions),
      preferredChannels: this.analyzePreferredChannels(interactions),
      activityPattern: this.analyzeActivityPattern(interactions)
    };
  }

  calculateEngagementScore(interactions) {
    if (interactions.length === 0) return 0;

    const now = new Date();
    let score = 0;

    // Recency score (more recent = higher score)
    const lastInteraction = new Date(interactions[0].createdAt);
    const daysSinceLastInteraction = (now - lastInteraction) / (1000 * 60 * 60 * 24);
    const recencyScore = Math.max(0, 1 - (daysSinceLastInteraction / 90)); // 90 days max

    // Frequency score
    const monthlyInteractions = interactions.filter(i => {
      const interactionDate = new Date(i.createdAt);
      return (now - interactionDate) / (1000 * 60 * 60 * 24) <= 30;
    }).length;
    const frequencyScore = Math.min(monthlyInteractions / 10, 1); // Max score at 10 interactions/month

    // Diversity score (different types of interactions)
    const uniqueActions = new Set(interactions.map(i => i.action)).size;
    const diversityScore = Math.min(uniqueActions / 5, 1); // Max score with 5 different actions

    score = (recencyScore * 0.4) + (frequencyScore * 0.4) + (diversityScore * 0.2);

    return Math.round(score * 100) / 100;
  }

  analyzePreferredChannels(interactions) {
    const channelCounts = {};

    interactions.forEach(interaction => {
      const channel = interaction.metadata?.channel || 'web';
      channelCounts[channel] = (channelCounts[channel] || 0) + 1;
    });

    const sortedChannels = Object.entries(channelCounts)
      .sort(([,a], [,b]) => b - a)
      .map(([channel, count]) => ({ channel, count, percentage: (count / interactions.length) * 100 }));

    return sortedChannels;
  }

  analyzeActivityPattern(interactions) {
    const hourlyPattern = new Array(24).fill(0);
    const dailyPattern = new Array(7).fill(0);

    interactions.forEach(interaction => {
      const date = new Date(interaction.createdAt);
      hourlyPattern[date.getHours()]++;
      dailyPattern[date.getDay()]++;
    });

    const peakHour = hourlyPattern.indexOf(Math.max(...hourlyPattern));
    const peakDay = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][dailyPattern.indexOf(Math.max(...dailyPattern))];

    return {
      peakHour,
      peakDay,
      hourlyDistribution: hourlyPattern,
      dailyDistribution: dailyPattern
    };
  }

  analyzeRiskProfile(policies, claims) {
    const totalPolicies = policies.length;
    const totalClaims = claims.length;
    const claimRatio = totalPolicies > 0 ? totalClaims / totalPolicies : 0;

    // Calculate average claim amount
    const totalClaimAmount = claims.reduce((sum, claim) => sum + (claim.approvedAmount || 0), 0);
    const averageClaimAmount = totalClaims > 0 ? totalClaimAmount / totalClaims : 0;

    // Risk score based on claim history
    let riskScore = 0;
    if (claimRatio > 0.5) riskScore += 0.4;
    else if (claimRatio > 0.2) riskScore += 0.2;

    if (averageClaimAmount > 50000) riskScore += 0.3;
    else if (averageClaimAmount > 25000) riskScore += 0.15;

    return {
      totalPolicies,
      totalClaims,
      claimRatio,
      averageClaimAmount,
      riskScore: Math.min(riskScore, 1.0),
      riskLevel: riskScore > 0.6 ? 'high' : riskScore > 0.3 ? 'medium' : 'low'
    };
  }

  predictChurn(customer, policies, claims, interactions) {
    let churnScore = 0;

    // Low engagement increases churn risk
    const engagement = this.analyzeEngagement(interactions);
    if (engagement.engagementScore < 0.3) churnScore += 0.3;
    else if (engagement.engagementScore < 0.6) churnScore += 0.15;

    // Recent claims might indicate dissatisfaction
    const recentClaims = claims.filter(c =>
      new Date(c.createdAt) > new Date(Date.now() - 90 * 24 * 60 * 60 * 1000)
    );
    if (recentClaims.length > 1) churnScore += 0.2;

    // Policy expiry soon
    const expiringSoon = policies.filter(p =>
      new Date(p.endDate) < new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    );
    if (expiringSoon.length > 0) churnScore += 0.2;

    // No recent interactions
    const lastInteraction = interactions.length > 0 ? new Date(interactions[0].createdAt) : null;
    if (lastInteraction) {
      const daysSinceLastInteraction = (new Date() - lastInteraction) / (1000 * 60 * 60 * 24);
      if (daysSinceLastInteraction > 60) churnScore += 0.3;
      else if (daysSinceLastInteraction > 30) churnScore += 0.15;
    } else {
      churnScore += 0.4; // No interactions at all
    }

    return Math.min(churnScore, 1.0);
  }

  generatePersonalizedRecommendations(customer, engagement, riskProfile, churnProbability) {
    const recommendations = [];

    if (churnProbability > 0.7) {
      recommendations.push({
        type: 'retention',
        priority: 'critical',
        action: 'Schedule immediate customer outreach',
        reason: 'High churn risk detected'
      });
    } else if (churnProbability > 0.4) {
      recommendations.push({
        type: 'retention',
        priority: 'high',
        action: 'Offer loyalty rewards or discounts',
        reason: 'Moderate churn risk detected'
      });
    }

    if (engagement.engagementScore < 0.5) {
      recommendations.push({
        type: 'engagement',
        priority: 'medium',
        action: 'Send personalized engagement email campaign',
        reason: 'Low engagement detected'
      });
    }

    if (riskProfile.claimRatio > 0.3) {
      recommendations.push({
        type: 'risk_management',
        priority: 'high',
        action: 'Review risk mitigation strategies',
        reason: 'High claim frequency detected'
      });
    }

    const preferredChannel = engagement.preferredChannels[0]?.channel;
    if (preferredChannel === 'mobile') {
      recommendations.push({
        type: 'channel_optimization',
        priority: 'low',
        action: 'Optimize mobile app experience',
        reason: 'Customer prefers mobile interactions'
      });
    }

    return recommendations;
  }

  assignCustomerSegments(customer, engagement, riskProfile) {
    const segments = [];

    // Value-based segmentation
    if (riskProfile.averageClaimAmount > 50000) {
      segments.push('high-value');
    } else if (riskProfile.averageClaimAmount > 25000) {
      segments.push('medium-value');
    } else {
      segments.push('standard-value');
    }

    // Engagement-based segmentation
    if (engagement.engagementScore > 0.8) {
      segments.push('highly-engaged');
    } else if (engagement.engagementScore > 0.5) {
      segments.push('moderately-engaged');
    } else {
      segments.push('low-engaged');
    }

    // Risk-based segmentation
    segments.push(`${riskProfile.riskLevel}-risk`);

    return segments;
  }

  predictNextBestActions(customer, policies) {
    const actions = [];

    // Check for expiring policies
    const expiringPolicies = policies.filter(p =>
      new Date(p.endDate) < new Date(Date.now() + 60 * 24 * 60 * 60 * 1000)
    );

    if (expiringPolicies.length > 0) {
      actions.push({
        action: 'renewal_outreach',
        priority: 'high',
        description: `Renew ${expiringPolicies.length} expiring polic${expiringPolicies.length > 1 ? 'ies' : 'y'}`,
        expectedValue: expiringPolicies.reduce((sum, p) => sum + p.premiumBreakdown?.totalPayable, 0)
      });
    }

    // Check for cross-sell opportunities
    const existingLines = policies.map(p => p.lineOfBusiness);
    const availableLines = ['motor', 'property', 'life', 'marine', 'engineering'];

    const missingLines = availableLines.filter(line => !existingLines.includes(line));

    if (missingLines.length > 0) {
      actions.push({
        action: 'cross_sell',
        priority: 'medium',
        description: `Offer ${missingLines[0]} insurance coverage`,
        expectedValue: 15000 // Estimated premium
      });
    }

    // Check for upgrade opportunities
    const basicPolicies = policies.filter(p => p.coverageType === 'basic' || p.coverageType === 'third_party');
    if (basicPolicies.length > 0) {
      actions.push({
        action: 'upgrade_coverage',
        priority: 'medium',
        description: 'Suggest upgrading to comprehensive coverage',
        expectedValue: 8000 // Estimated additional premium
      });
    }

    return actions;
  }

  // Predictive Analytics for Claims
  async predictClaimVolume(timeframe = 'monthly') {
    try {
      const now = new Date();
      let startDate, endDate;

      switch (timeframe) {
        case 'weekly':
          startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
          endDate = now;
          break;
        case 'monthly':
          startDate = new Date(now.getFullYear(), now.getMonth(), 1);
          endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0);
          break;
        case 'quarterly':
          const quarterStart = Math.floor(now.getMonth() / 3) * 3;
          startDate = new Date(now.getFullYear(), quarterStart, 1);
          endDate = new Date(now.getFullYear(), quarterStart + 3, 0);
          break;
        default:
          startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
          endDate = now;
      }

      // Get historical claims data
      const historicalClaims = await Claim.find({
        createdAt: { $gte: startDate, $lte: endDate }
      });

      // Analyze patterns
      const dailyClaims = this.groupClaimsByDay(historicalClaims);
      const claimTypes = this.analyzeClaimTypes(historicalClaims);
      const seasonalPatterns = this.analyzeSeasonalPatterns(historicalClaims);

      // Generate predictions
      const predictions = this.generateVolumePredictions(dailyClaims, seasonalPatterns);

      return {
        timeframe,
        currentVolume: historicalClaims.length,
        predictedVolume: predictions.expectedVolume,
        confidence: predictions.confidence,
        trends: predictions.trends,
        riskFactors: this.identifyRiskFactors(historicalClaims),
        recommendations: this.generateVolumeRecommendations(predictions),
        timestamp: new Date()
      };
    } catch (error) {
      console.error('Claim volume prediction error:', error);
      return null;
    }
  }

  groupClaimsByDay(claims) {
    const dailyGroups = {};

    claims.forEach(claim => {
      const date = new Date(claim.createdAt).toISOString().split('T')[0];
      dailyGroups[date] = (dailyGroups[date] || 0) + 1;
    });

    return dailyGroups;
  }

  analyzeClaimTypes(claims) {
    const typeCounts = {};

    claims.forEach(claim => {
      const type = claim.typeOfLoss || 'unknown';
      typeCounts[type] = (typeCounts[type] || 0) + 1;
    });

    return Object.entries(typeCounts)
      .sort(([,a], [,b]) => b - a)
      .map(([type, count]) => ({
        type,
        count,
        percentage: (count / claims.length) * 100
      }));
  }

  analyzeSeasonalPatterns(claims) {
    const monthlyPattern = new Array(12).fill(0);
    const weeklyPattern = new Array(7).fill(0);

    claims.forEach(claim => {
      const date = new Date(claim.createdAt);
      monthlyPattern[date.getMonth()]++;
      weeklyPattern[date.getDay()]++;
    });

    return {
      monthly: monthlyPattern,
      weekly: weeklyPattern,
      peakMonth: monthlyPattern.indexOf(Math.max(...monthlyPattern)),
      peakDay: weeklyPattern.indexOf(Math.max(...weeklyPattern))
    };
  }

  generateVolumePredictions(dailyClaims, seasonalPatterns) {
    // Simple moving average prediction
    const dailyVolumes = Object.values(dailyClaims);
    const avgVolume = dailyVolumes.reduce((sum, vol) => sum + vol, 0) / dailyVolumes.length;

    // Apply seasonal adjustments
    const currentMonth = new Date().getMonth();
    const seasonalMultiplier = seasonalPatterns.monthly[currentMonth] / (avgVolume * 30) || 1;

    const expectedVolume = Math.round(avgVolume * seasonalMultiplier);

    // Calculate confidence based on data consistency
    const variance = this.calculateVariance(dailyVolumes);
    const confidence = Math.max(0, 1 - (variance / avgVolume));

    // Identify trends
    const recentDays = dailyVolumes.slice(-7);
    const earlierDays = dailyVolumes.slice(-14, -7);
    const recentAvg = recentDays.reduce((sum, vol) => sum + vol, 0) / recentDays.length;
    const earlierAvg = earlierDays.reduce((sum, vol) => sum + vol, 0) / earlierDays.length;
    const trend = ((recentAvg - earlierAvg) / earlierAvg) * 100;

    return {
      expectedVolume,
      confidence: Math.round(confidence * 100) / 100,
      trends: {
        direction: trend > 5 ? 'increasing' : trend < -5 ? 'decreasing' : 'stable',
        percentage: Math.round(Math.abs(trend) * 100) / 100
      }
    };
  }

  calculateVariance(values) {
    const mean = values.reduce((sum, val) => sum + val, 0) / values.length;
    const squaredDiffs = values.map(val => Math.pow(val - mean, 2));
    return squaredDiffs.reduce((sum, diff) => sum + diff, 0) / values.length;
  }

  identifyRiskFactors(claims) {
    const riskFactors = [];

    // Check for unusual spikes
    const dailyVolumes = Object.values(this.groupClaimsByDay(claims));
    const avgVolume = dailyVolumes.reduce((sum, vol) => sum + vol, 0) / dailyVolumes.length;
    const maxVolume = Math.max(...dailyVolumes);

    if (maxVolume > avgVolume * 2) {
      riskFactors.push({
        type: 'volume_spike',
        severity: 'high',
        description: 'Unusual spike in claim volumes detected'
      });
    }

    // Check for concentration in specific areas
    const locationCounts = {};
    claims.forEach(claim => {
      const location = claim.incidentLocation?.split(',')[0]?.trim();
      if (location) {
        locationCounts[location] = (locationCounts[location] || 0) + 1;
      }
    });

    const maxLocationCount = Math.max(...Object.values(locationCounts));
    if (maxLocationCount > claims.length * 0.3) {
      riskFactors.push({
        type: 'geographic_concentration',
        severity: 'medium',
        description: 'High concentration of claims in specific geographic area'
      });
    }

    return riskFactors;
  }

  generateVolumeRecommendations(predictions) {
    const recommendations = [];

    if (predictions.trends.direction === 'increasing' && predictions.trends.percentage > 10) {
      recommendations.push(
        'Increase claims processing capacity',
        'Prepare additional staff for peak periods',
        'Review underwriting guidelines for high-risk areas'
      );
    }

    if (predictions.confidence < 0.7) {
      recommendations.push(
        'Gather more historical data for better predictions',
        'Consider external factors in volume forecasting',
        'Implement real-time monitoring systems'
      );
    }

    return recommendations;
  }

  // Natural Language Processing for Claims
  async analyzeClaimText(text) {
    try {
      if (!text || typeof text !== 'string') {
        return { sentiment: 'neutral', keywords: [], urgency: 'low' };
      }

      // Tokenize and clean text
      const tokens = this.tokenizer.tokenize(text.toLowerCase());
      const cleanedTokens = tokens.filter(token =>
        token.length > 2 &&
        !this.isStopWord(token)
      );

      // Extract keywords using TF-IDF
      const tfidf = new TfIdf();
      tfidf.addDocument(cleanedTokens);

      const keywords = [];
      tfidf.listTerms(0).slice(0, 10).forEach(item => {
        keywords.push({
          term: item.term,
          score: item.tfidf
        });
      });

      // Simple sentiment analysis
      const positiveWords = ['good', 'excellent', 'satisfied', 'happy', 'pleased', 'great', 'wonderful'];
      const negativeWords = ['bad', 'terrible', 'awful', 'horrible', 'disappointed', 'angry', 'frustrated', 'poor'];

      const positiveCount = cleanedTokens.filter(token => positiveWords.includes(token)).length;
      const negativeCount = cleanedTokens.filter(token => negativeWords.includes(token)).length;

      let sentiment = 'neutral';
      if (positiveCount > negativeCount) sentiment = 'positive';
      else if (negativeCount > positiveCount) sentiment = 'negative';

      // Urgency detection
      const urgentWords = ['emergency', 'urgent', 'immediate', 'critical', 'asap', 'quickly', 'fast'];
      const urgencyCount = cleanedTokens.filter(token => urgentWords.includes(token)).length;

      let urgency = 'low';
      if (urgencyCount > 2) urgency = 'high';
      else if (urgencyCount > 0) urgency = 'medium';

      return {
        sentiment,
        keywords,
        urgency,
        metadata: {
          wordCount: tokens.length,
          uniqueWords: new Set(cleanedTokens).size,
          positiveWords: positiveCount,
          negativeWords: negativeCount,
          urgentWords: urgencyCount
        }
      };
    } catch (error) {
      console.error('Text analysis error:', error);
      return { sentiment: 'neutral', keywords: [], urgency: 'low', error: error.message };
    }
  }

  isStopWord(word) {
    const stopWords = ['the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should', 'may', 'might', 'must', 'can', 'this', 'that', 'these', 'those'];
    return stopWords.includes(word);
  }

  // Machine Learning Model Training
  async trainClaimClassifier(trainingData) {
    try {
      // Reset classifier
      this.classifier = new natural.BayesClassifier();

      // Add training examples
      trainingData.forEach(example => {
        const features = this.extractClaimFeatures(example.text);
        this.classifier.addDocument(features, example.category);
      });

      // Train the model
      this.classifier.train();

      // Save the trained model
      const modelPath = path.join(__dirname, '../models/claim-classifier.json');
      fs.writeFileSync(modelPath, JSON.stringify(this.classifier));

      console.log('Claim classification model trained and saved successfully');
      return { success: true, accuracy: await this.evaluateModel(trainingData) };
    } catch (error) {
      console.error('Model training error:', error);
      return { success: false, error: error.message };
    }
  }

  extractClaimFeatures(text) {
    const tokens = this.tokenizer.tokenize(text.toLowerCase());
    const stemmedTokens = tokens.map(token => this.stemmer.stem(token));

    // Remove stop words and short tokens
    return stemmedTokens.filter(token =>
      token.length > 2 && !this.isStopWord(token)
    );
  }

  async evaluateModel(testData) {
    let correct = 0;
    let total = testData.length;

    testData.forEach(example => {
      const features = this.extractClaimFeatures(example.text);
      const prediction = this.classifier.classify(features);

      if (prediction === example.category) {
        correct++;
      }
    });

    return correct / total;
  }

  // Integration with external AI services
  async callOpenAI(prompt, options = {}) {
    try {
      if (!this.openaiApiKey) {
        throw new Error('OpenAI API key not configured');
      }

      const response = await axios.post('https://api.openai.com/v1/chat/completions', {
        model: options.model || 'gpt-3.5-turbo',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: options.maxTokens || 500,
        temperature: options.temperature || 0.7
      }, {
        headers: {
          'Authorization': `Bearer ${this.openaiApiKey}`,
          'Content-Type': 'application/json'
        }
      });

      return response.data.choices[0].message.content;
    } catch (error) {
      console.error('OpenAI API error:', error);
      return null;
    }
  }

  async callHuggingFace(model, inputs) {
    try {
      if (!this.huggingfaceApiKey) {
        throw new Error('HuggingFace API key not configured');
      }

      const response = await axios.post(`https://api-inference.huggingface.co/models/${model}`, {
        inputs
      }, {
        headers: {
          'Authorization': `Bearer ${this.huggingfaceApiKey}`,
          'Content-Type': 'application/json'
        }
      });

      return response.data;
    } catch (error) {
      console.error('HuggingFace API error:', error);
      return null;
    }
  }

  // Batch processing for efficiency
  async batchProcessRiskAssessments(policies) {
    const batchSize = 10;
    const results = [];

    for (let i = 0; i < policies.length; i += batchSize) {
      const batch = policies.slice(i, i + batchSize);
      const batchPromises = batch.map(policy => this.assessRisk(policy));

      try {
        const batchResults = await Promise.all(batchPromises);
        results.push(...batchResults);

        // Small delay to avoid overwhelming the system
        await new Promise(resolve => setTimeout(resolve, 100));
      } catch (error) {
        console.error(`Batch processing error for batch ${i / batchSize + 1}:`, error);
        // Continue with next batch
      }
    }

    return results;
  }

  // Real-time monitoring and alerting
  async monitorSystemHealth() {
    try {
      const metrics = {
        timestamp: new Date(),
        responseTime: await this.measureResponseTime(),
        errorRate: await this.calculateErrorRate(),
        throughput: await this.measureThroughput(),
        resourceUsage: await this.checkResourceUsage()
      };

      // Check for anomalies
      const anomalies = this.detectAnomalies(metrics);

      if (anomalies.length > 0) {
        await this.triggerAlerts(anomalies, metrics);
      }

      return { metrics, anomalies };
    } catch (error) {
      console.error('System health monitoring error:', error);
      return null;
    }
  }

  async measureResponseTime() {
    const startTime = Date.now();
    try {
      await Policy.findOne().limit(1);
      return Date.now() - startTime;
    } catch (error) {
      return -1; // Error indicator
    }
  }

  async calculateErrorRate() {
    // Simplified error rate calculation
    const recentLogs = await AuditLog.find({
      createdAt: { $gte: new Date(Date.now() - 60 * 60 * 1000) }, // Last hour
      level: 'error'
    });

    const totalLogs = await AuditLog.countDocuments({
      createdAt: { $gte: new Date(Date.now() - 60 * 60 * 1000) }
    });

    return totalLogs > 0 ? (recentLogs.length / totalLogs) * 100 : 0;
  }

  async measureThroughput() {
    const recentRequests = await AuditLog.countDocuments({
      createdAt: { $gte: new Date(Date.now() - 60 * 1000) }, // Last minute
      action: { $regex: /api/i }
    });

    return recentRequests; // Requests per minute
  }

  async checkResourceUsage() {
    // Simplified resource usage check
    return {
      memoryUsage: process.memoryUsage(),
      cpuUsage: process.cpuUsage(),
      uptime: process.uptime()
    };
  }

  detectAnomalies(metrics) {
    const anomalies = [];

    if (metrics.responseTime > 5000) { // 5 seconds
      anomalies.push({
        type: 'high_response_time',
        severity: 'high',
        message: `Response time is ${metrics.responseTime}ms, above threshold of 5000ms`
      });
    }

    if (metrics.errorRate > 5) { // 5%
      anomalies.push({
        type: 'high_error_rate',
        severity: 'critical',
        message: `Error rate is ${metrics.errorRate}%, above threshold of 5%`
      });
    }

    if (metrics.throughput < 10) { // Less than 10 requests per minute
      anomalies.push({
        type: 'low_throughput',
        severity: 'medium',
        message: `Throughput is ${metrics.throughput} requests/minute, below threshold of 10`
      });
    }

    return anomalies;
  }

  async triggerAlerts(anomalies, metrics) {
    // Log alerts to audit system
    for (const anomaly of anomalies) {
      await AuditLog.create({
        userId: null,
        action: 'system_alert',
        resource: 'ai_service',
        details: {
          type: anomaly.type,
          severity: anomaly.severity,
          message: anomaly.message,
          metrics
        },
        level: anomaly.severity === 'critical' ? 'error' : 'warning',
        ipAddress: 'system',
        userAgent: 'AI Service Monitor'
      });
    }

    // Could also send notifications, emails, etc.
    console.log('System alerts triggered:', anomalies);
  }
}

export default AIService;