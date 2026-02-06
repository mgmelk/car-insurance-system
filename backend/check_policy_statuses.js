import mongoose from 'mongoose';
import Policy from './models/Policy.js';
import dotenv from 'dotenv';
dotenv.config();

async function checkPolicies() {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        console.log("Connected to MongoDB");
        const statuses = await Policy.aggregate([
            { $group: { _id: "$status", count: { $sum: 1 } } }
        ]);
        console.log("Policy Status Counts:");
        statuses.forEach(s => console.log(`${s._id}: ${s.count}`));
        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}
checkPolicies();
