import mongoose from "mongoose";

const riskProfileSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    type: {
        type: String,
        enum: ["individual", "corporate", "property", "vehicle"],
        required: true
    },
    riskScore: { type: Number, min: 0, max: 100 },
    riskLevel: {
        type: String,
        enum: ["low", "medium", "high", "extreme"],
        default: "low"
    },
    factors: [{
        category: String,
        score: Number,
        details: String
    }],
    aiRecommendations: [String],
    historicalData: [{
        date: { type: Date, default: Date.now },
        score: Number,
        level: String
    }],
    lastAssessmentDate: { type: Date, default: Date.now },
    assessedBy: { type: String, enum: ["system", "underwriter"], default: "system" }
}, { timestamps: true });

riskProfileSchema.index({ userId: 1, type: 1 });

export default mongoose.model("RiskProfile", riskProfileSchema);
