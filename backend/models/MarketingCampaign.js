import mongoose from "mongoose";

const marketingCampaignSchema = new mongoose.Schema({
    name: { type: String, required: true },
    description: String,
    type: {
        type: String,
        enum: ["email", "sms", "newsletter", "social_media", "referral"],
        required: true
    },
    status: {
        type: String,
        enum: ["draft", "active", "completed", "cancelled"],
        default: "draft"
    },
    targetAudience: {
        customerSegment: [String],
        regions: [String],
        ageRange: {
            min: Number,
            max: Number
        }
    },
    content: {
        subject: String,
        body: String,
        callToAction: String,
        templateId: String
    },
    budget: {
        allocated: Number,
        spent: { type: Number, default: 0 }
    },
    performance: {
        totalSent: { type: Number, default: 0 },
        totalOpened: { type: Number, default: 0 },
        totalClicked: { type: Number, default: 0 },
        totalConversions: { type: Number, default: 0 },
        revenueGenerated: { type: Number, default: 0 }
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    startDate: Date,
    endDate: Date,
    scheduledAt: Date
}, { timestamps: true });

export default mongoose.model("MarketingCampaign", marketingCampaignSchema);
