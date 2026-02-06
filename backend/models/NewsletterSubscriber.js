import mongoose from "mongoose";
import crypto from "crypto";

const newsletterSubscriberSchema = new mongoose.Schema({
    email: {
        type: String,
        required: [true, 'Email is required'],
        unique: true,
        lowercase: true,
        trim: true,
        match: [/^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/, 'Please provide a valid email'],
        index: true
    },

    // Subscription Details
    status: {
        type: String,
        enum: ['active', 'unsubscribed', 'bounced'],
        default: 'active',
        index: true
    },

    subscribedAt: {
        type: Date,
        default: Date.now
    },

    unsubscribedAt: Date,

    // Source tracking
    source: {
        type: String,
        enum: ['homepage', 'footer', 'checkout', 'dashboard', 'manual'],
        default: 'homepage'
    },

    // User association (optional - for logged-in users)
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        sparse: true
    },

    // Engagement tracking
    emailsSent: {
        type: Number,
        default: 0
    },

    emailsOpened: {
        type: Number,
        default: 0
    },

    emailsClicked: {
        type: Number,
        default: 0
    },

    lastEmailSentAt: Date,
    lastEmailOpenedAt: Date,

    // Preferences
    preferences: {
        frequency: {
            type: String,
            enum: ['daily', 'weekly', 'monthly'],
            default: 'weekly'
        },
        topics: [{
            type: String,
            enum: ['product_updates', 'promotions', 'tips', 'news']
        }]
    },

    // Metadata
    ipAddress: String,
    userAgent: String,

    // Unsubscribe token for one-click unsubscribe
    unsubscribeToken: {
        type: String,
        unique: true,
        sparse: true
    }
}, {
    timestamps: true
});

// Indexes
newsletterSubscriberSchema.index({ status: 1, subscribedAt: -1 });
newsletterSubscriberSchema.index({ email: 1, status: 1 });

// Generate unsubscribe token before saving
// Generate unsubscribe token before saving
newsletterSubscriberSchema.pre('save', async function () {
    if (this.isNew && !this.unsubscribeToken) {
        this.unsubscribeToken = crypto.randomBytes(32).toString('hex');
    }
});

// Methods
newsletterSubscriberSchema.methods.unsubscribe = async function () {
    this.status = 'unsubscribed';
    this.unsubscribedAt = new Date();
    await this.save();
    return this;
};

newsletterSubscriberSchema.methods.resubscribe = async function () {
    this.status = 'active';
    this.unsubscribedAt = null;
    await this.save();
    return this;
};

// Static methods
newsletterSubscriberSchema.statics.getActiveSubscribers = function () {
    return this.find({ status: 'active' });
};

newsletterSubscriberSchema.statics.getSubscriberStats = async function () {
    const stats = await this.aggregate([
        {
            $group: {
                _id: '$status',
                count: { $sum: 1 }
            }
        }
    ]);

    const total = await this.countDocuments();
    const active = stats.find(s => s._id === 'active')?.count || 0;
    const unsubscribed = stats.find(s => s._id === 'unsubscribed')?.count || 0;

    return {
        total,
        active,
        unsubscribed,
        bounced: stats.find(s => s._id === 'bounced')?.count || 0,
        growthRate: 0 // Can be calculated based on time period
    };
};

const NewsletterSubscriber = mongoose.model('NewsletterSubscriber', newsletterSubscriberSchema);

export default NewsletterSubscriber;
