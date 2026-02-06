import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema({
    // Recipient Information
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    },

    // Notification Content
    type: {
        type: String,
        enum: [
            'policy_created',
            'policy_expiring',
            'policy_renewed',
            'policy_cancelled',
            'claim_submitted',
            'claim_approved',
            'claim_rejected',
            'claim_updated',
            'payment_due',
            'payment_received',
            'payment_overdue',
            'document_uploaded',
            'document_verified',
            'user_registered',
            'agent_assigned',
            'system_announcement',
            'renewal_reminder',
            'quote_ready',
            'policy_updated'
        ],
        required: true,
        index: true
    },

    title: {
        type: String,
        required: true,
        maxlength: 200
    },

    message: {
        type: String,
        required: true,
        maxlength: 1000
    },

    // Priority and Status
    priority: {
        type: String,
        enum: ['low', 'medium', 'high', 'urgent'],
        default: 'medium'
    },

    isRead: {
        type: Boolean,
        default: false,
        index: true
    },

    readAt: Date,

    // Related Entities
    relatedEntity: {
        entityType: {
            type: String,
            enum: ['policy', 'claim', 'payment', 'user', 'document', 'quote', 'system']
        },
        entityId: mongoose.Schema.Types.ObjectId,
        entityNumber: String // For display purposes (e.g., POL-2025-001)
    },

    // Action Link
    actionUrl: String,
    actionLabel: String,

    // Metadata
    metadata: {
        type: Map,
        of: mongoose.Schema.Types.Mixed
    },

    // Delivery Channels
    channels: {
        inApp: { type: Boolean, default: true },
        email: { type: Boolean, default: false },
        sms: { type: Boolean, default: false }
    },

    // Delivery Status
    deliveryStatus: {
        email: {
            sent: { type: Boolean, default: false },
            sentAt: Date,
            error: String
        },
        sms: {
            sent: { type: Boolean, default: false },
            sentAt: Date,
            error: String
        }
    },

    // Expiration
    expiresAt: Date,

    // Grouping (for batch notifications)
    groupId: String,

    // Sender Info
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }
}, {
    timestamps: true
});

// Indexes for performance
notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ type: 1, createdAt: -1 });
notificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
notificationSchema.index({ 'relatedEntity.entityType': 1, 'relatedEntity.entityId': 1 });

// Virtual for time ago
notificationSchema.virtual('timeAgo').get(function () {
    const now = new Date();
    const diff = now - this.createdAt;
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days < 7) return `${days}d ago`;
    return this.createdAt.toLocaleDateString();
});

// Mark as read
notificationSchema.methods.markAsRead = async function () {
    if (!this.isRead) {
        this.isRead = true;
        this.readAt = new Date();
        await this.save();
    }
    return this;
};

// Static method to create notification
notificationSchema.statics.createNotification = async function (data) {
    const notification = new this(data);
    await notification.save();

    // TODO: Emit real-time event via WebSocket/Socket.io
    // io.to(data.userId.toString()).emit('notification', notification);

    return notification;
};

// Static method to create bulk notifications
notificationSchema.statics.createBulkNotifications = async function (notifications) {
    const created = await this.insertMany(notifications);

    // TODO: Emit real-time events

    return created;
};

// Static method to mark multiple as read
notificationSchema.statics.markManyAsRead = async function (userId, notificationIds) {
    return await this.updateMany(
        { userId, _id: { $in: notificationIds }, isRead: false },
        { $set: { isRead: true, readAt: new Date() } }
    );
};

const Notification = mongoose.model('Notification', notificationSchema);

export default Notification;
