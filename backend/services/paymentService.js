import axios from "axios";
import crypto from "crypto";
import Payment from "../models/Payment.js";
import Policy from "../models/Policy.js";
import User from "../models/User.js";
import moment from "moment";
import { v4 as uuidv4 } from "uuid";

// Payment gateway configurations
const gateways = {
  telebirr: {
    baseUrl: process.env.TELEBIRR_API_URL || "https://api.telebirr.com",
    appId: process.env.TELEBIRR_APP_ID,
    appKey: process.env.TELEBIRR_APP_KEY,
    merchantCode: process.env.TELEBIRR_MERCHANT_CODE,
    shortCode: process.env.TELEBIRR_SHORT_CODE,
    enabled: process.env.TELEBIRR_ENABLED === "true"
  },

  cbe: {
    baseUrl: process.env.CBE_API_URL || "https://api.cbe.com.et",
    merchantId: process.env.CBE_MERCHANT_ID,
    apiKey: process.env.CBE_API_KEY,
    terminalId: process.env.CBE_TERMINAL_ID,
    enabled: process.env.CBE_ENABLED === "true"
  },

  stripe: {
    publishableKey: process.env.STRIPE_PUBLISHABLE_KEY,
    secretKey: process.env.STRIPE_SECRET_KEY,
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
    enabled: process.env.STRIPE_ENABLED === "true"
  },

  paypal: {
    clientId: process.env.PAYPAL_CLIENT_ID,
    clientSecret: process.env.PAYPAL_CLIENT_SECRET,
    mode: process.env.PAYPAL_MODE || "sandbox",
    enabled: process.env.PAYPAL_ENABLED === "true"
  }
};

// Currency exchange rates (mock - in production use real API)
const exchangeRates = {
  ETB: 1,
  USD: 0.025, // 1 ETB = 0.025 USD
  EUR: 0.022, // 1 ETB = 0.022 EUR
  GBP: 0.019  // 1 ETB = 0.019 GBP
};

// Fee structures
const feeStructures = {
  telebirr: { percentage: 0.015, fixed: 5 },
  cbe: { percentage: 0.012, fixed: 3 },
  stripe: { percentage: 0.029, fixed: 0.30 },
  paypal: { percentage: 0.024, fixed: 0.49 },
  cash: { percentage: 0, fixed: 0 },
  bank_transfer: { percentage: 0.005, fixed: 10 }
};

class PaymentService {
  constructor() {
    this.httpClient = axios.create({
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Tsehay-Insurance/1.0'
      }
    });

    // Setup axios interceptors for logging
    this.httpClient.interceptors.request.use(
      (config) => {
        console.log(`Payment API Request: ${config.method?.toUpperCase()} ${config.url}`);
        return config;
      },
      (error) => {
        console.error('Payment API Request Error:', error);
        return Promise.reject(error);
      }
    );

    this.httpClient.interceptors.response.use(
      (response) => {
        console.log(`Payment API Response: ${response.status} ${response.config.url}`);
        return response;
      },
      (error) => {
        console.error('Payment API Response Error:', error.response?.data || error.message);
        return Promise.reject(error);
      }
    );
  }

  /**
   * Initialize a payment transaction
   */
  async initializePayment(paymentData) {
    try {
      const {
        amount,
        currency = 'ETB',
        paymentMethod,
        policyId,
        claimId,
        userId,
        description,
        returnUrl,
        cancelUrl,
        metadata = {}
      } = paymentData;

      // Validate required fields
      if (!amount || !paymentMethod || !userId) {
        throw new Error('Missing required payment fields');
      }

      // Generate transaction ID
      const transactionId = Payment.generateTransactionId();

      // Calculate fees and total
      const fees = this.calculateFees(amount, paymentMethod.type);
      const totalAmount = amount + fees.total;

      // Create payment record
      const payment = new Payment({
        transactionId,
        policyId,
        claimId,
        userId,
        amount,
        currency,
        paymentMethod,
        description: description || `Payment for ${policyId ? 'policy' : 'claim'}`,
        paymentType: policyId ? 'premium' : 'claim',
        paymentPurpose: policyId ? 'new_policy' : 'claim_settlement',
        totalAmount,
        gatewayFees: fees.gateway,
        serviceCharge: fees.service,
        status: 'pending',
        metadata: {
          ...metadata,
          returnUrl,
          cancelUrl,
          initializedAt: new Date()
        }
      });

      await payment.save();

      // Initialize with payment gateway
      const gatewayResponse = await this.initializeGatewayPayment(payment, paymentMethod);

      // Update payment with gateway response
      payment.gatewayTransactionId = gatewayResponse.transactionId;
      payment.gatewayResponse = gatewayResponse;
      await payment.save();

      return {
        success: true,
        paymentId: payment._id,
        transactionId: payment.transactionId,
        amount: payment.amount,
        totalAmount: payment.totalAmount,
        currency: payment.currency,
        gatewayData: gatewayResponse,
        expiresAt: gatewayResponse.expiresAt
      };

    } catch (error) {
      console.error('Payment initialization error:', error);
      throw new Error(`Payment initialization failed: ${error.message}`);
    }
  }

  /**
   * Process payment completion
   */
  async processPayment(transactionId, gatewayResponse) {
    try {
      const payment = await Payment.findOne({ transactionId });

      if (!payment) {
        throw new Error('Payment not found');
      }

      if (payment.status !== 'pending' && payment.status !== 'processing') {
        throw new Error('Payment already processed');
      }

      // Verify payment with gateway
      const verificationResult = await this.verifyGatewayPayment(payment, gatewayResponse);

      if (verificationResult.success) {
        // Update payment status
        await payment.complete({
          processedBy: 'system',
          gatewayResponse: verificationResult.data
        });

        // Update related records
        await this.updateRelatedRecords(payment);

        // Send notifications
        await this.sendPaymentNotifications(payment);

        return {
          success: true,
          paymentId: payment._id,
          transactionId: payment.transactionId,
          status: 'completed',
          amount: payment.amount,
          processedAt: payment.paymentDate
        };

      } else {
        // Payment failed
        await payment.fail({
          processedBy: 'system',
          reason: verificationResult.error || 'Payment verification failed',
          gatewayResponse: verificationResult.data
        });

        return {
          success: false,
          paymentId: payment._id,
          transactionId: payment.transactionId,
          status: 'failed',
          error: verificationResult.error
        };
      }

    } catch (error) {
      console.error('Payment processing error:', error);
      throw new Error(`Payment processing failed: ${error.message}`);
    }
  }

  /**
   * Process refunds
   */
  async processRefund(paymentId, refundData) {
    try {
      const payment = await Payment.findById(paymentId);

      if (!payment) {
        throw new Error('Payment not found');
      }

      if (payment.status !== 'completed') {
        throw new Error('Can only refund completed payments');
      }

      if (payment.refundAmount >= payment.amount) {
        throw new Error('Payment already fully refunded');
      }

      const refundAmount = refundData.amount || (payment.amount - payment.refundAmount);

      if (refundAmount > payment.refundableAmount) {
        throw new Error('Refund amount exceeds available amount');
      }

      // Process refund with gateway
      const refundResult = await this.processGatewayRefund(payment, refundAmount, refundData.reason);

      if (refundResult.success) {
        // Update payment with refund
        await payment.refund({
          amount: refundAmount,
          reason: refundData.reason,
          processedBy: refundData.processedBy || 'system'
        });

        // Send refund notifications
        await this.sendRefundNotifications(payment, refundAmount);

        return {
          success: true,
          refundId: refundResult.refundId,
          amount: refundAmount,
          processedAt: new Date()
        };

      } else {
        throw new Error(refundResult.error || 'Refund processing failed');
      }

    } catch (error) {
      console.error('Refund processing error:', error);
      throw new Error(`Refund processing failed: ${error.message}`);
    }
  }

  /**
   * Get payment status
   */
  async getPaymentStatus(transactionId) {
    try {
      const payment = await Payment.findOne({ transactionId })
        .populate('userId', 'fullName email')
        .populate('policyId', 'policyNumber productName')
        .populate('claimId', 'claimNumber incidentDescription');

      if (!payment) {
        throw new Error('Payment not found');
      }

      // Check gateway status if payment is still pending
      if (payment.status === 'pending' && payment.gatewayTransactionId) {
        const gatewayStatus = await this.checkGatewayStatus(payment);
        if (gatewayStatus !== payment.status) {
          payment.status = gatewayStatus;
          await payment.save();
        }
      }

      return {
        transactionId: payment.transactionId,
        status: payment.status,
        amount: payment.amount,
        currency: payment.currency,
        description: payment.description,
        createdAt: payment.createdAt,
        paymentDate: payment.paymentDate,
        user: payment.userId,
        policy: payment.policyId,
        claim: payment.claimId,
        gatewayTransactionId: payment.gatewayTransactionId
      };

    } catch (error) {
      console.error('Get payment status error:', error);
      throw new Error(`Failed to get payment status: ${error.message}`);
    }
  }

  /**
   * Process installment payments
   */
  async processInstallment(policyId, installmentNumber) {
    try {
      const policy = await Policy.findById(policyId);

      if (!policy) {
        throw new Error('Policy not found');
      }

      const installment = policy.paymentPlan.installments[installmentNumber - 1];

      if (!installment) {
        throw new Error('Installment not found');
      }

      if (installment.status === 'paid') {
        throw new Error('Installment already paid');
      }

      // Create payment for installment
      const paymentData = {
        amount: installment.amount,
        currency: policy.currency,
        paymentMethod: { type: 'bank_transfer' }, // Default method
        policyId: policy._id,
        userId: policy.customerId,
        description: `Installment ${installmentNumber} for policy ${policy.policyNumber}`
      };

      const result = await this.initializePayment(paymentData);

      // Update installment reference
      installment.paymentRef = result.paymentId;
      await policy.save();

      return result;

    } catch (error) {
      console.error('Installment processing error:', error);
      throw new Error(`Installment processing failed: ${error.message}`);
    }
  }

  /**
   * Calculate fees for payment method
   */
  calculateFees(amount, paymentMethodType) {
    const feeStructure = feeStructures[paymentMethodType] || feeStructures.cash;

    const percentageFee = amount * feeStructure.percentage;
    const fixedFee = feeStructure.fixed;
    const totalFee = percentageFee + fixedFee;

    return {
      percentage: percentageFee,
      fixed: fixedFee,
      total: totalFee,
      gateway: percentageFee,
      service: fixedFee
    };
  }

  /**
   * Convert currency
   */
  convertCurrency(amount, fromCurrency, toCurrency) {
    const fromRate = exchangeRates[fromCurrency] || 1;
    const toRate = exchangeRates[toCurrency] || 1;

    return (amount / fromRate) * toRate;
  }

  /**
   * Initialize payment with gateway
   */
  async initializeGatewayPayment(payment, paymentMethod) {
    const gatewayName = paymentMethod.type;

    switch (gatewayName) {
      case 'telebirr':
        return await this.initializeTelebirrPayment(payment);

      case 'cbe':
        return await this.initializeCBEPayment(payment);

      case 'stripe':
        return await this.initializeStripePayment(payment);

      case 'paypal':
        return await this.initializePayPalPayment(payment);

      default:
        // For cash or bank transfer, create a manual payment request
        return {
          transactionId: payment.transactionId,
          status: 'pending',
          paymentUrl: null,
          expiresAt: moment().add(24, 'hours').toDate()
        };
    }
  }

  /**
   * Initialize Telebirr payment
   */
  async initializeTelebirrPayment(payment) {
    if (!gateways.telebirr.enabled) {
      throw new Error('Telebirr payment gateway not enabled');
    }

    const config = gateways.telebirr;
    const timestamp = Date.now().toString();
    const nonce = uuidv4();

    // Create signature
    const signatureData = `${config.appId}${config.merchantCode}${payment.transactionId}${payment.amount}${timestamp}${nonce}`;
    const signature = crypto.createHmac('sha256', config.appKey).update(signatureData).digest('hex');

    const payload = {
      appId: config.appId,
      merchantCode: config.merchantCode,
      transactionId: payment.transactionId,
      amount: payment.amount.toString(),
      currency: payment.currency,
      timestamp,
      nonce,
      signature,
      returnUrl: payment.metadata.returnUrl,
      cancelUrl: payment.metadata.cancelUrl,
      description: payment.description
    };

    try {
      const response = await this.httpClient.post(`${config.baseUrl}/api/v1/payment/initiate`, payload);

      return {
        transactionId: response.data.transactionId,
        paymentUrl: response.data.paymentUrl,
        status: 'pending',
        expiresAt: moment().add(30, 'minutes').toDate(),
        gateway: 'telebirr',
        gatewayData: response.data
      };

    } catch (error) {
      throw new Error(`Telebirr payment initialization failed: ${error.message}`);
    }
  }

  /**
   * Initialize CBE payment
   */
  async initializeCBEPayment(payment) {
    if (!gateways.cbe.enabled) {
      throw new Error('CBE payment gateway not enabled');
    }

    const config = gateways.cbe;
    const timestamp = moment().format('YYYYMMDDHHmmss');

    const payload = {
      merchantId: config.merchantId,
      terminalId: config.terminalId,
      transactionId: payment.transactionId,
      amount: payment.amount,
      currency: payment.currency,
      timestamp,
      description: payment.description
    };

    // Add HMAC signature
    const signatureData = Object.values(payload).join('');
    payload.signature = crypto.createHmac('sha256', config.apiKey).update(signatureData).digest('hex');

    try {
      const response = await this.httpClient.post(`${config.baseUrl}/payment/initiate`, payload);

      return {
        transactionId: response.data.transactionId,
        paymentUrl: response.data.paymentUrl,
        status: 'pending',
        expiresAt: moment().add(15, 'minutes').toDate(),
        gateway: 'cbe',
        gatewayData: response.data
      };

    } catch (error) {
      throw new Error(`CBE payment initialization failed: ${error.message}`);
    }
  }

  /**
   * Initialize Stripe payment
   */
  async initializeStripePayment(payment) {
    if (!gateways.stripe.enabled) {
      throw new Error('Stripe payment gateway not enabled');
    }

    // Stripe integration would go here
    // This is a simplified version
    return {
      transactionId: `stripe_${payment.transactionId}`,
      paymentUrl: `https://checkout.stripe.com/pay/${payment.transactionId}`,
      status: 'pending',
      expiresAt: moment().add(24, 'hours').toDate(),
      gateway: 'stripe'
    };
  }

  /**
   * Initialize PayPal payment
   */
  async initializePayPalPayment(payment) {
    if (!gateways.paypal.enabled) {
      throw new Error('PayPal payment gateway not enabled');
    }

    // PayPal integration would go here
    return {
      transactionId: `paypal_${payment.transactionId}`,
      paymentUrl: `https://www.paypal.com/checkoutnow?token=${payment.transactionId}`,
      status: 'pending',
      expiresAt: moment().add(3, 'hours').toDate(),
      gateway: 'paypal'
    };
  }

  /**
   * Verify payment with gateway
   */
  async verifyGatewayPayment(payment, gatewayResponse) {
    // Implementation depends on specific gateway
    // This is a simplified version
    return {
      success: gatewayResponse.status === 'completed',
      data: gatewayResponse,
      error: gatewayResponse.status !== 'completed' ? 'Payment not completed' : null
    };
  }

  /**
   * Process refund with gateway
   */
  async processGatewayRefund(payment, amount, reason) {
    // Implementation depends on specific gateway
    return {
      success: true,
      refundId: `refund_${payment.transactionId}_${Date.now()}`,
      amount,
      processedAt: new Date()
    };
  }

  /**
   * Check gateway payment status
   */
  async checkGatewayStatus(payment) {
    // Implementation depends on specific gateway
    return payment.status;
  }

  /**
   * Update related records after successful payment
   */
  async updateRelatedRecords(payment) {
    try {
      if (payment.policyId) {
        // Update policy payment status
        const policy = await Policy.findById(payment.policyId);
        if (policy) {
          await policy.addPayment({
            paymentRef: payment._id,
            amount: payment.amount,
            date: payment.paymentDate,
            method: payment.paymentMethod.type
          });
        }
      }

      if (payment.claimId) {
        // Update claim payment status
        const claim = await payment.populate('claimId');
        if (claim.claimId) {
          await claim.claimId.addPayment({
            amount: payment.amount,
            paymentRef: payment._id,
            processedBy: 'system'
          });
        }
      }
    } catch (error) {
      console.error('Error updating related records:', error);
    }
  }

  /**
   * Send payment notifications
   */
  async sendPaymentNotifications(payment) {
    try {
      const notificationService = (await import('./notificationService.js')).default;

      await notificationService.send(payment.userId, 'payment_successful', {
        title: 'Payment Successful',
        message: `Your payment of ${payment.amount} ${payment.currency} has been processed successfully.`,
        data: {
          transactionId: payment.transactionId,
          amount: payment.amount,
          currency: payment.currency,
          paymentDate: payment.paymentDate
        }
      }, ['in-app', 'email', 'sms']);

    } catch (error) {
      console.error('Error sending payment notifications:', error);
    }
  }

  /**
   * Send refund notifications
   */
  async sendRefundNotifications(payment, refundAmount) {
    try {
      const notificationService = (await import('./notificationService.js')).default;

      await notificationService.send(payment.userId, 'refund_processed', {
        title: 'Refund Processed',
        message: `A refund of ${refundAmount} ${payment.currency} has been processed for your account.`,
        data: {
          transactionId: payment.transactionId,
          refundAmount,
          currency: payment.currency,
          processedAt: new Date()
        }
      }, ['in-app', 'email']);

    } catch (error) {
      console.error('Error sending refund notifications:', error);
    }
  }

  /**
   * Get payment statistics
   */
  async getPaymentStats(filters = {}) {
    const matchStage = {};

    if (filters.dateFrom || filters.dateTo) {
      matchStage.createdAt = {};
      if (filters.dateFrom) matchStage.createdAt.$gte = new Date(filters.dateFrom);
      if (filters.dateTo) matchStage.createdAt.$lte = new Date(filters.dateTo);
    }

    if (filters.status) matchStage.status = filters.status;
    if (filters.paymentType) matchStage.paymentType = filters.paymentType;

    const stats = await Payment.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: null,
          totalPayments: { $sum: 1 },
          totalAmount: { $sum: '$amount' },
          totalProcessed: { $sum: { $cond: ['$status', 'completed', '$amount', 0] } },
          totalPending: { $sum: { $cond: ['$status', 'pending', '$amount', 0] } },
          totalFailed: { $sum: { $cond: ['$status', 'failed', '$amount', 0] } },
          averageAmount: { $avg: '$amount' }
        }
      }
    ]);

    return stats[0] || {
      totalPayments: 0,
      totalAmount: 0,
      totalProcessed: 0,
      totalPending: 0,
      totalFailed: 0,
      averageAmount: 0
    };
  }

  /**
   * Process recurring payments
   */
  async processRecurringPayments() {
    try {
      const recurringPayments = await Payment.find({
        isRecurring: true,
        'recurringSchedule.nextPaymentDate': { $lte: new Date() },
        status: 'completed'
      });

      for (const payment of recurringPayments) {
        try {
          // Create next recurring payment
          const nextPayment = new Payment({
            ...payment.toObject(),
            _id: undefined,
            transactionId: Payment.generateTransactionId(),
            status: 'pending',
            paymentDate: undefined,
            createdAt: new Date(),
            updatedAt: new Date(),
            'recurringSchedule.nextPaymentDate': moment(payment.recurringSchedule.nextPaymentDate)
              .add(1, payment.recurringSchedule.frequency)
              .toDate()
          });

          await nextPayment.save();

          // Update original payment's next payment date
          payment.recurringSchedule.nextPaymentDate = nextPayment.recurringSchedule.nextPaymentDate;
          payment.recurringSchedule.remainingPayments -= 1;
          await payment.save();

        } catch (error) {
          console.error(`Failed to process recurring payment for ${payment.transactionId}:`, error);
        }
      }

      return { processed: recurringPayments.length };

    } catch (error) {
      console.error('Recurring payments processing error:', error);
      throw new Error(`Recurring payments processing failed: ${error.message}`);
    }
  }

  /**
   * Handle payment webhooks
   */
  async handleWebhook(gateway, webhookData) {
    try {
      switch (gateway) {
        case 'stripe':
          return await this.handleStripeWebhook(webhookData);

        case 'paypal':
          return await this.handlePayPalWebhook(webhookData);

        default:
          throw new Error(`Unsupported webhook gateway: ${gateway}`);
      }
    } catch (error) {
      console.error('Webhook handling error:', error);
      throw error;
    }
  }

  /**
   * Handle Stripe webhooks
   */
  async handleStripeWebhook(webhookData) {
    // Implementation for Stripe webhook handling
    const event = webhookData;

    switch (event.type) {
      case 'payment_intent.succeeded':
        const paymentIntent = event.data.object;
        const transactionId = paymentIntent.metadata.transactionId;

        await this.processPayment(transactionId, {
          status: 'completed',
          gatewayData: paymentIntent
        });
        break;

      case 'payment_intent.payment_failed':
        // Handle failed payment
        break;

      default:
        console.log(`Unhandled Stripe webhook event: ${event.type}`);
    }

    return { success: true };
  }

  /**
   * Handle PayPal webhooks
   */
  async handlePayPalWebhook(webhookData) {
    // Implementation for PayPal webhook handling
    return { success: true };
  }
}

// Export singleton instance
const paymentService = new PaymentService();

export default paymentService;

// Export class for testing
export { PaymentService };