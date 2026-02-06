import mongoose from 'mongoose';
import Policy from './models/Policy.js';
import dotenv from 'dotenv';
import moment from 'moment';
dotenv.config();

async function checkTodayData() {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        console.log("Connected to MongoDB");

        // We need to be careful with timezones. 
        // The user's metadata says local time is 2026-01-26T00:02:46+03:00.
        // Let's check policies updated in the last 24 hours to see what's there.

        const oneDayAgo = moment().subtract(24, 'hours').toDate();
        const recentPolicies = await Policy.find({
            updatedAt: { $gte: oneDayAgo }
        }).select('policyNumber status updatedAt createdAt');

        console.log(`Policies updated in the last 24h: ${recentPolicies.length}`);
        recentPolicies.forEach(p => {
            console.log(`- ${p.policyNumber}: ${p.status} (Updated: ${p.updatedAt})`);
        });

        const todayStart = moment().startOf('day').toDate();
        console.log(`Searching for updates since: ${todayStart}`);

        const approvedToday = await Policy.countDocuments({ status: "active", updatedAt: { $gte: todayStart } });
        const rejectedToday = await Policy.countDocuments({ status: "rejected", updatedAt: { $gte: todayStart } });
        const pending = await Policy.countDocuments({ status: { $in: ["under_review", "referred", "quoted", "pending_payment"] } });

        console.log("Counts found by logic:");
        console.log(`Approved Today: ${approvedToday}`);
        console.log(`Rejected Today: ${rejectedToday}`);
        console.log(`Pending Overall: ${pending}`);

        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}
checkTodayData();
