import mongoose from "mongoose";

const leadSchema = new mongoose.Schema({
    fullName: { type: String, required: true },
    email: { type: String, required: true },
    phoneNumber: { type: String, required: true },
    source: {
        type: String,
        enum: ["website", "referral", "marketing_campaign", "social_media", "walk_in", "phone", "manual"],
        default: "website"
    },
    status: {
        type: String,
        enum: ["new", "contacted", "qualified", "proposal_sent", "negotiating", "converted", "lost"],
        default: "new"
    },
    interest: [{
        policyType: { type: String, enum: ["motor", "property", "medical", "life", "travel", "liability"] },
        details: String
    }],
    assignedAgent: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    potentialValue: Number,
    lastInteraction: Date,
    nextFollowUp: Date,
    interactions: [{
        type: { type: String, enum: ["call", "email", "meeting", "note"] },
        date: { type: Date, default: Date.now },
        description: String,
        outcome: String
    }],
    metadata: mongoose.Schema.Types.Mixed
}, { timestamps: true });

leadSchema.index({ assignedAgent: 1, status: 1 });
leadSchema.index({ email: 1 });

export default mongoose.model("Lead", leadSchema);
