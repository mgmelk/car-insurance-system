import mongoose from "mongoose";

const commissionSchema = new mongoose.Schema({
    agentId: { type: mongoose.Schema.Types.ObjectId, ref: "Agent", required: true },
    policyId: { type: mongoose.Schema.Types.ObjectId, ref: "Policy", required: true },
    amount: { type: Number, required: true },
    rate: { type: Number, required: true }, // e.g. 0.05 for 5%
    currency: { type: String, default: "ETB" },
    status: {
        type: String,
        enum: ["pending", "approved", "paid", "cancelled"],
        default: "pending"
    },
    payoutDate: { type: Date },
    payoutReference: { type: String }, // Transaction ID if paid
    notes: String
}, { timestamps: true });

export default mongoose.model("Commission", commissionSchema);
