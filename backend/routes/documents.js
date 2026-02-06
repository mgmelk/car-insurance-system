import express from "express";
import PDFDocument from "pdfkit";
import fs from "fs";
import path from "path";
import Policy from "../models/Policy.js";
import Payment from "../models/Payment.js";
import { authMiddleware } from "../middleware/auth.js";

const router = express.Router();

/**
 * @desc Helper to create a standard header
 */
const createHeader = (doc, title) => {
    // Logo placeholder
    doc.fontSize(20).text("TSEHAY INSURANCE S.C.", { align: "center" });
    doc.fontSize(10).text("Head Office: Bole, Addis Ababa | Tel: +251 11 123 4567", { align: "center" });
    doc.moveDown();
    doc.moveTo(50, doc.y).lineTo(550, doc.y).stroke();
    doc.moveDown();
    doc.fontSize(16).font("Helvetica-Bold").text(title, { align: "center" });
    doc.moveDown();
};

/**
 * @route GET /api/documents/policy/:id
 * @desc Generate and Download Policy Schedule
 */
router.get("/policy/:id", authMiddleware, async (req, res) => {
    try {
        const policy = await Policy.findById(req.params.id).populate("customerId");

        if (!policy) return res.status(404).json({ message: "Policy not found" });

        // Auth Check
        const isOwner = policy.customerId._id.toString() === req.user._id.toString();
        const isStaff = ["admin", "agent"].includes(req.user.role);
        if (!isOwner && !isStaff) return res.status(403).json({ message: "Unauthorized" });

        // PDF Setup
        const doc = new PDFDocument({ margin: 50 });
        const filename = `Policy-${policy.policyNumber}.pdf`;

        res.setHeader("Content-disposition", `attachment; filename="${filename}"`);
        res.setHeader("Content-type", "application/pdf");

        doc.pipe(res);

        // --- CONTENT ---
        createHeader(doc, "POLICY SCHEDULE");

        doc.fontSize(12).font("Helvetica").text(`Policy Number: ${policy.policyNumber}`, { align: "right" });
        doc.moveDown();

        // Customer Details
        doc.font("Helvetica-Bold").text("INSURED DETAILS");
        doc.rect(doc.x, doc.y, 500, 0.5).fillAndStroke("#000", "#000"); // Line
        doc.moveDown(0.5);
        doc.font("Helvetica").text(`Name: ${policy.customerId.fullName}`);
        doc.text(`Email: ${policy.customerId.email}`);
        doc.text(`Phone: ${policy.customerId.phoneNumber || "N/A"}`);
        doc.moveDown();

        // Policy Details
        doc.font("Helvetica-Bold").text("POLICY DETAILS");
        doc.rect(doc.x, doc.y, 500, 0.5).fillAndStroke("#000", "#000");
        doc.moveDown(0.5);
        doc.font("Helvetica").text(`Line of Business: ${policy.lineOfBusiness.toUpperCase()}`);
        doc.text(`Product: ${policy.productName}`);
        doc.text(`Sum Insured: ETB ${policy.sumInsured.toLocaleString()}`);

        // Handle riskDetails safely
        const risk = policy.riskDetailsMotor || policy.riskDetailsProperty || {};
        if (risk.plateNumber) doc.text(`Risk Object: ${risk.make} ${risk.model} (${risk.plateNumber})`);

        doc.moveDown();
        doc.text(`Period of Insurance: From ${new Date(policy.inceptionDate).toDateString()} to ${new Date(policy.expiryDate).toDateString()}`);
        doc.moveDown();

        // Premium Section
        doc.font("Helvetica-Bold").text("PREMIUM BREAKDOWN");
        doc.rect(doc.x, doc.y, 500, 0.5).fillAndStroke("#000", "#000");
        doc.moveDown(0.5);

        const startX = 50;
        const col2 = 400;

        doc.font("Helvetica");
        doc.text("Net Premium", startX); doc.text(policy.premiumBreakdown.netPremium.toLocaleString(), col2);
        doc.text("Loadings", startX); doc.text(policy.premiumBreakdown.loadings.toLocaleString(), col2);
        doc.text("Discounts", startX); doc.text(`(${policy.premiumBreakdown.discounts.toLocaleString()})`, col2);
        doc.text("VAT (15%)", startX); doc.text(policy.premiumBreakdown.vat.toLocaleString(), col2);
        doc.text("Admin Fees", startX); doc.text(policy.premiumBreakdown.adminFee.toLocaleString(), col2);

        doc.moveDown();
        doc.font("Helvetica-Bold").fontSize(14);
        doc.text("TOTAL PREMIUM: ETB " + policy.premiumBreakdown.totalPayable.toLocaleString(), startX);

        // Footer
        doc.fontSize(10).font("Helvetica-Oblique");
        doc.text("This document is computer generated and valid without signature.", 50, 700, { align: "center" });

        doc.end();

    } catch (error) {
        console.error(error);
        res.status(500).json({ message: "PDF Generation Failed" });
    }
});

/**
 * @route GET /api/documents/invoice/:id
 * @desc Generate Invoice
 */
router.get("/invoice/:id", authMiddleware, async (req, res) => {
    try {
        const policy = await Policy.findById(req.params.id).populate("customerId");
        if (!policy) return res.status(404).json({ message: "Policy not found" });

        // Auth Check
        const isOwner = policy.customerId._id.toString() === req.user._id.toString();
        const isStaff = ["admin", "agent"].includes(req.user.role);
        if (!isOwner && !isStaff) return res.status(403).json({ message: "Unauthorized" });

        const doc = new PDFDocument({ margin: 50 });
        const filename = `Invoice-${policy.policyNumber}.pdf`;

        res.setHeader("Content-disposition", `attachment; filename="${filename}"`);
        res.setHeader("Content-type", "application/pdf");

        doc.pipe(res);

        createHeader(doc, "PREMIUM INVOICE");

        // Invoice Info
        doc.fontSize(12).font("Helvetica").text(`Date: ${new Date().toDateString()}`, { align: "right" });
        doc.text(`Invoice #: INV-${policy._id.toString().slice(-6).toUpperCase()}`, { align: "right" });
        doc.moveDown();

        doc.text(`To: ${policy.customerId.fullName}`);
        doc.text(`Policy: ${policy.policyNumber}`);
        doc.moveDown(2);

        // Table Header
        const y = doc.y;
        doc.font("Helvetica-Bold");
        doc.text("Description", 50, y);
        doc.text("Amount (ETB)", 400, y);
        doc.moveTo(50, y + 15).lineTo(550, y + 15).stroke();

        // Rows
        doc.moveDown();
        doc.font("Helvetica");
        doc.text(`Insurance Premium - ${policy.productName}`, 50);
        doc.text(policy.premiumBreakdown.totalPayable.toLocaleString(), 400);

        doc.moveDown(2);
        doc.font("Helvetica-Bold");
        doc.text("TOTAL DUE: ETB " + policy.premiumBreakdown.totalPayable.toLocaleString(), 400);

        // Status
        doc.moveDown(2);
        // Check if fully paid or active
        if (policy.status === 'active' || policy.paymentPlan?.installments?.every(i => i.status === 'paid')) {
            doc.fillColor("green").fontSize(20).text("PAID", { align: "center" });
        } else {
            doc.fillColor("red").fontSize(20).text("UNPAID", { align: "center" });
        }

        doc.end();

    } catch (error) {
        res.status(500).json({ message: "Invoice Generation Failed" });
    }
});

/**
 * @route GET /api/documents/receipt/:id
 * @desc Generate Payment Receipt
 */
router.get("/receipt/:id", authMiddleware, async (req, res) => {
    try {
        const payment = await Payment.findById(req.params.id).populate("userId").populate("policyId");

        if (!payment) return res.status(404).json({ message: "Payment not found" });

        // Auth Check
        const isOwner = payment.userId._id.toString() === req.user._id.toString();
        const isStaff = ["admin", "agent"].includes(req.user.role);
        if (!isOwner && !isStaff) return res.status(403).json({ message: "Unauthorized" });

        if (payment.status !== "completed") return res.status(400).json({ message: "Receipt available only for completed payments" });

        const doc = new PDFDocument({ margin: 50 });
        const filename = `Receipt-${payment.transactionId}.pdf`;

        res.setHeader("Content-disposition", `attachment; filename="${filename}"`);
        res.setHeader("Content-type", "application/pdf");

        doc.pipe(res);

        createHeader(doc, "OFFICIAL RECEIPT");

        // Receipt Details
        doc.fontSize(12).font("Helvetica").text(`Receipt No: RCT-${payment._id.toString().slice(-6).toUpperCase()}`, { align: "right" });
        doc.text(`Date: ${new Date(payment.paymentDate).toDateString()}`, { align: "right" });
        doc.text(`Transaction ID: ${payment.transactionId}`, { align: "right" });
        doc.moveDown();

        doc.text(`Received From: ${payment.userId.fullName}`);
        doc.moveDown();

        // Amount Box
        doc.rect(50, doc.y, 500, 40).fill("#f0fdf4");
        doc.fillColor("#166534").fontSize(16).font("Helvetica-Bold").text(`AMOUNT RECEIVED: ETB ${payment.amount.toLocaleString()}`, 70, doc.y - 30);

        doc.fillColor("black").moveDown(3);

        // Details Table
        doc.fontSize(12).font("Helvetica");
        doc.text(`Payment For: ${payment.description}`);
        doc.moveDown(0.5);
        const methodDisplay = (payment.paymentMethod?.type || 'N/A').replace("_", " ").toUpperCase();
        doc.text(`Payment Method: ${methodDisplay}`);
        doc.moveDown(0.5);
        if (payment.policyId) {
            doc.text(`Policy Ref: ${payment.policyId.policyNumber}`);
        }

        doc.moveDown(4);
        doc.fontSize(10).font("Helvetica-Oblique");
        doc.text("Thank you for choosing Tsehay Insurance.", { align: "center" });

        doc.end();

    } catch (error) {
        console.error('[DOCS] Receipt Error:', error);
        if (!res.headersSent) {
            res.status(500).json({ message: "Receipt Generation Failed" });
        } else {
            // Stream already finished or pending, just end it
            res.end();
        }
    }
});

export default router;
