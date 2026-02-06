import cron from 'node-cron';
import Policy from '../models/Policy.js';
import Payment from '../models/Payment.js';
import NotificationService from './NotificationService.js';
import moment from 'moment';

/**
 * Scheduled Jobs Service - Handles automated notifications and tasks
 */
class ScheduledJobsService {

    /**
     * Initialize all scheduled jobs
     */
    static initializeJobs() {
        console.log('🕐 Initializing scheduled notification jobs...');

        // Run daily at 9:00 AM
        this.checkPolicyExpirations();
        this.checkPaymentDues();

        console.log('✓ Scheduled jobs initialized');
    }

    /**
     * Check for expiring policies and send notifications
     * Runs daily at 9:00 AM
     */
    static checkPolicyExpirations() {
        cron.schedule('0 9 * * *', async () => {
            try {
                console.log('⏰ Running policy expiration check...');

                const now = new Date();
                const notificationDays = [30, 15, 7, 3, 1]; // Days before expiry to notify

                for (const days of notificationDays) {
                    const targetDate = moment().add(days, 'days').startOf('day').toDate();
                    const targetDateEnd = moment().add(days, 'days').endOf('day').toDate();

                    const expiringPolicies = await Policy.find({
                        status: 'active',
                        endDate: {
                            $gte: targetDate,
                            $lte: targetDateEnd
                        }
                    }).populate('customerId agentId');

                    console.log(`Found ${expiringPolicies.length} policies expiring in ${days} days`);

                    for (const policy of expiringPolicies) {
                        await NotificationService.notifyPolicyExpiring(policy, days);
                    }
                }

                console.log('✓ Policy expiration check completed');
            } catch (error) {
                console.error('Error in policy expiration check:', error);
            }
        });
    }

    /**
     * Check for payment dues and send reminders
     * Runs daily at 10:00 AM
     */
    static checkPaymentDues() {
        cron.schedule('0 10 * * *', async () => {
            try {
                console.log('⏰ Running payment due check...');

                const notificationDays = [7, 3, 1]; // Days before due to notify

                for (const days of notificationDays) {
                    const targetDate = moment().add(days, 'days').startOf('day').toDate();
                    const targetDateEnd = moment().add(days, 'days').endOf('day').toDate();

                    // Find policies with upcoming payment dues
                    const policies = await Policy.find({
                        status: 'active',
                        'premiumBreakdown.nextPaymentDue': {
                            $gte: targetDate,
                            $lte: targetDateEnd
                        }
                    }).populate('customerId');

                    console.log(`Found ${policies.length} policies with payment due in ${days} days`);

                    for (const policy of policies) {
                        await NotificationService.notifyPaymentDue(policy, days);
                    }
                }

                // Check for overdue payments
                const overduePolicies = await Policy.find({
                    status: 'active',
                    'premiumBreakdown.nextPaymentDue': { $lt: new Date() }
                }).populate('customerId');

                console.log(`Found ${overduePolicies.length} overdue payments`);

                for (const policy of overduePolicies) {
                    // Send urgent overdue notification
                    await NotificationService.notifyPaymentDue(policy, 0);
                }

                console.log('✓ Payment due check completed');
            } catch (error) {
                console.error('Error in payment due check:', error);
            }
        });
    }

    /**
     * Manual trigger for testing (call this from admin panel or API)
     */
    static async runExpirationCheckNow() {
        console.log('🔄 Running manual policy expiration check...');

        const now = new Date();
        const thirtyDaysFromNow = moment().add(30, 'days').toDate();

        const expiringPolicies = await Policy.find({
            status: 'active',
            endDate: {
                $gte: now,
                $lte: thirtyDaysFromNow
            }
        }).populate('customerId agentId');

        for (const policy of expiringPolicies) {
            const daysUntilExpiry = moment(policy.endDate).diff(moment(), 'days');
            await NotificationService.notifyPolicyExpiring(policy, daysUntilExpiry);
        }

        console.log(`✓ Sent notifications for ${expiringPolicies.length} expiring policies`);
        return expiringPolicies.length;
    }
}

export default ScheduledJobsService;
