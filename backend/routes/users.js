// backend/routes/Users.js
import express from "express";
import mongoose from "mongoose";
import User from "../models/User.js";
import Policy from "../models/Policy.js";
import Claim from "../models/Claim.js";
import Payment from "../models/Payment.js";
import Notification from "../models/Notification.js";
import Agent from "../models/Agent.js";
import AuditLog from "../models/AuditLog.js";
import { authMiddleware, roleMiddleware } from "../middleware/auth.js";
import { body, validationResult, param, query } from "express-validator";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import multer from "multer";
import path from "path";
import fs from "fs";
import moment from "moment";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import nodemailer from "nodemailer";
import twilio from "twilio";
import QRCode from "qrcode";

import sharedUpload from "../middleware/upload.js";

const router = express.Router();

// Configure multer for profile images and documents
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    let uploadDir = "uploads/temp";
    if (file.fieldname === "profilePicture" || file.fieldname === "profileImage") {
      uploadDir = "uploads/profiles";
    } else {
      uploadDir = `uploads/users/${req.params.id || req.user?.id || 'misc'}`;
    }

    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  },
});

const fileFilter = (req, file, cb) => {
  const allowedImageTypes = /jpeg|jpg|png|gif|webp/;
  const allowedDocTypes = /pdf|doc|docx|xls|xlsx/;
  const extname = path.extname(file.originalname).toLowerCase().substring(1);
  const mimetype = file.mimetype;

  if (file.fieldname === "profilePicture" || file.fieldname === "profileImage") {
    if (allowedImageTypes.test(extname) && allowedImageTypes.test(mimetype.split('/')[1])) {
      cb(null, true);
    } else {
      cb(new Error("Only images are allowed for profile pictures"), false);
    }
  } else if (file.fieldname === "documents") {
    if (allowedDocTypes.test(extname) && allowedDocTypes.test(mimetype.split('/')[1])) {
      cb(null, true);
    } else {
      cb(new Error("Only PDF, Word, and Excel documents are allowed"), false);
    }
  } else {
    cb(new Error("Invalid file type"), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB for images, 10MB for documents
  },
}).fields([
  { name: "profilePicture", maxCount: 1 },
  { name: "profileImage", maxCount: 1 },
  { name: "documents", maxCount: 5 },
]);

// Email transporter
const transporter = nodemailer.createTransport({
  service: process.env.EMAIL_SERVICE || "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASSWORD,
  },
});

// Twilio client for SMS
const twilioClient = process.env.TWILIO_SID ? twilio(process.env.TWILIO_SID, process.env.TWILIO_AUTH_TOKEN) : null;

// Validation middleware
const validateUserCreation = [
  body("fullName")
    .trim()
    .notEmpty()
    .withMessage("Full name is required")
    .isLength({ min: 2, max: 100 })
    .withMessage("Full name must be between 2 and 100 characters"),
  body("email")
    .trim()
    .notEmpty()
    .withMessage("Email is required")
    .isEmail()
    .withMessage("Valid email is required")
    .normalizeEmail(),
  body("phone")
    .optional()
    .trim()
    .matches(/^\+?[\d\s\-\(\)]+$/)
    .withMessage("Valid phone number is required"),
  body("password")
    .notEmpty()
    .withMessage("Password is required")
    .isLength({ min: 8 })
    .withMessage("Password must be at least 8 characters")
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
    .withMessage("Password must contain at least one uppercase, one lowercase, one number and one special character"),
  body("role")
    .optional()
    .isIn(["customer", "agent", "admin", "support", "underwriter", "claim_officer", "supervisor", "manager"])
    .withMessage("Valid role is required"),
  body("address")
    .optional()
    .isObject()
    .withMessage("Address must be an object"),
  body("address.street")
    .optional()
    .trim()
    .isLength({ max: 200 })
    .withMessage("Street must be less than 200 characters"),
  body("address.city")
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage("City must be less than 100 characters"),
  body("address.state")
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage("State must be less than 100 characters"),
  body("address.postalCode")
    .optional()
    .trim()
    .isLength({ max: 20 })
    .withMessage("Postal code must be less than 20 characters"),
  body("address.country")
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage("Country must be less than 100 characters"),
  body("dateOfBirth")
    .optional()
    .isISO8601()
    .withMessage("Valid date of birth is required"),
  body("gender")
    .optional()
    .isIn(["male", "female", "other"])
    .withMessage("Gender must be male, female, or other"),
  body("preferences.notifications.emailEnabled")
    .optional()
    .isObject()
    .withMessage("Email notifications preference must be an object"),
  body("preferences.notifications.sms")
    .optional()
    .isBoolean()
    .withMessage("SMS notifications preference must be boolean"),
  body("preferences.language")
    .optional()
    .isIn(["en", "am", "or"])
    .withMessage("Language must be en, am, or or"),
];

const validateUserUpdate = [
  param("id").isMongoId().withMessage("Valid user ID is required"),
  body("fullName")
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage("Full name must be between 2 and 100 characters"),
  body("email")
    .optional()
    .trim()
    .isEmail()
    .withMessage("Valid email is required")
    .normalizeEmail(),
  body("phone")
    .optional()
    .trim()
    .matches(/^\+?[\d\s\-\(\)]+$/)
    .withMessage("Valid phone number is required"),
  body("role")
    .optional()
    .isIn(["customer", "agent", "admin", "support", "underwriter"])
    .withMessage("Valid role is required"),
  body("status")
    .optional()
    .isIn(["active", "inactive", "suspended", "pending_verification"])
    .withMessage("Valid status is required"),
  body("isVerified")
    .optional()
    .isBoolean()
    .withMessage("isVerified must be boolean"),
  body("dateOfBirth")
    .optional()
    .isISO8601()
    .withMessage("Valid date of birth is required"),
  body("gender")
    .optional()
    .isIn(["male", "female", "other"])
    .withMessage("Gender must be male, female, or other"),
];

const validatePasswordChange = [
  body("currentPassword")
    .notEmpty()
    .withMessage("Current password is required"),
  body("newPassword")
    .notEmpty()
    .withMessage("New password is required")
    .isLength({ min: 8 })
    .withMessage("New password must be at least 8 characters")
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{8,}$/)
    .withMessage("Password must contain at least one uppercase, one lowercase, one number and one special character"),
  body("confirmPassword")
    .notEmpty()
    .withMessage("Confirm password is required")
    .custom((value, { req }) => value === req.body.newPassword)
    .withMessage("Passwords do not match"),
];

const validateUserQuery = [
  query("role").optional().isIn(["customer", "agent", "admin", "support", "underwriter"]),
  query("status").optional().isIn(["active", "inactive", "suspended", "pending_verification"]),
  query("isVerified").optional().isBoolean(),
  query("gender").optional().isIn(["male", "female", "other"]),
  query("minAge").optional().isInt({ min: 18, max: 120 }),
  query("maxAge").optional().isInt({ min: 18, max: 120 }),
  query("createdStart").optional().isISO8601(),
  query("createdEnd").optional().isISO8601(),
  query("page").optional().isInt({ min: 1 }),
  query("limit").optional().isInt({ min: 1, max: 100 }),
  query("search").optional().trim().isLength({ max: 100 }),
];

// Helper functions
const generateUserId = (role) => {
  const prefix = role.substring(0, 3).toUpperCase();
  const timestamp = Date.now().toString().slice(-6);
  const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
  return `${prefix}${timestamp}${random}`;
};

const sendUserNotification = async (user, action, additionalData = {}) => {
  try {
    const notificationTypes = {
      created: {
        title: "Account Created",
        subject: "Welcome to Tsehay Insurance",
        message: `Welcome ${user.fullName}! Your account has been successfully created.`,
        priority: "high",
      },
      verified: {
        title: "Account Verified",
        subject: "Account Verification Successful",
        message: `Congratulations ${user.fullName}! Your account has been verified.`,
        priority: "high",
      },
      updated: {
        title: "Profile Updated",
        subject: "Profile Update Confirmation",
        message: `Your profile has been updated successfully.`,
        priority: "medium",
      },
      password_changed: {
        title: "Password Changed",
        subject: "Password Change Notification",
        message: `Your password has been changed successfully.`,
        priority: "high",
      },
      status_changed: {
        title: "Account Status Changed",
        subject: "Account Status Update",
        message: `Your account status has been changed to ${additionalData.newStatus}.`,
        priority: "high",
      },
      suspended: {
        title: "Account Suspended",
        subject: "Account Suspension Notice",
        message: `Your account has been suspended. Please contact support for more information.`,
        priority: "urgent",
      },
      deleted: {
        title: "Account Deleted",
        subject: "Account Deletion Confirmation",
        message: `Your account has been deleted. Thank you for using our services.`,
        priority: "high",
      },
    };

    const notificationConfig = notificationTypes[action] || notificationTypes.updated;

    // Create notification record
    const notification = new Notification({
      userId: user._id,
      type: "email",
      category: "account_update",
      title: notificationConfig.title,
      message: notificationConfig.message,
      priority: notificationConfig.priority,
      metadata: {
        userId: user._id,
        action,
        ...additionalData,
        url: action === "deleted" ? null : `/profile`,
      },
    });

    await notification.save();

    // Send email
    const mailOptions = {
      from: `"Tsehay Insurance" <${process.env.EMAIL_USER}>`,
      to: user.email,
      subject: notificationConfig.subject,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #2563eb;">${notificationConfig.title}</h2>
          <p>Dear ${user.fullName},</p>
          <p>${notificationConfig.message}</p>
          
          <div style="background-color: #f8fafc; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <p><strong>Account ID:</strong> ${user.userId || user._id.toString().slice(-8)}</p>
            <p><strong>Email:</strong> ${user.email}</p>
            <p><strong>Role:</strong> ${user.role}</p>
            <p><strong>Date:</strong> ${new Date().toLocaleDateString()}</p>
            ${additionalData.newStatus ? `<p><strong>New Status:</strong> ${additionalData.newStatus}</p>` : ''}
            ${additionalData.reason ? `<p><strong>Reason:</strong> ${additionalData.reason}</p>` : ''}
          </div>
          
          ${action !== "deleted" ? `
          <div style="text-align: center; margin: 30px 0;">
            <a href="${process.env.FRONTEND_URL}/profile" style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">
              View My Profile
            </a>
          </div>
          ` : ''}
          
          <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 20px 0;">
          <p style="color: #6b7280; font-size: 14px;">
            This is an automated notification. For any questions, please contact our support team.
          </p>
        </div>
      `,
    };

    await transporter.sendMail(mailOptions);

    // Send SMS if enabled and Twilio is configured
    if (user.phone && user.preferences?.notifications?.sms && twilioClient) {
      try {
        await twilioClient.messages.create({
          body: `Tsehay Insurance: ${notificationConfig.title}. ${notificationConfig.message.substring(0, 100)}...`,
          from: process.env.TWILIO_PHONE_NUMBER,
          to: user.phone,
        });
      } catch (smsError) {
        console.error("SMS sending failed:", smsError);
      }
    }
  } catch (error) {
    console.error("User notification sending failed:", error);
  }
};

const generateUserReport = async (users, format = "excel") => {
  if (format === "pdf") {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 50, size: 'A4' });
      const filename = `users-report-${Date.now()}.pdf`;
      const filepath = `uploads/reports/${filename}`;

      const dir = path.dirname(filepath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      const writeStream = fs.createWriteStream(filepath);

      doc.pipe(writeStream);

      // Header
      doc.fontSize(24).fillColor('#2563eb').text('TSEHAY INSURANCE S.C.', { align: 'center' });
      doc.fontSize(16).fillColor('#000000').text('Users Report', { align: 'center' });
      doc.moveDown();
      doc.fontSize(12).text(`Generated: ${new Date().toLocaleString()}`, { align: 'center' });
      doc.text(`Total Users: ${users.length}`, { align: 'center' });
      doc.moveDown(2);

      // Summary Statistics
      const stats = {
        total: users.length,
        byRole: {},
        byStatus: {},
        byGender: {},
      };

      users.forEach(user => {
        stats.byRole[user.role] = (stats.byRole[user.role] || 0) + 1;
        stats.byStatus[user.status] = (stats.byStatus[user.status] || 0) + 1;
        if (user.gender) stats.byGender[user.gender] = (stats.byGender[user.gender] || 0) + 1;
      });

      doc.fontSize(14).fillColor('#1e40af').text('SUMMARY STATISTICS', { underline: true });
      doc.moveDown(0.5);
      doc.fontSize(12).fillColor('#000000');

      doc.text(`Total Users: ${stats.total}`);
      doc.moveDown(0.5);

      doc.text('By Role:');
      Object.entries(stats.byRole).forEach(([role, count]) => {
        doc.text(`  • ${role}: ${count} (${((count / stats.total) * 100).toFixed(1)}%)`, { indent: 20 });
      });

      doc.moveDown(0.5);
      doc.text('By Status:');
      Object.entries(stats.byStatus).forEach(([status, count]) => {
        doc.text(`  • ${status}: ${count} (${((count / stats.total) * 100).toFixed(1)}%)`, { indent: 20 });
      });

      doc.moveDown(2);

      // User Details Table
      if (users.length > 0) {
        doc.fontSize(14).fillColor('#1e40af').text('USER DETAILS', { underline: true });
        doc.moveDown(0.5);

        let y = doc.y;
        const startY = y;
        const pageWidth = 550;
        const colWidths = [40, 80, 50, 60, 60, 50, 80];

        // Table headers
        ["No.", "Name", "Role", "Status", "Gender", "Verified", "Created"].forEach((header, i) => {
          doc.rect(50 + colWidths.slice(0, i).reduce((a, b) => a + b, 0), y, colWidths[i], 20).stroke();
          doc.fontSize(10).text(header, 55 + colWidths.slice(0, i).reduce((a, b) => a + b, 0), y + 5);
        });

        y += 20;

        // Table rows
        users.forEach((user, index) => {
          if (y > 700) { // New page if near bottom
            doc.addPage();
            y = 50;
          }

          const row = [
            index + 1,
            user.fullName.substring(0, 15),
            user.role.substring(0, 10),
            user.status.substring(0, 10),
            user.gender?.substring(0, 6) || "N/A",
            user.isVerified ? "Yes" : "No",
            new Date(user.createdAt).toLocaleDateString(),
          ];

          row.forEach((cell, i) => {
            doc.rect(50 + colWidths.slice(0, i).reduce((a, b) => a + b, 0), y, colWidths[i], 20).stroke();
            doc.fontSize(9).text(cell, 55 + colWidths.slice(0, i).reduce((a, b) => a + b, 0), y + 5);
          });

          y += 20;
        });
      }

      // Footer
      doc.moveDown(5);
      doc.fontSize(8).fillColor('#6b7280').text('Confidential - For internal use only', { align: 'center' });
      doc.text('Tsehay Insurance S.C. | Bole Bridge, Addis Ababa | +251 11 123 4567 | info@tsehayinsurance.com', { align: 'center' });

      doc.end();

      writeStream.on('finish', () => resolve({
        filename,
        filepath: `/uploads/reports/${filename}`,
        size: fs.statSync(filepath).size,
      }));
      writeStream.on('error', reject);
    });
  } else {
    // Excel format
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Users Report");

    // Add headers
    worksheet.columns = [
      { header: "ID", key: "id", width: 15 },
      { header: "Full Name", key: "fullName", width: 25 },
      { header: "Email", key: "email", width: 30 },
      { header: "Phone", key: "phone", width: 20 },
      { header: "Role", key: "role", width: 15 },
      { header: "Status", key: "status", width: 15 },
      { header: "Verified", key: "isVerified", width: 10 },
      { header: "Gender", key: "gender", width: 10 },
      { header: "Date of Birth", key: "dateOfBirth", width: 15 },
      { header: "Created At", key: "createdAt", width: 20 },
      { header: "Last Login", key: "lastLogin", width: 20 },
      { header: "Address", key: "address", width: 40 },
    ];

    // Add data rows
    users.forEach(user => {
      worksheet.addRow({
        id: user.userId || user._id.toString().slice(-8),
        fullName: user.fullName,
        email: user.email,
        phone: user.phone || "N/A",
        role: user.role,
        status: user.status,
        isVerified: user.isVerified ? "Yes" : "No",
        gender: user.gender || "N/A",
        dateOfBirth: user.dateOfBirth ? new Date(user.dateOfBirth).toLocaleDateString() : "N/A",
        createdAt: new Date(user.createdAt).toLocaleString(),
        lastLogin: user.lastLogin ? new Date(user.lastLogin).toLocaleString() : "Never",
        address: user.address ? `${user.address.street || ''}, ${user.address.city || ''}, ${user.address.country || ''}`.trim() : "N/A",
      });
    });

    // Add summary sheet
    const summarySheet = workbook.addWorksheet("Summary");

    const stats = {
      total: users.length,
      byRole: {},
      byStatus: {},
      byGender: {},
      verified: users.filter(u => u.isVerified).length,
      active: users.filter(u => u.status === "active").length,
    };

    users.forEach(user => {
      stats.byRole[user.role] = (stats.byRole[user.role] || 0) + 1;
      stats.byStatus[user.status] = (stats.byStatus[user.status] || 0) + 1;
      if (user.gender) stats.byGender[user.gender] = (stats.byGender[user.gender] || 0) + 1;
    });

    summarySheet.columns = [
      { header: "Metric", key: "metric", width: 30 },
      { header: "Value", key: "value", width: 20 },
      { header: "Percentage", key: "percentage", width: 20 },
    ];

    summarySheet.addRow({ metric: "Total Users", value: stats.total, percentage: "100%" });
    summarySheet.addRow({ metric: "Verified Users", value: stats.verified, percentage: `${((stats.verified / stats.total) * 100).toFixed(1)}%` });
    summarySheet.addRow({ metric: "Active Users", value: stats.active, percentage: `${((stats.active / stats.total) * 100).toFixed(1)}%` });

    summarySheet.addRow({ metric: "", value: "", percentage: "" });
    summarySheet.addRow({ metric: "Role Distribution", value: "", percentage: "" });
    Object.entries(stats.byRole).forEach(([role, count]) => {
      summarySheet.addRow({ metric: role, value: count, percentage: `${((count / stats.total) * 100).toFixed(1)}%` });
    });

    summarySheet.addRow({ metric: "", value: "", percentage: "" });
    summarySheet.addRow({ metric: "Status Distribution", value: "", percentage: "" });
    Object.entries(stats.byStatus).forEach(([status, count]) => {
      summarySheet.addRow({ metric: status, value: count, percentage: `${((count / stats.total) * 100).toFixed(1)}%` });
    });

    const filename = `users-report-${Date.now()}.xlsx`;
    const filepath = `uploads/reports/${filename}`;

    const dir = path.dirname(filepath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    await workbook.xlsx.writeFile(filepath);

    return {
      filename,
      filepath: `/uploads/reports/${filename}`,
      size: fs.statSync(filepath).size,
    };
  }
};

// Admin: Get all users with filters and pagination
router.get(
  "/",
  authMiddleware,
  roleMiddleware(["admin"]),
  validateUserQuery,
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          errors: errors.array(),
        });
      }

      const {
        role,
        status,
        isVerified,
        gender,
        minAge,
        maxAge,
        createdStart,
        createdEnd,
        page = 1,
        limit = 50,
        sortBy = "createdAt",
        sortOrder = "desc",
        search,
      } = req.query;

      const query = {};

      // Apply filters
      if (role) query.role = role;
      if (status) query.status = status;
      if (isVerified !== undefined) query.isVerified = isVerified === "true";
      if (gender) query.gender = gender;

      // Age filter
      if (minAge || maxAge) {
        const now = new Date();
        if (maxAge) {
          const maxBirthDate = new Date(now.getFullYear() - maxAge, now.getMonth(), now.getDate());
          query.dateOfBirth = { $gte: maxBirthDate };
        }
        if (minAge) {
          const minBirthDate = new Date(now.getFullYear() - minAge - 1, now.getMonth(), now.getDate() + 1);
          if (query.dateOfBirth) {
            query.dateOfBirth.$lte = minBirthDate;
          } else {
            query.dateOfBirth = { $lte: minBirthDate };
          }
        }
      }

      // Created date range
      if (createdStart || createdEnd) {
        query.createdAt = {};
        if (createdStart) query.createdAt.$gte = new Date(createdStart);
        if (createdEnd) query.createdAt.$lte = new Date(createdEnd);
      }

      // Search functionality
      if (search) {
        query.$or = [
          { fullName: { $regex: search, $options: "i" } },
          { email: { $regex: search, $options: "i" } },
          { phone: { $regex: search, $options: "i" } },
          { userId: { $regex: search, $options: "i" } },
          { "address.city": { $regex: search, $options: "i" } },
        ];
      }

      // Calculate pagination
      const skip = (page - 1) * limit;

      // Get total count
      const total = await User.countDocuments(query);

      // Get users with sensitive fields excluded
      const users = await User.find(query)
        .select("-password -refreshToken -resetPasswordToken -resetPasswordExpire -verificationToken -verificationExpire")
        .sort({ [sortBy]: sortOrder === "desc" ? -1 : 1 })
        .skip(skip)
        .limit(parseInt(limit))
        .lean();

      // Enrich with additional data
      const enrichedUsers = await Promise.all(
        users.map(async (user) => {
          const [policiesCount, claimsCount, paymentsCount] = await Promise.all([
            Policy.countDocuments({ customerId: user._id }),
            Claim.countDocuments({ customerId: user._id }),
            Payment.countDocuments({ customerId: user._id }),
          ]);

          // Calculate age if dateOfBirth exists
          let age = null;
          if (user.dateOfBirth) {
            const birthDate = new Date(user.dateOfBirth);
            const today = new Date();
            age = today.getFullYear() - birthDate.getFullYear();
            const monthDiff = today.getMonth() - birthDate.getMonth();
            if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
              age--;
            }
          }

          return {
            ...user,
            age,
            statistics: {
              policiesCount,
              claimsCount,
              paymentsCount,
              totalPremium: 0, // Could be calculated from policies
              totalClaims: 0, // Could be calculated from claims
            },
          };
        })
      );

      // Get comprehensive statistics
      const statsPipeline = [
        { $match: query },
        {
          $group: {
            _id: "$role",
            count: { $sum: 1 },
            verified: { $sum: { $cond: ["$isVerified", 1, 0] } },
            active: { $sum: { $cond: [{ $eq: ["$status", "active"] }, 1, 0] } },
          },
        },
      ];

      const stats = await User.aggregate(statsPipeline);

      const roleStats = {};
      let totalUsers = 0;
      let totalVerified = 0;
      let totalActive = 0;

      stats.forEach(stat => {
        roleStats[stat._id] = {
          count: stat.count,
          verified: stat.verified,
          active: stat.active,
          verifiedPercentage: ((stat.verified / stat.count) * 100).toFixed(1),
          activePercentage: ((stat.active / stat.count) * 100).toFixed(1),
        };
        totalUsers += stat.count;
        totalVerified += stat.verified;
        totalActive += stat.active;
      });

      // Get registration trend
      const registrationTrend = await User.aggregate([
        { $match: query },
        {
          $group: {
            _id: {
              year: { $year: "$createdAt" },
              month: { $month: "$createdAt" },
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { "_id.year": 1, "_id.month": 1 } },
        { $limit: 12 },
      ]);

      res.json({
        success: true,
        users: enrichedUsers,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit),
        },
        statistics: {
          totalUsers,
          totalVerified,
          totalActive,
          verifiedPercentage: ((totalVerified / totalUsers) * 100).toFixed(1) + "%",
          activePercentage: ((totalActive / totalUsers) * 100).toFixed(1) + "%",
          roleDistribution: roleStats,
          registrationTrend: registrationTrend.map(rt => ({
            period: `${rt._id.year}-${rt._id.month.toString().padStart(2, '0')}`,
            count: rt.count,
          })),
        },
      });
    } catch (error) {
      console.error("Get all users error:", error);
      res.status(500).json({
        success: false,
        message: "Failed to retrieve users",
      });
    }
  }
);

// Update Profile (Self)
router.put(
  "/profile",
  authMiddleware,
  upload,
  [
    body("fullName").optional().trim().isLength({ min: 2 }),
    body("phone").optional().trim(),
    body("bio").optional().trim().isLength({ max: 500 }),
    body("gender").optional().isIn(["male", "female", "other", "prefer_not_to_say"])
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

      const { fullName, phone, bio, gender, dateOfBirth, address } = req.body;
      const user = await User.findById(req.user._id);

      if (!user) return res.status(404).json({ message: "User not found" });

      if (fullName) user.fullName = fullName;
      if (phone) user.phone = phone;
      if (bio !== undefined) user.bio = bio;
      if (gender) user.gender = gender;
      if (dateOfBirth) {
        const dob = new Date(dateOfBirth);
        if (!isNaN(dob.getTime())) {
          user.dateOfBirth = dob;
        }
      }

      // Handle structured address if sent as JSON string or object
      if (address) {
        try {
          const parsedAddress = typeof address === 'string' ? JSON.parse(address) : address;
          user.address = {
            ...user.address,
            ...parsedAddress
          };
        } catch (e) {
          // If not JSON, maybe it's flat fields (multer body can be flat)
          if (typeof address === 'object') {
            user.address = { ...user.address, ...address };
          }
        }
      }

      if (req.files && (req.files.profilePicture || req.files.profileImage)) {
        const file = req.files.profilePicture?.[0] || req.files.profileImage?.[0];
        user.profilePicture = {
          url: `/uploads/profiles/${file.filename}`,
          uploadedAt: new Date()
        };
      }

      await user.save();

      // Return user without sensitive data
      const updatedUser = await User.findById(user._id).select("-password -refreshToken").lean();
      res.json({ success: true, user: updatedUser });

    } catch (error) {
      console.error("Profile Update Error (Server):", error);

      // Handle Mongoose validation errors specifically
      if (error.name === 'ValidationError') {
        const messages = Object.values(error.errors).map(val => val.message);
        return res.status(400).json({
          success: false,
          message: "Validation Failed",
          errors: messages
        });
      }

      res.status(500).json({
        success: false,
        message: "Internal Server Error during profile update",
        error: error.message
      });
    }
  }
);

// Get single user
router.get(
  "/:id",
  authMiddleware,
  param("id").isMongoId(),
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          errors: errors.array(),
        });
      }

      let user;

      // Check if ID is a valid MongoDB ID or user ID
      if (mongoose.Types.ObjectId.isValid(req.params.id)) {
        user = await User.findById(req.params.id)
          .select("-password -refreshToken -resetPasswordToken -resetPasswordExpire -verificationToken -verificationExpire")
          .lean();
      } else {
        // Try to find by userId
        user = await User.findOne({ userId: req.params.id })
          .select("-password -refreshToken -resetPasswordToken -resetPasswordExpire -verificationToken -verificationExpire")
          .lean();
      }

      if (!user) {
        return res.status(404).json({
          success: false,
          message: "User not found",
        });
      }

      // Authorization check: Admin, Self, or Assigned Agent
      const isAssignedAgent = user.relationships?.assignedAgents?.some(
        a => a.agent?.toString() === req.user._id.toString()
      );

      const isAuthorized =
        req.user.role === "admin" ||
        req.user._id.toString() === user._id.toString() ||
        (req.user.role === "agent" && isAssignedAgent);

      if (!isAuthorized) {
        return res.status(403).json({
          success: false,
          message: "Not authorized to view this user",
        });
      }

      // Get related data based on user role
      let relatedData = {};

      if (user.role === "customer") {
        const [policies, claims, payments] = await Promise.all([
          Policy.find({ customerId: user._id })
            .select("policyNumber policyType status premiumAmount sumInsured startDate endDate")
            .sort({ createdAt: -1 })
            .limit(10),
          Claim.find({ customerId: user._id })
            .select("claimNumber claimType incidentDate estimatedLoss status")
            .sort({ createdAt: -1 })
            .limit(10),
          Payment.find({ customerId: user._id })
            .select("paymentReference amount status transactionDate paymentMethod")
            .sort({ transactionDate: -1 })
            .limit(10),
        ]);

        // Calculate statistics
        const totalPremium = policies.reduce((sum, policy) => sum + (policy.premiumAmount || 0), 0);
        const totalCoverage = policies.reduce((sum, policy) => sum + (policy.sumInsured || 0), 0);
        const totalClaimsAmount = claims.reduce((sum, claim) => sum + (claim.estimatedLoss || 0), 0);
        const totalPayments = payments.reduce((sum, payment) => payment.status === "completed" ? sum + payment.amount : sum, 0);

        relatedData = {
          policies,
          claims,
          payments,
          statistics: {
            totalPolicies: policies.length,
            totalClaims: claims.length,
            totalPayments: payments.length,
            totalPremium,
            totalCoverage,
            totalClaimsAmount,
            totalPaymentsAmount: totalPayments,
            activePolicies: policies.filter(p => p.status === "active").length,
            pendingClaims: claims.filter(c => ["submitted", "under_review"].includes(c.status)).length,
          },
        };
      } else if (user.role === "agent") {
        const agent = await Agent.findOne({ userId: user._id });
        if (agent) {
          const [policiesSold, totalCommission, customers] = await Promise.all([
            Policy.countDocuments({ agentId: agent._id }),
            Payment.aggregate([
              {
                $match: {
                  paymentType: "premium",
                  status: "completed",
                  policyId: { $in: await Policy.find({ agentId: agent._id }).distinct('_id') }
                }
              },
              { $group: { _id: null, total: { $sum: "$amount" } } }
            ]),
            Policy.aggregate([
              { $match: { agentId: agent._id } },
              { $group: { _id: "$customerId" } },
              { $count: "total" }
            ]),
          ]);

          relatedData = {
            agentProfile: {
              agentId: agent.agentId,
              commissionRate: agent.commissionRate,
              licenseNumber: agent.licenseNumber,
              hireDate: agent.hireDate,
              totalPoliciesSold: policiesSold,
              totalCommissionEarned: totalCommission[0]?.total || 0,
              totalCustomers: customers[0]?.total || 0,
              performanceRating: agent.performanceRating,
              status: agent.status,
            },
          };
        }
      }

      // Calculate user metrics
      const now = new Date();
      const createdAt = new Date(user.createdAt);
      const daysSinceJoin = Math.floor((now - createdAt) / (1000 * 60 * 60 * 24));

      let lastActiveDays = null;
      if (user.lastLogin) {
        const lastLogin = new Date(user.lastLogin);
        lastActiveDays = Math.floor((now - lastLogin) / (1000 * 60 * 60 * 24));
      }

      // Generate QR code for user
      const qrCodeData = {
        userId: user.userId || user._id.toString(),
        fullName: user.fullName,
        role: user.role,
        verificationCode: crypto.randomBytes(16).toString("hex"),
      };

      const qrCodeUrl = await QRCode.toDataURL(JSON.stringify(qrCodeData));

      res.json({
        success: true,
        user: {
          ...user,
          metrics: {
            daysSinceJoin,
            lastActiveDays,
            isRecentlyActive: lastActiveDays !== null && lastActiveDays <= 7,
            accountAge: `${Math.floor(daysSinceJoin / 30)} months ${daysSinceJoin % 30} days`,
          },
          relatedData,
          qrCode: qrCodeUrl,
        },
      });
    } catch (error) {
      console.error("Get user error:", error);
      res.status(500).json({
        success: false,
        message: "Failed to retrieve user",
      });
    }
  }
);

// Get user audit logs
router.get(
  "/:id/audit-logs",
  authMiddleware,
  async (req, res) => {
    try {
      const user = await User.findById(req.params.id);
      if (!user) return res.status(404).json({ success: false, message: "User not found" });

      // Authorization check: Admin, Self, or Assigned Agent
      const isAssignedAgent = user.relationships?.assignedAgents?.some(
        a => a.agent?.toString() === req.user._id.toString()
      );

      const isAuthorized =
        req.user.role === "admin" ||
        req.user._id.toString() === user._id.toString() ||
        (req.user.role === "agent" && isAssignedAgent);

      if (!isAuthorized) {
        return res.status(403).json({ success: false, message: "Not authorized to view these logs" });
      }

      const logs = await AuditLog.find({ userId: user._id })
        .sort({ timestamp: -1 })
        .limit(50);

      res.json({ success: true, logs });
    } catch (error) {
      res.status(500).json({ success: false, message: "Failed to fetch audit logs", error: error.message });
    }
  }
);

// Create new user (Admin & Agent)
router.post(
  "/",
  authMiddleware,
  roleMiddleware(["admin", "agent"]),
  sharedUpload.single("profilePicture"),
  validateUserCreation,
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          errors: errors.array(),
        });
      }

      let {
        fullName,
        email,
        phone,
        password,
        role = "customer",
        address,
        dateOfBirth,
        gender,
        preferences,
        notes,
        sendWelcomeEmail = true,
      } = req.body;

      // Restrict Agents to creating only Customers
      if (req.user.role === "agent") {
        role = "customer";
      }

      // Check if user already exists
      const existingUser = await User.findOne({
        $or: [
          { email: email.toLowerCase() },
          ...(phone ? [{ phone }] : [])
        ]
      });

      if (existingUser) {
        const conflicts = [];
        if (existingUser.email === email.toLowerCase()) conflicts.push("email");
        if (phone && existingUser.phone === phone) conflicts.push("phone");

        return res.status(409).json({
          success: false,
          message: "User already exists",
          conflicts,
          existingUserId: existingUser._id,
        });
      }

      // Hash password
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);

      // Generate user ID
      const userId = generateUserId(role);

      // Prepare Agent Relationship if created by Agent
      const relationships = {};
      if (req.user.role === "agent") {
        relationships.assignedAgents = [{
          agent: req.user._id,
          assignedDate: new Date(),
          relationshipType: 'primary',
          isActive: true
        }];
      }

      let profilePicture = undefined;
      if (req.file) {
        profilePicture = {
          url: `/uploads/profiles/${req.file.filename}`,
          publicId: req.file.filename,
          uploadedAt: new Date()
        };
      }

      // Create user
      const user = new User({
        userId,
        fullName,
        email: email.toLowerCase(),
        phone,
        password: hashedPassword,
        role,
        address,
        dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : undefined,
        gender,
        relationships,
        profilePicture,
        preferences: {
          notifications: {
            emailEnabled: preferences?.notifications?.emailEnabled ?? {
              marketing: true,
              policyUpdates: true,
              claimUpdates: true,
              paymentReminders: true,
              securityAlerts: true,
              newsletters: false
            },
            sms: typeof preferences?.notifications?.sms === 'boolean'
              ? { policyUpdates: true, claimUpdates: true, paymentReminders: true, securityAlerts: true }
              : (preferences?.notifications?.sms ?? { policyUpdates: true, claimUpdates: true, paymentReminders: true, securityAlerts: true }),
          },
          language: preferences?.language || "en",
          ...preferences,
        },
        status: role === "admin" ? "active" : "pending_verification",
        isVerified: role === "admin",
        notes,
        createdBy: req.user._id,
        metadata: {
          creationMethod: req.user.role === "agent" ? "agent_portal" : "admin_panel",
          ipAddress: req.ip,
          userAgent: req.headers["user-agent"],
        },
      });

      await user.save();

      // Generate verification token for non-admin users
      if (role !== "admin") {
        const verificationToken = crypto.randomBytes(32).toString("hex");
        const verificationExpire = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

        user.verificationToken = crypto
          .createHash("sha256")
          .update(verificationToken)
          .digest("hex");
        user.verificationExpire = verificationExpire;

        await user.save();
      }

      // Create agent profile if role is agent
      if (role === "agent") {
        const agent = new Agent({
          userId: user._id,
          agentId: `AGT${Date.now().toString().slice(-6)}`,
          commissionRate: 0.15, // Default commission rate
          status: "active",
          hireDate: new Date(),
          createdBy: req.user._id,
        });

        await agent.save();
      }

      // Send welcome email if requested
      if (sendWelcomeEmail) {
        try {
          const verificationUrl = role !== "admin"
            ? `${process.env.FRONTEND_URL}/verify-email?token=${verificationToken}`
            : null;

          const mailOptions = {
            from: `"Tsehay Insurance" <${process.env.EMAIL_USER}>`,
            to: user.email,
            subject: "Welcome to Tsehay Insurance",
            html: `
              <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                <h2 style="color: #2563eb;">Welcome to Tsehay Insurance!</h2>
                <p>Dear ${user.fullName},</p>
                <p>Your account has been successfully created by an administrator.</p>
                
                <div style="background-color: #f8fafc; padding: 20px; border-radius: 8px; margin: 20px 0;">
                  <p><strong>Account Details:</strong></p>
                  <p><strong>User ID:</strong> ${user.userId}</p>
                  <p><strong>Email:</strong> ${user.email}</p>
                  <p><strong>Role:</strong> ${user.role}</p>
                  <p><strong>Status:</strong> ${user.status}</p>
                  ${role !== "admin" ? `<p><strong>Temporary Password:</strong> ${password}</p>` : ''}
                </div>
                
                ${role !== "admin" ? `
                <div style="text-align: center; margin: 30px 0;">
                  <a href="${verificationUrl}" style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">
                    Verify Your Email
                  </a>
                  <p style="color: #6b7280; font-size: 12px; margin-top: 10px;">
                    This link expires in 24 hours
                  </p>
                </div>
                
                <p><strong>Important:</strong> Please change your password after first login.</p>
                ` : ''}
                
                <div style="text-align: center; margin: 30px 0;">
                  <a href="${process.env.FRONTEND_URL}/login" style="background-color: #10b981; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">
                    Login to Your Account
                  </a>
                </div>
                
                <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 20px 0;">
                <p style="color: #6b7280; font-size: 14px;">
                  If you have any questions, please contact our support team.
                </p>
              </div>
            `,
          };

          await transporter.sendMail(mailOptions);
        } catch (emailError) {
          console.error("Welcome email sending failed:", emailError);
          // Don't fail the request if email fails
        }
      }

      // Send SMS notification if phone is provided
      if (user.phone && user.preferences?.notifications?.sms && twilioClient) {
        try {
          await twilioClient.messages.create({
            body: `Welcome to Tsehay Insurance! Your account has been created. User ID: ${user.userId}`,
            from: process.env.TWILIO_PHONE_NUMBER,
            to: user.phone,
          });
        } catch (smsError) {
          console.error("SMS sending failed:", smsError);
        }
      }

      // Create audit log
      const notification = new Notification({
        userId: user._id,
        type: "system",
        category: "account_created",
        title: "Account Created",
        message: `Account created by administrator ${req.user.fullName}`,
        priority: "high",
        metadata: {
          createdBy: req.user._id,
          createdByName: req.user.fullName,
          method: "admin_created",
          sendWelcomeEmail,
        },
      });

      await notification.save();

      res.status(201).json({
        success: true,
        message: "User created successfully",
        user: {
          id: user._id,
          userId: user.userId,
          fullName: user.fullName,
          email: user.email,
          role: user.role,
          status: user.status,
          isVerified: user.isVerified,
          createdAt: user.createdAt,
        },
        ...(role !== "admin" ? {
          verificationRequired: true,
          note: "User needs to verify email before full access",
        } : {}),
      });
    } catch (error) {
      console.error("Create user error:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to create user",
      });
    }
  }
);

// Get single user by ID
router.get(
  "/:id",
  authMiddleware,
  roleMiddleware(["admin", "agent", "underwriter", "claim_officer"]),
  async (req, res) => {
    try {
      let user;

      // Find user by MongoDB ID or custom userId
      if (mongoose.Types.ObjectId.isValid(req.params.id)) {
        user = await User.findById(req.params.id).select("-password");
      } else {
        user = await User.findOne({ userId: req.params.id }).select("-password");
      }

      if (!user) {
        return res.status(404).json({
          success: false,
          message: "User not found",
        });
      }

      // Authorization check: Admin can see all, agents can see their assigned customers
      const isAssignedAgent = user.relationships?.assignedAgents?.some(
        a => a.agent.toString() === req.user._id.toString()
      );

      const isAuthorized =
        req.user.role === "admin" ||
        req.user.role === "underwriter" ||
        req.user.role === "claim_officer" ||
        (req.user.role === "agent" && isAssignedAgent);

      if (!isAuthorized) {
        return res.status(403).json({
          success: false,
          message: "Not authorized to view this user",
        });
      }

      // Fetch related data
      const Policy = (await import("../models/Policy.js")).default;
      const Claim = (await import("../models/Claim.js")).default;

      const policies = await Policy.find({ customerId: user._id })
        .select("policyNumber productName status lineOfBusiness expiryDate premiumBreakdown.totalPayable")
        .sort({ createdAt: -1 })
        .limit(10);

      const claims = await Claim.find({ customerId: user._id })
        .select("claimNumber status incidentDate estimatedLoss")
        .sort({ createdAt: -1 })
        .limit(10);

      res.json({
        success: true,
        user: {
          ...user.toObject(),
          relatedData: {
            policies,
            claims,
          },
        },
      });
    } catch (error) {
      console.error("Get user error:", error);
      res.status(500).json({
        success: false,
        message: error.message || "Failed to fetch user",
      });
    }
  }
);

// Update user
router.put(
  "/:id",
  authMiddleware,
  validateUserUpdate,
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          errors: errors.array(),
        });
      }

      const {
        fullName,
        email,
        phone,
        role,
        status,
        isVerified,
        address,
        dateOfBirth,
        gender,
        preferences,
        notes,
      } = req.body;

      let user;

      // Find user by ID or userId
      if (mongoose.Types.ObjectId.isValid(req.params.id)) {
        user = await User.findById(req.params.id);
      } else {
        user = await User.findOne({ userId: req.params.id });
      }

      if (!user) {
        return res.status(404).json({
          success: false,
          message: "User not found",
        });
      }

      // Authorization check: Admin, Self, or Assigned Agent
      const isAssignedAgent = user.relationships?.assignedAgents?.some(
        a => a.agent.toString() === req.user._id.toString()
      );

      const isAuthorized =
        req.user.role === "admin" ||
        req.user._id.toString() === user._id.toString() ||
        (req.user.role === "agent" && isAssignedAgent);

      if (!isAuthorized) {
        return res.status(403).json({
          success: false,
          message: "Not authorized to update this user",
        });
      }

      // Special checks for non-admin users
      if (req.user.role !== "admin") {
        // Regular users cannot change their role or status
        if (role || status || isVerified !== undefined) {
          return res.status(403).json({
            success: false,
            message: "Not authorized to change role, status, or verification status",
          });
        }
      }

      // Track changes
      const changes = [];
      const oldValues = {};

      // Update fields if provided
      if (fullName && fullName !== user.fullName) {
        oldValues.fullName = user.fullName;
        user.fullName = fullName;
        changes.push("Full name updated");
      }

      if (email && email.toLowerCase() !== user.email.toLowerCase()) {
        // Check if new email already exists
        const existingUser = await User.findOne({
          email: email.toLowerCase(),
          _id: { $ne: user._id }
        });

        if (existingUser) {
          return res.status(409).json({
            success: false,
            message: "Email already exists",
            existingUserId: existingUser._id,
          });
        }

        oldValues.email = user.email;
        user.email = email.toLowerCase();
        user.isVerified = false; // Require re-verification for email change
        changes.push("Email updated (requires verification)");
      }

      if (phone && phone !== user.phone) {
        // Check if new phone already exists
        const existingUser = await User.findOne({
          phone,
          _id: { $ne: user._id }
        });

        if (existingUser) {
          return res.status(409).json({
            success: false,
            message: "Phone number already exists",
            existingUserId: existingUser._id,
          });
        }

        oldValues.phone = user.phone;
        user.phone = phone;
        changes.push("Phone number updated");
      }

      // Admin-only fields
      if (req.user.role === "admin") {
        if (role && role !== user.role) {
          oldValues.role = user.role;
          user.role = role;
          changes.push(`Role changed from ${oldValues.role} to ${role}`);

          // Update user ID if role changed
          if (role !== user.role) {
            user.userId = generateUserId(role);
            changes.push("User ID regenerated due to role change");
          }
        }

        if (status && status !== user.status) {
          oldValues.status = user.status;
          user.status = status;
          changes.push(`Status changed from ${oldValues.status} to ${status}`);
        }

        if (isVerified !== undefined && isVerified !== user.isVerified) {
          oldValues.isVerified = user.isVerified;
          user.isVerified = isVerified;
          changes.push(`Verification status changed to ${isVerified ? 'verified' : 'unverified'}`);
        }
      }

      // Update address if provided
      if (address) {
        oldValues.address = { ...user.address };
        user.address = {
          ...user.address,
          ...address,
        };
        changes.push("Address updated");
      }

      if (dateOfBirth) {
        const newDateOfBirth = new Date(dateOfBirth);
        if (!user.dateOfBirth || newDateOfBirth.toISOString() !== user.dateOfBirth.toISOString()) {
          oldValues.dateOfBirth = user.dateOfBirth;
          user.dateOfBirth = newDateOfBirth;
          changes.push("Date of birth updated");
        }
      }

      if (gender && gender !== user.gender) {
        oldValues.gender = user.gender;
        user.gender = gender;
        changes.push("Gender updated");
      }

      if (preferences) {
        oldValues.preferences = { ...user.preferences };
        user.preferences = {
          ...user.preferences,
          ...preferences,
        };
        changes.push("Preferences updated");
      }

      if (notes && req.user.role === "admin") {
        user.notes = notes;
        changes.push("Admin notes updated");
      }

      // Update audit trail
      user.auditTrail = user.auditTrail || [];
      user.auditTrail.push({
        action: "update",
        userId: req.user._id,
        timestamp: new Date(),
        changes,
        oldValues: Object.keys(oldValues).length > 0 ? oldValues : undefined,
        ipAddress: req.ip,
        userAgent: req.headers["user-agent"],
      });

      user.updatedAt = new Date();
      await user.save();

      // Send notification if email was changed
      if (oldValues.email) {
        // Generate new verification token
        const verificationToken = crypto.randomBytes(32).toString("hex");
        const verificationExpire = new Date(Date.now() + 24 * 60 * 60 * 1000);

        user.verificationToken = crypto
          .createHash("sha256")
          .update(verificationToken)
          .digest("hex");
        user.verificationExpire = verificationExpire;

        await user.save();

        // Send verification email
        const verificationUrl = `${process.env.FRONTEND_URL}/verify-email?token=${verificationToken}`;

        const mailOptions = {
          from: `"Tsehay Insurance" <${process.env.EMAIL_USER}>`,
          to: user.email,
          subject: "Verify Your New Email Address",
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
              <h2 style="color: #2563eb;">Email Address Changed</h2>
              <p>Dear ${user.fullName},</p>
              <p>Your email address has been changed from ${oldValues.email} to ${user.email}.</p>
              <p>Please verify your new email address by clicking the button below:</p>
              
              <div style="text-align: center; margin: 30px 0;">
                <a href="${verificationUrl}" style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">
                  Verify Email Address
                </a>
                <p style="color: #6b7280; font-size: 12px; margin-top: 10px;">
                  This link expires in 24 hours
                </p>
              </div>
              
              <p>If you didn't request this change, please contact our support team immediately.</p>
            </div>
          `,
        };

        await transporter.sendMail(mailOptions);
      }

      // Send notification for status changes
      if (oldValues.status && oldValues.status !== user.status) {
        await sendUserNotification(user, "status_changed", {
          oldStatus: oldValues.status,
          newStatus: user.status,
        });
      }

      res.json({
        success: true,
        message: "User updated successfully",
        user: {
          id: user._id,
          userId: user.userId,
          fullName: user.fullName,
          email: user.email,
          role: user.role,
          status: user.status,
          isVerified: user.isVerified,
          updatedAt: user.updatedAt,
        },
        changes,
        ...(oldValues.email ? {
          verificationRequired: true,
          note: "Email verification required due to email change",
        } : {}),
      });
    } catch (error) {
      console.error("Update user error:", error);
      res.status(500).json({
        success: false,
        message: "Failed to update user",
      });
    }
  }
);

// Upload profile image and documents
router.put(
  "/:id/upload",
  authMiddleware,
  param("id").isMongoId(),
  async (req, res, next) => {
    upload(req, res, async (err) => {
      try {
        if (err) {
          return res.status(400).json({
            success: false,
            message: err.message,
          });
        }

        const user = await User.findById(req.params.id);
        if (!user) {
          // Clean up uploaded files
          if (req.files) {
            Object.values(req.files).forEach(files => {
              files.forEach(file => {
                try {
                  fs.unlinkSync(file.path);
                } catch (unlinkError) {
                  console.error("Failed to delete file:", unlinkError);
                }
              });
            });
          }
          return res.status(404).json({
            success: false,
            message: "User not found",
          });
        }

        // Authorization check: Admin, Self, or Assigned Agent
        const isAssignedAgent = user.relationships?.assignedAgents?.some(
          a => a.agent.toString() === req.user._id.toString()
        );

        const isAuthorized =
          req.user.role === "admin" ||
          req.user._id.toString() === user._id.toString() ||
          (req.user.role === "agent" && isAssignedAgent);

        if (!isAuthorized) {
          // Clean up uploaded files
          if (req.files) {
            Object.values(req.files).forEach(files => {
              files.forEach(file => {
                try {
                  fs.unlinkSync(file.path);
                } catch (unlinkError) {
                  console.error("Failed to delete file:", unlinkError);
                }
              });
            });
          }
          return res.status(403).json({
            success: false,
            message: "Not authorized to upload files for this user",
          });
        }

        const uploadResults = {};
        const changes = [];

        // Handle profile image upload
        const profileImgFile = (req.files?.profileImage || req.files?.profilePicture)?.[0];
        if (profileImgFile) {
          const profileImage = profileImgFile;

          // Delete old profile image if exists
          if (user.profilePicture?.url && fs.existsSync(path.join(process.cwd(), user.profilePicture.url))) {
            try {
              fs.unlinkSync(path.join(process.cwd(), user.profilePicture.url));
            } catch (unlinkError) {
              console.error("Failed to delete old profile image:", unlinkError);
            }
          }

          user.profilePicture = {
            url: `/uploads/profiles/${profileImage.filename}`,
            publicId: profileImage.filename,
            uploadedAt: new Date()
          };
          changes.push("Profile image updated");

          uploadResults.profileImage = {
            url: user.profilePicture.url,
            filename: profileImage.filename,
            size: profileImage.size,
            mimetype: profileImage.mimetype,
          };
        }

        // Handle document uploads
        if (req.files && req.files.documents) {
          const uploadedDocuments = req.files.documents.map(file => ({
            name: req.body.documentNames?.[file.originalname] || file.originalname,
            fileUrl: `/uploads/users/${user._id}/${file.filename}`,
            type: file.mimetype,
            size: file.size,
            uploadDate: new Date(),
            uploadedBy: req.user._id,
            category: req.body.category || "personal",
            description: req.body.description || "",
            tags: req.body.tags ? req.body.tags.split(",") : [],
          }));

          user.documents = user.documents || [];
          user.documents.push(...uploadedDocuments);
          changes.push(`${uploadedDocuments.length} document(s) uploaded`);

          uploadResults.documents = uploadedDocuments.map(doc => ({
            name: doc.name,
            url: doc.fileUrl,
            size: doc.size,
            type: doc.type,
          }));
        }

        // Update audit trail
        user.auditTrail = user.auditTrail || [];
        user.auditTrail.push({
          action: "file_upload",
          userId: req.user._id,
          timestamp: new Date(),
          changes,
          files: Object.keys(uploadResults),
          ipAddress: req.ip,
        });

        await user.save();

        res.json({
          success: true,
          message: "Files uploaded successfully",
          uploads: uploadResults,
          changes,
        });
      } catch (error) {
        console.error("Upload files error:", error);
        // Clean up uploaded files on error
        if (req.files) {
          Object.values(req.files).forEach(files => {
            files.forEach(file => {
              try {
                fs.unlinkSync(file.path);
              } catch (unlinkError) {
                console.error("Failed to delete file:", unlinkError);
              }
            });
          });
        }
        res.status(500).json({
          success: false,
          message: "Failed to upload files",
        });
      }
    });
  }
);

// Change password
router.post(
  "/:id/change-password",
  authMiddleware,
  param("id").isMongoId(),
  validatePasswordChange,
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          errors: errors.array(),
        });
      }

      const { currentPassword, newPassword } = req.body;

      const user = await User.findById(req.params.id);
      if (!user) {
        return res.status(404).json({
          success: false,
          message: "User not found",
        });
      }

      // Authorization check
      const isAuthorized =
        req.user.role === "admin" ||
        req.user._id.toString() === user._id.toString();

      if (!isAuthorized) {
        return res.status(403).json({
          success: false,
          message: "Not authorized to change password for this user",
        });
      }

      // Verify current password (not required for admin resetting someone else's password)
      if (req.user._id.toString() === user._id.toString()) {
        const isMatch = await bcrypt.compare(currentPassword, user.password);
        if (!isMatch) {
          return res.status(401).json({
            success: false,
            message: "Current password is incorrect",
          });
        }
      }

      // Check if new password is same as old password
      const isSamePassword = await bcrypt.compare(newPassword, user.password);
      if (isSamePassword) {
        return res.status(400).json({
          success: false,
          message: "New password must be different from current password",
        });
      }

      // Hash new password
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(newPassword, salt);

      // Update password
      user.password = hashedPassword;
      user.passwordChangedAt = new Date();

      // Invalidate all refresh tokens
      user.refreshToken = null;
      user.refreshTokenExpire = null;

      // Update audit trail
      user.auditTrail = user.auditTrail || [];
      user.auditTrail.push({
        action: "password_change",
        userId: req.user._id,
        timestamp: new Date(),
        changedByAdmin: req.user.role === "admin" && req.user._id.toString() !== user._id.toString(),
        ipAddress: req.ip,
        userAgent: req.headers["user-agent"],
      });

      await user.save();

      // Send notification
      await sendUserNotification(user, "password_changed", {
        changedBy: req.user._id.toString() === user._id.toString() ? "self" : "admin",
        changedByName: req.user.fullName,
      });

      res.json({
        success: true,
        message: "Password changed successfully",
        note: req.user._id.toString() === user._id.toString()
          ? "You will need to login again with your new password"
          : "User will need to login with new password",
      });
    } catch (error) {
      console.error("Change password error:", error);
      res.status(500).json({
        success: false,
        message: "Failed to change password",
      });
    }
  }
);

// Admin: Delete user
router.delete(
  "/:id",
  authMiddleware,
  roleMiddleware(["admin"]),
  param("id").isMongoId(),
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          errors: errors.array(),
        });
      }

      const { reason, force, transferDataTo } = req.body;

      const user = await User.findById(req.params.id);
      if (!user) {
        return res.status(404).json({
          success: false,
          message: "User not found",
        });
      }

      // Prevent deleting own account
      if (req.user._id.toString() === user._id.toString()) {
        return res.status(400).json({
          success: false,
          message: "Cannot delete your own account",
        });
      }

      // Check if user has active data
      if (!force) {
        const [activePolicies, activeClaims, pendingPayments] = await Promise.all([
          Policy.countDocuments({
            customerId: user._id,
            status: { $in: ["active", "pending"] }
          }),
          Claim.countDocuments({
            customerId: user._id,
            status: { $in: ["submitted", "under_review", "pending_documents"] }
          }),
          Payment.countDocuments({
            customerId: user._id,
            status: "pending"
          }),
        ]);

        if (activePolicies > 0 || activeClaims > 0 || pendingPayments > 0) {
          return res.status(400).json({
            success: false,
            message: "Cannot delete user with active data",
            details: {
              activePolicies,
              activeClaims,
              pendingPayments,
            },
            suggestion: "Consider deactivating the user instead, or use force delete with data transfer",
          });
        }
      }

      // Handle data transfer if specified
      if (transferDataTo) {
        const transferUser = await User.findById(transferDataTo);
        if (!transferUser) {
          return res.status(404).json({
            success: false,
            message: "Transfer user not found",
          });
        }

        // Transfer policies
        await Policy.updateMany(
          { customerId: user._id },
          { customerId: transferUser._id }
        );

        // Transfer claims
        await Claim.updateMany(
          { customerId: user._id },
          { customerId: transferUser._id }
        );

        // Transfer payments
        await Payment.updateMany(
          { customerId: user._id },
          { customerId: transferUser._id }
        );

        // Update audit trail for transferred data
        user.auditTrail = user.auditTrail || [];
        user.auditTrail.push({
          action: "data_transfer",
          userId: req.user._id,
          timestamp: new Date(),
          transferTo: transferUser._id,
          transferToName: transferUser.fullName,
          transferredCollections: ["policies", "claims", "payments"],
        });
      }

      // Soft delete - mark as deleted
      user.status = "deleted";
      user.deletedAt = new Date();
      user.deletedBy = req.user._id;
      user.deletionReason = reason || "Administrative deletion";

      // Clear sensitive data
      user.email = `deleted_${user._id}_${user.email}`;
      user.phone = null;
      user.password = "deleted";
      user.refreshToken = null;
      user.resetPasswordToken = null;
      user.resetPasswordExpire = null;
      user.verificationToken = null;
      user.verificationExpire = null;

      // Update audit trail
      user.auditTrail = user.auditTrail || [];
      user.auditTrail.push({
        action: "delete",
        userId: req.user._id,
        timestamp: new Date(),
        reason: reason || "Administrative deletion",
        force: force || false,
        transferDataTo,
        ipAddress: req.ip,
        userAgent: req.headers["user-agent"],
      });

      await user.save();

      // Delete agent profile if exists
      if (user.role === "agent") {
        await Agent.findOneAndDelete({ userId: user._id });
      }

      // Delete uploaded files
      const userUploadDir = `uploads/users/${user._id}`;
      if (fs.existsSync(userUploadDir)) {
        fs.rmSync(userUploadDir, { recursive: true, force: true });
      }

      // Send notification
      await sendUserNotification(user, "deleted", {
        reason: reason || "Administrative deletion",
        deletedBy: req.user.fullName,
      });

      res.json({
        success: true,
        message: "User deleted successfully",
        deletion: {
          userId: user.userId,
          fullName: user.fullName,
          deletedAt: user.deletedAt,
          deletionReason: user.deletionReason,
          dataTransferred: !!transferDataTo,
          transferTo: transferDataTo || null,
        },
        note: force ? "User was force deleted with active data" : "User was safely deleted",
      });
    } catch (error) {
      console.error("Delete user error:", error);
      res.status(500).json({
        success: false,
        message: "Failed to delete user",
      });
    }
  }
);

// Admin: Deactivate/Reactivate user
router.post(
  "/:id/toggle-status",
  authMiddleware,
  roleMiddleware(["admin"]),
  param("id").isMongoId(),
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          errors: errors.array(),
        });
      }

      const { reason } = req.body;

      const user = await User.findById(req.params.id);
      if (!user) {
        return res.status(404).json({
          success: false,
          message: "User not found",
        });
      }

      // Prevent toggling own account
      if (req.user._id.toString() === user._id.toString()) {
        return res.status(400).json({
          success: false,
          message: "Cannot change status of your own account",
        });
      }

      const oldStatus = user.status;
      const newStatus = oldStatus === "active" ? "inactive" : "active";
      const action = oldStatus === "active" ? "deactivated" : "reactivated";

      user.status = newStatus;

      // Update audit trail
      user.auditTrail = user.auditTrail || [];
      user.auditTrail.push({
        action: "status_change",
        userId: req.user._id,
        timestamp: new Date(),
        oldStatus,
        newStatus,
        reason: reason || `Administrative ${action}`,
        ipAddress: req.ip,
      });

      await user.save();

      // Send notification
      await sendUserNotification(user, "status_changed", {
        oldStatus,
        newStatus,
        reason: reason || `Administrative ${action}`,
        changedBy: req.user.fullName,
      });

      res.json({
        success: true,
        message: `User ${action} successfully`,
        statusChange: {
          userId: user.userId,
          fullName: user.fullName,
          oldStatus,
          newStatus,
          action,
          reason: reason || `Administrative ${action}`,
          changedBy: req.user.fullName,
        },
      });
    } catch (error) {
      console.error("Toggle user status error:", error);
      res.status(500).json({
        success: false,
        message: "Failed to change user status",
      });
    }
  }
);

// Admin: Verify user
router.post(
  "/:id/verify",
  authMiddleware,
  roleMiddleware(["admin"]),
  param("id").isMongoId(),
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          errors: errors.array(),
        });
      }

      const user = await User.findById(req.params.id);
      if (!user) {
        return res.status(404).json({
          success: false,
          message: "User not found",
        });
      }

      if (user.isVerified) {
        return res.status(400).json({
          success: false,
          message: "User is already verified",
        });
      }

      user.isVerified = true;
      user.status = "active";
      user.verificationToken = null;
      user.verificationExpire = null;
      user.verifiedAt = new Date();
      user.verifiedBy = req.user._id;

      // Update audit trail
      user.auditTrail = user.auditTrail || [];
      user.auditTrail.push({
        action: "verify",
        userId: req.user._id,
        timestamp: new Date(),
        verifiedBy: req.user.fullName,
        ipAddress: req.ip,
      });

      await user.save();

      // Send notification
      await sendUserNotification(user, "verified", {
        verifiedBy: req.user.fullName,
      });

      res.json({
        success: true,
        message: "User verified successfully",
        verification: {
          userId: user.userId,
          fullName: user.fullName,
          email: user.email,
          verifiedAt: user.verifiedAt,
          verifiedBy: req.user.fullName,
        },
      });
    } catch (error) {
      console.error("Verify user error:", error);
      res.status(500).json({
        success: false,
        message: "Failed to verify user",
      });
    }
  }
);

// Get user statistics
router.get(
  "/:id/statistics",
  authMiddleware,
  param("id").isMongoId(),
  async (req, res) => {
    try {
      const user = await User.findById(req.params.id);
      if (!user) {
        return res.status(404).json({
          success: false,
          message: "User not found",
        });
      }

      // Authorization check
      const isAuthorized =
        req.user.role === "admin" ||
        req.user._id.toString() === user._id.toString();

      if (!isAuthorized) {
        return res.status(403).json({
          success: false,
          message: "Not authorized to view statistics for this user",
        });
      }

      const now = new Date();
      const thirtyDaysAgo = new Date(now.setDate(now.getDate() - 30));

      // Get user activity statistics
      const activityStats = await Promise.all([
        // Policies created in last 30 days
        Policy.countDocuments({
          customerId: user._id,
          createdAt: { $gte: thirtyDaysAgo }
        }),
        // Claims submitted in last 30 days
        Claim.countDocuments({
          customerId: user._id,
          createdAt: { $gte: thirtyDaysAgo }
        }),
        // Payments made in last 30 days
        Payment.countDocuments({
          customerId: user._id,
          status: "completed",
          transactionDate: { $gte: thirtyDaysAgo }
        }),
        // Total premium paid
        Payment.aggregate([
          {
            $match: {
              customerId: user._id,
              paymentType: "premium",
              status: "completed"
            }
          },
          { $group: { _id: null, total: { $sum: "$amount" } } }
        ]),
        // Total claims approved amount
        Claim.aggregate([
          {
            $match: {
              customerId: user._id,
              status: "approved"
            }
          },
          { $group: { _id: null, total: { $sum: "$approvedAmount" } } }
        ]),
      ]);

      // Get policy statistics by status
      const policyStats = await Policy.aggregate([
        { $match: { customerId: user._id } },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
            totalPremium: { $sum: "$premiumAmount" },
            totalCoverage: { $sum: "$sumInsured" }
          }
        },
        { $sort: { count: -1 } }
      ]);

      // Get claim statistics by status
      const claimStats = await Claim.aggregate([
        { $match: { customerId: user._id } },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
            totalAmount: { $sum: "$estimatedLoss" },
            totalApproved: { $sum: "$approvedAmount" }
          }
        },
        { $sort: { count: -1 } }
      ]);

      // Calculate user metrics
      const createdAt = new Date(user.createdAt);
      const daysSinceJoin = Math.floor((new Date() - createdAt) / (1000 * 60 * 60 * 24));

      let lastActivityDays = null;
      if (user.lastLogin) {
        const lastLogin = new Date(user.lastLogin);
        lastActivityDays = Math.floor((new Date() - lastLogin) / (1000 * 60 * 60 * 24));
      }

      // Calculate activity score (based on last 30 days)
      const recentActivityScore = (
        (activityStats[0] * 3) + // Policies: weight 3
        (activityStats[1] * 2) + // Claims: weight 2
        (activityStats[2] * 1)   // Payments: weight 1
      ) / 10; // Normalize to 0-10 scale

      res.json({
        success: true,
        statistics: {
          overview: {
            accountAge: `${Math.floor(daysSinceJoin / 30)} months ${daysSinceJoin % 30} days`,
            lastActivity: lastActivityDays !== null ? `${lastActivityDays} days ago` : "Never",
            activityScore: Math.min(10, Math.max(0, recentActivityScore)).toFixed(1),
            isActive: lastActivityDays !== null && lastActivityDays <= 7,
          },
          recentActivity: {
            policiesCreated: activityStats[0],
            claimsSubmitted: activityStats[1],
            paymentsMade: activityStats[2],
            totalPremiumPaid: activityStats[3][0]?.total || 0,
            totalClaimsPaid: activityStats[4][0]?.total || 0,
          },
          policies: {
            byStatus: policyStats.reduce((acc, stat) => {
              acc[stat._id] = {
                count: stat.count,
                totalPremium: stat.totalPremium,
                totalCoverage: stat.totalCoverage,
              };
              return acc;
            }, {}),
            total: policyStats.reduce((sum, stat) => sum + stat.count, 0),
            totalPremium: policyStats.reduce((sum, stat) => sum + stat.totalPremium, 0),
            totalCoverage: policyStats.reduce((sum, stat) => sum + stat.totalCoverage, 0),
          },
          claims: {
            byStatus: claimStats.reduce((acc, stat) => {
              acc[stat._id] = {
                count: stat.count,
                totalAmount: stat.totalAmount,
                totalApproved: stat.totalApproved,
              };
              return acc;
            }, {}),
            total: claimStats.reduce((sum, stat) => sum + stat.count, 0),
            totalAmount: claimStats.reduce((sum, stat) => sum + stat.totalAmount, 0),
            totalApproved: claimStats.reduce((sum, stat) => sum + stat.totalApproved, 0),
            approvalRate: claimStats.reduce((sum, stat) => stat._id === "approved" ? sum + stat.count : sum, 0) /
              claimStats.reduce((sum, stat) => sum + stat.count, 0) * 100 || 0,
          },
          financial: {
            totalSpent: activityStats[3][0]?.total || 0,
            totalReceived: activityStats[4][0]?.total || 0,
            netAmount: (activityStats[4][0]?.total || 0) - (activityStats[3][0]?.total || 0),
            averagePremium: activityStats[3][0]?.total / activityStats[0] || 0,
            averageClaim: activityStats[4][0]?.total / activityStats[1] || 0,
          },
        },
      });
    } catch (error) {
      console.error("Get user statistics error:", error);
      res.status(500).json({
        success: false,
        message: "Failed to retrieve user statistics",
      });
    }
  }
);

// Admin: Generate user report
router.get(
  "/reports/export",
  authMiddleware,
  roleMiddleware(["admin"]),
  validateUserQuery,
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({
          success: false,
          errors: errors.array()
        });
      }

      const { format = "excel" } = req.query;

      // Build query from filters
      const query = {};

      // Apply filters from query params
      if (req.query.role) query.role = req.query.role;
      if (req.query.status) query.status = req.query.status;
      if (req.query.isVerified) query.isVerified = req.query.isVerified === "true";
      if (req.query.gender) query.gender = req.query.gender;
      if (req.query.createdStart || req.query.createdEnd) {
        query.createdAt = {};
        if (req.query.createdStart) query.createdAt.$gte = new Date(req.query.createdStart);
        if (req.query.createdEnd) query.createdAt.$lte = new Date(req.query.createdEnd);
      }

      const users = await User.find(query)
        .select("-password -refreshToken -resetPasswordToken -resetPasswordExpire -verificationToken -verificationExpire")
        .sort({ createdAt: -1 });

      const report = await generateUserReport(users, format);

      if (format === "pdf") {
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="${report.filename}"`);
        res.setHeader("Content-Length", report.size);

        const fileStream = fs.createReadStream(path.join(process.cwd(), report.filepath));
        fileStream.pipe(res);

        // Clean up file after sending
        fileStream.on("end", () => {
          try {
            fs.unlinkSync(path.join(process.cwd(), report.filepath));
          } catch (error) {
            console.error("Failed to delete report file:", error);
          }
        });
      } else {
        res.setHeader(
          "Content-Type",
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        );
        res.setHeader(
          "Content-Disposition",
          `attachment; filename="${report.filename}"`
        );
        res.setHeader("Content-Length", report.size);

        const fileStream = fs.createReadStream(path.join(process.cwd(), report.filepath));
        fileStream.pipe(res);

        // Clean up file after sending
        fileStream.on("end", () => {
          try {
            fs.unlinkSync(path.join(process.cwd(), report.filepath));
          } catch (error) {
            console.error("Failed to delete report file:", error);
          }
        });
      }
    } catch (error) {
      console.error("Export users error:", error);
      res.status(500).json({
        success: false,
        message: "Failed to export users report",
      });
    }
  }
);

// Admin: User dashboard statistics
router.get(
  "/dashboard/stats",
  authMiddleware,
  roleMiddleware(["admin"]),
  async (req, res) => {
    try {
      const { period = "month" } = req.query;

      let startDate, endDate;
      const now = new Date();

      switch (period) {
        case "today":
          startDate = new Date(now.setHours(0, 0, 0, 0));
          endDate = new Date(now.setHours(23, 59, 59, 999));
          break;
        case "week":
          startDate = new Date(now.setDate(now.getDate() - 7));
          endDate = new Date();
          break;
        case "month":
          startDate = new Date(now.getFullYear(), now.getMonth(), 1);
          endDate = new Date();
          break;
        case "quarter":
          const quarter = Math.floor(now.getMonth() / 3);
          startDate = new Date(now.getFullYear(), quarter * 3, 1);
          endDate = new Date();
          break;
        case "year":
          startDate = new Date(now.getFullYear(), 0, 1);
          endDate = new Date();
          break;
        default:
          startDate = new Date(now.setDate(now.getDate() - 30));
          endDate = new Date();
      }

      // Get overview statistics
      const overviewStats = await User.aggregate([
        {
          $facet: {
            total: [
              { $group: { _id: null, count: { $sum: 1 } } },
            ],
            active: [
              { $match: { status: "active" } },
              { $group: { _id: null, count: { $sum: 1 } } },
            ],
            verified: [
              { $match: { isVerified: true } },
              { $group: { _id: null, count: { $sum: 1 } } },
            ],
            recent: [
              { $match: { createdAt: { $gte: startDate, $lte: endDate } } },
              { $group: { _id: null, count: { $sum: 1 } } },
            ],
            byRole: [
              { $group: { _id: "$role", count: { $sum: 1 } } },
            ],
            byStatus: [
              { $group: { _id: "$status", count: { $sum: 1 } } },
            ],
          },
        },
      ]);

      // Get registration trend
      const registrationTrend = await User.aggregate([
        { $match: { createdAt: { $gte: startDate, $lte: endDate } } },
        {
          $group: {
            _id: {
              year: { $year: "$createdAt" },
              month: { $month: "$createdAt" },
              day: { $day: "$createdAt" },
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { "_id.year": 1, "_id.month": 1, "_id.day": 1 } },
      ]);

      // Get user activity
      const userActivity = await User.aggregate([
        { $match: { lastLogin: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } } },
        {
          $group: {
            _id: {
              $dateToString: { format: "%Y-%m-%d", date: "$lastLogin" },
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
        { $limit: 7 },
      ]);

      // Get top users by activity
      const topActiveUsers = await Policy.aggregate([
        { $match: { createdAt: { $gte: startDate, $lte: endDate } } },
        {
          $group: {
            _id: "$customerId",
            policyCount: { $sum: 1 },
            totalPremium: { $sum: "$premiumAmount" },
          },
        },
        { $sort: { policyCount: -1 } },
        { $limit: 10 },
      ]);

      // Populate user details for top active users
      const populatedTopUsers = await Promise.all(
        topActiveUsers.map(async (user) => {
          const userData = await User.findById(user._id)
            .select("fullName email role status");
          return {
            ...user,
            user: userData,
          };
        })
      );

      // Calculate growth rate
      const previousStartDate = new Date(startDate);
      const previousEndDate = new Date(endDate);

      if (period === "month") {
        previousStartDate.setMonth(previousStartDate.getMonth() - 1);
        previousEndDate.setMonth(previousEndDate.getMonth() - 1);
      } else if (period === "week") {
        previousStartDate.setDate(previousStartDate.getDate() - 7);
        previousEndDate.setDate(previousEndDate.getDate() - 7);
      }

      const previousStats = await User.countDocuments({
        createdAt: { $gte: previousStartDate, $lte: previousEndDate },
      });

      const currentNewUsers = overviewStats[0]?.recent[0]?.count || 0;
      const growthRate = previousStats > 0
        ? ((currentNewUsers - previousStats) / previousStats) * 100
        : 100;

      // Prepare response
      const totalUsers = overviewStats[0]?.total[0]?.count || 0;
      const activeUsers = overviewStats[0]?.active[0]?.count || 0;
      const verifiedUsers = overviewStats[0]?.verified[0]?.count || 0;
      const newUsers = currentNewUsers;

      res.json({
        success: true,
        period: {
          start: startDate,
          end: endDate,
          name: period,
        },
        overview: {
          totalUsers,
          activeUsers,
          verifiedUsers,
          newUsers,
          activeRate: totalUsers > 0 ? (activeUsers / totalUsers) * 100 : 0,
          verifiedRate: totalUsers > 0 ? (verifiedUsers / totalUsers) * 100 : 0,
          growthRate,
        },
        distribution: {
          byRole: overviewStats[0]?.byRole.reduce((acc, item) => {
            acc[item._id] = item.count;
            return acc;
          }, {}),
          byStatus: overviewStats[0]?.byStatus.reduce((acc, item) => {
            acc[item._id] = item.count;
            return acc;
          }, {}),
        },
        trends: {
          registration: registrationTrend.map(rt => ({
            date: new Date(rt._id.year, rt._id.month - 1, rt._id.day),
            count: rt.count,
          })),
          activity: userActivity.map(ua => ({
            date: ua._id,
            count: ua.count,
          })),
        },
        topActiveUsers: populatedTopUsers,
        alerts: totalUsers === 0 ? [
          {
            type: "info",
            message: "No users found in the system",
            action: "/users/create",
          },
        ] : [],
      });
    } catch (error) {
      console.error("User dashboard stats error:", error);
      res.status(500).json({
        success: false,
        message: "Failed to retrieve user dashboard statistics",
      });
    }
  }
);

// Bulk user operations
router.post(
  "/bulk",
  authMiddleware,
  roleMiddleware(["admin"]),
  async (req, res) => {
    try {
      const { action, userIds, data } = req.body;

      if (!action || !userIds || !Array.isArray(userIds)) {
        return res.status(400).json({
          success: false,
          message: "Action and user IDs array are required",
        });
      }

      if (!["activate", "deactivate", "verify", "delete", "update_role"].includes(action)) {
        return res.status(400).json({
          success: false,
          message: "Invalid bulk action",
        });
      }

      // Validate user IDs
      const validUserIds = userIds.filter(id => mongoose.Types.ObjectId.isValid(id));
      if (validUserIds.length === 0) {
        return res.status(400).json({
          success: false,
          message: "No valid user IDs provided",
        });
      }

      const results = [];
      let successCount = 0;
      let failureCount = 0;

      for (const userId of validUserIds) {
        try {
          const user = await User.findById(userId);
          if (!user) {
            throw new Error("User not found");
          }

          switch (action) {
            case "activate":
              user.status = "active";
              results.push({
                userId: user._id,
                status: "success",
                message: "User activated",
              });
              break;

            case "deactivate":
              user.status = "inactive";
              results.push({
                userId: user._id,
                status: "success",
                message: "User deactivated",
              });
              break;

            case "verify":
              user.isVerified = true;
              user.status = "active";
              results.push({
                userId: user._id,
                status: "success",
                message: "User verified",
              });
              break;

            case "delete":
              // Soft delete
              user.status = "deleted";
              user.deletedAt = new Date();
              user.deletedBy = req.user._id;
              results.push({
                userId: user._id,
                status: "success",
                message: "User marked as deleted",
              });
              break;

            case "update_role":
              if (!data || !data.role) {
                throw new Error("Role is required for update_role action");
              }
              user.role = data.role;
              results.push({
                userId: user._id,
                status: "success",
                message: `Role updated to ${data.role}`,
              });
              break;
          }

          // Update audit trail
          user.auditTrail = user.auditTrail || [];
          user.auditTrail.push({
            action: `bulk_${action}`,
            userId: req.user._id,
            timestamp: new Date(),
            bulkOperation: true,
            ipAddress: req.ip,
          });

          await user.save();
          successCount++;
        } catch (error) {
          failureCount++;
          results.push({
            userId,
            status: "failed",
            message: error.message,
          });
        }
      }

      res.json({
        success: true,
        message: `Bulk ${action} completed`,
        summary: {
          total: userIds.length,
          success: successCount,
          failure: failureCount,
          successRate: ((successCount / userIds.length) * 100).toFixed(1) + "%",
        },
        results,
      });
    } catch (error) {
      console.error("Bulk user operations error:", error);
      res.status(500).json({
        success: false,
        message: "Failed to process bulk operation",
      });
    }
  }
);

// Search users
router.get(
  "/search/:query",
  authMiddleware,
  roleMiddleware(["admin", "agent"]),
  async (req, res) => {
    try {
      const { query } = req.params;
      const { limit = 10 } = req.query;

      if (!query || query.trim().length < 2) {
        return res.status(400).json({
          success: false,
          message: "Search query must be at least 2 characters",
        });
      }

      const searchQuery = {
        $or: [
          { fullName: { $regex: query, $options: "i" } },
          { email: { $regex: query, $options: "i" } },
          { phone: { $regex: query, $options: "i" } },
          { userId: { $regex: query, $options: "i" } },
        ],
        status: { $ne: "deleted" }, // Exclude deleted users
      };

      // Role-based filtering
      if (req.user.role === "agent") {
        // Agents can only search for customers
        searchQuery.role = "customer";
      }

      const users = await User.find(searchQuery)
        .select("_id userId fullName email phone role status isVerified profileImage")
        .limit(parseInt(limit))
        .lean();

      res.json({
        success: true,
        count: users.length,
        users: users.map(user => ({
          id: user._id,
          userId: user.userId,
          fullName: user.fullName,
          email: user.email,
          phone: user.phone,
          role: user.role,
          status: user.status,
          isVerified: user.isVerified,
          profileImage: user.profileImage,
        })),
      });
    } catch (error) {
      console.error("Search users error:", error);
      res.status(500).json({
        success: false,
        message: "Failed to search users",
      });
    }
  }
);


// Add Payment Method
router.post(
  "/:id/payment-methods",
  authMiddleware,
  [
    body("type").isIn(["telebirr", "bank_transfer", "credit_card"]).withMessage("Invalid payment type"),
    body("provider").notEmpty().withMessage("Provider is required"),
    body("accountNumber").notEmpty().withMessage("Account number is required")
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

      const user = await User.findById(req.params.id);
      if (!user) return res.status(404).json({ message: "User not found" });

      if (user._id.toString() !== req.user._id.toString()) {
        return res.status(403).json({ message: "Not authorized" });
      }

      const newMethod = {
        type: req.body.type,
        provider: req.body.provider,
        accountNumber: req.body.accountNumber,
        expiryDate: req.body.expiryDate,
        isDefault: user.paymentMethods.length === 0 // Make default if it's the first one
      };

      user.paymentMethods.push(newMethod);
      await user.save();

      res.status(201).json({ success: true, paymentMethods: user.paymentMethods });
    } catch (error) {
      res.status(500).json({ message: "Failed to add payment method", error: error.message });
    }
  }
);

// Delete Payment Method
router.delete("/:id/payment-methods/:methodId", authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: "User not found" });

    if (user._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Not authorized" });
    }

    user.paymentMethods = user.paymentMethods.filter(
      (method) => method._id.toString() !== req.params.methodId
    );

    await user.save();
    res.json({ success: true, paymentMethods: user.paymentMethods });
  } catch (error) {
    res.status(500).json({ message: "Failed to remove payment method", error: error.message });
  }
});

export default router;
