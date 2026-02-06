import mongoose from "mongoose";

const fraudAlertSchema = new mongoose.Schema({
    claimId: { type: mongoose.Schema.Types.ObjectId, ref: "Claim" },
    policyId: { type: mongoose.Schema.Types.ObjectId, ref: "Policy" },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    severity: {
        type: String,
        enum: ["low", "medium", "high", "critical"],
        required: true
    },
    indicators: [{
        code: String,
        description: String,
        weight: Number
    }],
    aiScore: { type: Number, min: 0, max: 100 },
    status: {
        type: String,
        enum: ["pending", "investigating", "confirmed", "cleared", "dismissed"],
        default: "pending"
    },
    investigationNotes: String,
    investigatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    resolvedAt: Date,
    actionTaken: String,
    evidenceLinks: [String]
}, { timestamps: true });

fraudAlertSchema.index({ severity: 1, status: 1 });
fraudAlertSchema.index({ claimId: 1 });

export default mongoose.model("FraudAlert", fraudAlertSchema);
