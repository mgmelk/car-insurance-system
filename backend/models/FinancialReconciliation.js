import mongoose from "mongoose";

const financialReconciliationSchema = new mongoose.Schema({
    period: {
        type: String,
        enum: ["daily", "weekly", "monthly", "quarterly"],
        required: true
    },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    systemTotalPremium: { type: Number, default: 0 },
    systemTotalCommissions: { type: Number, default: 0 },
    systemTotalClaimsPaid: { type: Number, default: 0 },
    bankStatementBalance: Number,
    discrepancy: { type: Number, default: 0 },
    status: {
        type: String,
        enum: ["pending", "matched", "unmatched", "manual_override"],
        default: "pending"
    },
    notes: String,
    reconciledBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    reconciledAt: Date,
    auditLog: [{
        action: String,
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        timestamp: { type: Date, default: Date.now },
        details: String
    }]
}, { timestamps: true });

export default mongoose.model("FinancialReconciliation", financialReconciliationSchema);
