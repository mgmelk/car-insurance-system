import express from "express";
import Payment from "../models/Payment.js";
import Policy from "../models/Policy.js";
import { authMiddleware, roleMiddleware } from "../middleware/auth.js";
import NotificationService from "../services/notificationService.js";

const router = express.Router();

// Process Payment (Mock)
// Process Payment (Mock)
router.post("/", authMiddleware, async (req, res) => {
    try {
        const { policyId, amount, paymentMethod, reference } = req.body;
        console.log(`[DEBUG] POST /payments - User: ${req.user.email}, Policy: ${policyId}, Method: ${paymentMethod}`);

        if (paymentMethod === 'fail_test') {
            return res.status(400).json({ message: "Payment declined by provider" });
        }

        const policy = await Policy.findById(policyId);
        if (!policy) return res.status(404).json({ message: "Policy not found" });

        const transactionId = `PAY-${new Date().getFullYear()}-${Math.floor(Math.random() * 899999999999 + 100000000000).toString()}`;

        // Map frontend method string to Backend Schema
        const methodMapping = {
            'mobile_money': { type: 'mobile_money', provider: 'Telebirr' },
            'bank_transfer': { type: 'bank_transfer', provider: 'CBE' },
            'credit_card': { type: 'credit_card', provider: 'Visa' }
        };

        const payment = new Payment({
            transactionId,
            policyId,
            userId: req.user._id,
            amount: parseFloat(amount),
            currency: 'ETB',
            paymentType: 'premium',
            paymentPurpose: policy.status === 'active' ? 'renewal' : 'new_policy',
            description: `Premium payment for ${policy.policyNumber}`,
            paymentMethod: methodMapping[paymentMethod] || { type: 'mobile_money', provider: 'M-Pesa' },
            paymentGateway: paymentMethod === 'bank_transfer' ? 'bank_transfer' : 'telebirr',
            status: "completed",
            paymentDate: new Date(),
            processedDate: new Date(),
            totalAmount: parseFloat(amount),
            metadata: {
                createdBy: req.user._id,
                source: 'web'
            }
        });

        await payment.save();

        // Update link in Policy Installments
        // Find first pending installment
        const pendingInstallment = policy.paymentPlan.installments.find(i => i.status === 'pending');

        if (pendingInstallment) {
            pendingInstallment.status = "paid";
            pendingInstallment.paymentRef = payment._id;
            // Validate amounts match in real app
        }

        // Activate policy if it was pending payment
        if (policy.status === "pending_payment" || policy.status === 'draft') {
            policy.status = "active";
            // Set inception if not set or if strictly based on payment
        }

        await policy.save({ validateBeforeSave: false });

        // Trigger Notifications
        await NotificationService.notifyPolicyActivation(policy, req.user);
        await NotificationService.notifyPaymentReceived(payment, policy);

        res.status(201).json({ success: true, payment, message: "Payment processed successfully" });

    } catch (error) {
        console.error("Payment Error", error);
        res.status(500).json({ message: "Payment processing failed", error: error.message });
    }
});

// Get Upcoming Payments
router.get("/upcoming", authMiddleware, async (req, res) => {
    try {
        const policies = await Policy.find({
            customerId: req.user._id,
            status: { $in: ["active", "pending_payment"] }
        });

        const upcoming = [];
        policies.forEach(p => {
            p.paymentPlan.installments.forEach(inst => {
                if (inst.status === 'pending' && inst.dueDate <= new Date(Date.now() + 30 * 86400000)) {
                    upcoming.push({
                        ...inst.toObject(),
                        policyId: p._id,
                        policyNumber: p.policyNumber,
                        productName: p.productName
                    });
                }
            });
        });

        res.json({ success: true, payments: upcoming });
    } catch (error) {
        res.status(500).json({ message: "Error fetching upcoming payments" });
    }
});

// Get My Payments
router.get("/my-history", authMiddleware, async (req, res) => {
    try {
        const payments = await Payment.find({ userId: req.user._id }).sort({ createdAt: -1 });
        res.json({ success: true, payments });
    } catch (error) {
        res.status(500).json({ message: "Error fetching payments", error: error.message });
    }
});

export default router;
