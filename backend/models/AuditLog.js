import mongoose from "mongoose";

const auditLogSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    action: { type: String, required: true }, // LOGIN, PURCHASE_POLICY, VIEW_REPORT
    resource: { type: String }, // Policy, Payment, etc.
    resourceId: { type: String },
    ipAddress: { type: String },
    userAgent: { type: String },
    status: { type: String, enum: ["success", "failure"], default: "success" },
    details: { type: mongoose.Schema.Types.Mixed }, // Flexible object for extra info
    timestamp: { type: Date, default: Date.now }
});

// Index for fast searching by user or action
auditLogSchema.index({ userId: 1, timestamp: -1 });
auditLogSchema.index({ action: 1 });

export default mongoose.model("AuditLog", auditLogSchema);
