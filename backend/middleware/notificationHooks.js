import NotificationService from '../services/NotificationService.js';

/**
 * Middleware to automatically trigger notifications on model changes
 */

/**
 * Post-save hook for Claim model to notify status changes
 */
export const notifyClaimStatusChange = async function (doc) {
    try {
        if (this.isModified('status')) {
            const oldStatus = this._original?.status;
            const newStatus = doc.status;

            if (oldStatus && oldStatus !== newStatus) {
                await NotificationService.notifyClaimStatusChange(doc, oldStatus, newStatus);
            }
        }
    } catch (error) {
        console.error('Error in claim notification hook:', error);
    }
};

/**
 * Post-save hook for Payment model to notify payment received
 */
export const notifyPaymentReceived = async function (doc) {
    try {
        if (doc.status === 'completed' && this.isNew) {
            const Policy = require('../models/Policy.js').default;
            const policy = await Policy.findById(doc.policyId);

            if (policy) {
                await NotificationService.notifyPaymentReceived(doc, policy);
            }
        }
    } catch (error) {
        console.error('Error in payment notification hook:', error);
    }
};

/**
 * Post-save hook for User model to notify new registrations
 */
export const notifyUserRegistration = async function (doc) {
    try {
        if (this.isNew && doc.role === 'customer') {
            await NotificationService.notifyUserRegistration(doc);
        }
    } catch (error) {
        console.error('Error in user registration notification hook:', error);
    }
};

/**
 * Middleware to track original document state for comparison
 */
export const trackOriginalState = function (next) {
    if (!this.isNew) {
        this._original = this.toObject();
    }
    next();
};
