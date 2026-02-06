import AuditLog from "../models/AuditLog.js";

export const logAudit = async (req, action, details = {}, status = "success") => {
    try {
        const userId = req.user ? req.user._id : null;
        const ipAddress = req.ip || (req.headers && req.headers['x-forwarded-for']) || (req.socket && req.socket.remoteAddress) || (req.connection && req.connection.remoteAddress);
        const userAgent = req.headers ? req.headers['user-agent'] : 'Unknown';

        await AuditLog.create({
            userId,
            action,
            details,
            status,
            ipAddress,
            userAgent
        });
    } catch (error) {
        console.error("Audit Logging Failed:", error);
        // We don't block execution if logging fails
    }
};

export const auditMiddleware = (action) => {
    return async (req, res, next) => {
        // This is a simple middleware to log access to routes
        // It logs AFTER the response is finished to capture status (approximately)
        res.on('finish', () => {
            if (res.statusCode < 400) {
                logAudit(req, action, { method: req.method, url: req.originalUrl }, "success");
            }
        });
        next();
    };
};
