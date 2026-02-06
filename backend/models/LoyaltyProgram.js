import mongoose from "mongoose";

const loyaltyProgramSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    points: { type: Number, default: 0 },
    tier: {
        type: String,
        enum: ["bronze", "silver", "gold", "platinum"],
        default: "bronze"
    },
    transactionHistory: [{
        points: Number,
        type: { type: String, enum: ["earned", "redeemed", "expired"] },
        reason: String,
        date: { type: Date, default: Date.now },
        metadata: mongoose.Schema.Types.Mixed
    }],
    activeRewards: [{
        rewardId: String,
        name: String,
        expiryDate: Date,
        status: { type: String, enum: ["active", "used", "expired"], default: "active" }
    }],
    referrals: [{
        referredUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        status: { type: String, enum: ["pending", "joined", "policy_purchased"], default: "pending" },
        date: { type: Date, default: Date.now }
    }]
}, { timestamps: true });

export default mongoose.model("LoyaltyProgram", loyaltyProgramSchema);
