import express from "express";
import NewsletterSubscriber from "../models/NewsletterSubscriber.js";
import { authMiddleware, roleMiddleware } from "../middleware/auth.js";
import EmailService from "../services/EmailService.js";

const router = express.Router();

// Public route - Subscribe to newsletter
router.post("/subscribe", async (req, res) => {
    try {
        const { email, source = 'homepage' } = req.body;

        if (!email) {
            return res.status(400).json({ message: "Email is required" });
        }

        // Check if already subscribed
        let subscriber = await NewsletterSubscriber.findOne({ email });

        if (subscriber) {
            if (subscriber.status === 'unsubscribed') {
                // Resubscribe
                await subscriber.resubscribe();

                // Send welcome email (async, don't wait)
                EmailService.sendWelcomeEmail(email).catch(console.error);

                return res.json({
                    success: true,
                    message: "Welcome back! You've been resubscribed to our newsletter."
                });
            }
            return res.json({
                success: true,
                message: "You're already subscribed to our newsletter!"
            });
        }

        // Create new subscriber
        subscriber = new NewsletterSubscriber({
            email,
            source,
            ipAddress: req.ip || req.connection.remoteAddress,
            userAgent: req.headers['user-agent']
        });

        await subscriber.save();

        // Send welcome email (async, don't wait)
        EmailService.sendWelcomeEmail(email).catch(console.error);

        res.status(201).json({
            success: true,
            message: "Thank you for subscribing! Check your email for confirmation."
        });
    } catch (error) {
        console.error("Newsletter subscription error:", error);
        res.status(500).json({
            message: "Failed to subscribe. Please try again later.",
            error: error.message
        });
    }
});

// Public route - Unsubscribe
router.get("/unsubscribe/:token", async (req, res) => {
    try {
        const subscriber = await NewsletterSubscriber.findOne({
            unsubscribeToken: req.params.token
        });

        if (!subscriber) {
            return res.status(404).json({ message: "Subscriber not found" });
        }

        await subscriber.unsubscribe();

        res.json({
            success: true,
            message: "You've been unsubscribed successfully. We're sorry to see you go!"
        });
    } catch (error) {
        res.status(500).json({ message: "Failed to unsubscribe", error: error.message });
    }
});

// Admin routes - Require authentication
router.use(authMiddleware, roleMiddleware(['admin']));

// Get all subscribers with filtering and pagination
router.get("/subscribers", async (req, res) => {
    try {
        const {
            status = 'all',
            page = 1,
            limit = 50,
            search = '',
            sortBy = 'subscribedAt',
            sortOrder = 'desc'
        } = req.query;

        const query = {};

        if (status !== 'all') {
            query.status = status;
        }

        if (search) {
            query.email = { $regex: search, $options: 'i' };
        }

        const sort = { [sortBy]: sortOrder === 'desc' ? -1 : 1 };

        const subscribers = await NewsletterSubscriber.find(query)
            .sort(sort)
            .skip((page - 1) * limit)
            .limit(parseInt(limit))
            .populate('userId', 'fullName email');

        const total = await NewsletterSubscriber.countDocuments(query);
        const stats = await NewsletterSubscriber.getSubscriberStats();

        res.json({
            success: true,
            subscribers,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total,
                pages: Math.ceil(total / limit)
            },
            stats
        });
    } catch (error) {
        res.status(500).json({ message: "Failed to fetch subscribers", error: error.message });
    }
});

// Get subscriber statistics
router.get("/stats", async (req, res) => {
    try {
        const stats = await NewsletterSubscriber.getSubscriberStats();

        // Get growth data (last 30 days)
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        const recentSubscribers = await NewsletterSubscriber.countDocuments({
            subscribedAt: { $gte: thirtyDaysAgo },
            status: 'active'
        });

        res.json({
            success: true,
            stats: {
                ...stats,
                recentSubscribers,
                engagementRate: stats.active > 0
                    ? ((stats.active / stats.total) * 100).toFixed(2)
                    : 0
            }
        });
    } catch (error) {
        res.status(500).json({ message: "Failed to fetch stats", error: error.message });
    }
});

// Send bulk email to subscribers
router.post("/send-email", async (req, res) => {
    try {
        const { subject, content, targetStatus = 'active' } = req.body;

        if (!subject || !content) {
            return res.status(400).json({
                message: "Subject and content are required"
            });
        }

        // Get active subscribers
        const subscribers = await NewsletterSubscriber.find({ status: targetStatus });

        if (subscribers.length === 0) {
            return res.json({
                success: true,
                message: "No subscribers to send to",
                sent: 0
            });
        }

        // Send emails
        const recipients = subscribers.map(s => s.email);
        const result = await EmailService.sendNewsletter(recipients, subject, content);

        // Update stats
        const updatePromises = subscribers.map(subscriber =>
            NewsletterSubscriber.findByIdAndUpdate(subscriber._id, {
                $inc: { emailsSent: 1 },
                lastEmailSentAt: new Date()
            })
        );

        await Promise.all(updatePromises);

        // Log the email campaign
        console.log(`📧 Newsletter processing complete. Success: ${result.success}, Failed: ${result.failed}`);

        res.json({
            success: true,
            message: `Newsletter sent successfully to ${result.success} subscribers`,
            sent: result.success,
            failed: result.failed,
            subject
        });
    } catch (error) {
        console.error("Failed to send newsletter:", error);
        res.status(500).json({
            message: "Failed to send newsletter",
            error: error.message
        });
    }
});

// Delete subscriber
router.delete("/subscribers/:id", async (req, res) => {
    try {
        await NewsletterSubscriber.findByIdAndDelete(req.params.id);
        res.json({ success: true, message: "Subscriber deleted successfully" });
    } catch (error) {
        res.status(500).json({ message: "Failed to delete subscriber", error: error.message });
    }
});

// Export subscribers to CSV
router.get("/export", async (req, res) => {
    try {
        const { status = 'active' } = req.query;
        const query = status !== 'all' ? { status } : {};

        const subscribers = await NewsletterSubscriber.find(query)
            .select('email status subscribedAt source')
            .sort({ subscribedAt: -1 });

        // Create CSV
        const csv = [
            'Email,Status,Subscribed At,Source',
            ...subscribers.map(s =>
                `${s.email},${s.status},${s.subscribedAt.toISOString()},${s.source}`
            )
        ].join('\n');

        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename=newsletter-subscribers-${Date.now()}.csv`);
        res.send(csv);
    } catch (error) {
        res.status(500).json({ message: "Failed to export subscribers", error: error.message });
    }
});

export default router;
