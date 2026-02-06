import nodemailer from 'nodemailer';
import dotenv from 'dotenv';

dotenv.config();

class EmailService {
    constructor() {
        this.transporter = nodemailer.createTransport({
            service: 'gmail',
            auth: {
                user: process.env.EMAIL_USER,
                pass: process.env.EMAIL_PASSWORD
            }
        });
    }

    async sendEmail(to, subject, html) {
        try {
            const mailOptions = {
                from: `"Tsehay Insurance" <${process.env.EMAIL_USER}>`,
                to,
                subject,
                html
            };

            const info = await this.transporter.sendMail(mailOptions);
            console.log(`Email sent: ${info.messageId}`);
            return info;
        } catch (error) {
            console.error('Error sending email:', error);
            throw error;
        }
    }

    async sendWelcomeEmail(to) {
        const subject = 'Welcome to Tsehay Insurance Newsletter!';
        const html = `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                <h1 style="color: #ea580c;">Welcome to Tsehay Insurance!</h1>
                <p>Thank you for subscribing to our newsletter. We're excited to keep you updated with the latest news, insurance tips, and exclusive offers.</p>
                <p>Stay tuned!</p>
                <br>
                <p style="font-size: 12px; color: #666;">
                    If you didn't subscribe, you can <a href="#">unsubscribe here</a>.
                </p>
                <hr>
                <p style="font-size: 12px; color: #999;">
                    © 2026 Tsehay Insurance S.C. All rights reserved.
                </p>
            </div>
        `;
        return this.sendEmail(to, subject, html);
    }

    async sendNewsletter(recipients, subject, content) {
        // Warning: For large lists, sending one by one like this is slow. 
        // Better to use BCC or a bulk email service. 
        // For this implementation, we'll send individually to personalize if needed later
        // or just loop. To avoid exposing all emails in "To", loop is safer or BCC.

        // Let's use loop for simplicity and safety against exposing emails
        const results = {
            success: 0,
            failed: 0,
            errors: []
        };

        for (const recipient of recipients) {
            try {
                const html = `
                    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                        <div style="background-color: #ea580c; padding: 20px; text-align: center;">
                            <h2 style="color: white; margin: 0;">Tsehay Insurance Newsletter</h2>
                        </div>
                        <div style="padding: 20px; background-color: #fff; border: 1px solid #ddd;">
                            <h3 style="color: #333;">${subject}</h3>
                            <div style="line-height: 1.6; color: #555;">
                                ${content.replace(/\n/g, '<br>')}
                            </div>
                        </div>
                        <div style="padding: 20px; text-align: center; font-size: 12px; color: #999;">
                            <p>You received this email because you are subscribed to Tsehay Insurance updates.</p>
                            <a href="#" style="color: #ea580c;">Unsubscribe</a>
                        </div>
                    </div>
                `;

                await this.sendEmail(recipient, subject, html);
                results.success++;
            } catch (error) {
                console.error(`Failed to send to ${recipient}:`, error.message);
                results.failed++;
                results.errors.push({ email: recipient, error: error.message });
            }
        }

        return results;
    }
}

export default new EmailService();
