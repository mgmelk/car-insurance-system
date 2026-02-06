import nodemailer from "nodemailer";
import twilio from "twilio";
import crypto from "crypto";

// Configure email transporter
// Using explicit host/port for better reliability with Gmail
const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASSWORD,
    },
});

// Configure Twilio client
const twilioClient = process.env.TWILIO_SID ? twilio(process.env.TWILIO_SID, process.env.TWILIO_AUTH_TOKEN) : null;

/**
 * Generate a random 6-digit OTP
 */
export const generateOTP = () => {
    return Math.floor(100000 + Math.random() * 900000).toString();
};

/**
 * Send OTP via Email
 */
export const sendEmailOTP = async (email, otp, fullName) => {
    try {
        console.log(`[EmailService] Attempting to send OTP to ${email}`);

        if (!process.env.EMAIL_USER || !process.env.EMAIL_PASSWORD) {
            throw new Error("Email credentials missing in .env");
        }

        const mailOptions = {
            from: `"Tsehay Insurance" <${process.env.EMAIL_USER}>`,
            to: email,
            subject: "Verify Your Email - Tsehay Insurance",
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 12px; padding: 24px;">
                    <h2 style="color: #2563eb; text-align: center;">Email Verification</h2>
                    <p>Dear ${fullName},</p>
                    <p>Thank you for registering with Tsehay Insurance. Please use the following One-Time Password (OTP) to verify your email address:</p>
                    <div style="background-color: #f8fafc; border-radius: 8px; padding: 16px; text-align: center; margin: 24px 0;">
                        <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #1e40af;">${otp}</span>
                    </div>
                    <p style="color: #6b7280; font-size: 14px;">This OTP is valid for 10 minutes. If you did not request this, please ignore this email.</p>
                    <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;">
                    <p style="text-align: center; color: #9ca3af; font-size: 12px;">&copy; ${new Date().getFullYear()} Tsehay Insurance S.C. All rights reserved.</p>
                </div>
            `,
        };

        const info = await transporter.sendMail(mailOptions);
        console.log(`[EmailService] OTP sent successfully: ${info.messageId}`);
        return info;
    } catch (error) {
        console.error(`[EmailService] Failed to send OTP to ${email}:`, error);
        throw error;
    }
};

/**
 * Send OTP via SMS
 */
export const sendSMSOTP = async (phone, otp) => {
    try {
        console.log(`[SMSService] Attempting to send OTP to ${phone}`);

        if (!twilioClient) {
            console.warn("[SMSService] Twilio client not configured. Skipping SMS OTP.");
            return null;
        }

        const message = await twilioClient.messages.create({
            body: `Your Tsehay Insurance verification code is: ${otp}. Valid for 10 minutes.`,
            from: process.env.TWILIO_PHONE_NUMBER,
            to: phone,
        });

        console.log(`[SMSService] SMS sent successfully: ${message.sid}`);
        return message;
    } catch (error) {
        console.error(`[SMSService] Failed to send SMS to ${phone}:`, error);
        throw error;
    }
};
