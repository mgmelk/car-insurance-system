import mongoose from 'mongoose';
import Policy from './models/Policy.js';
import dotenv from 'dotenv';
dotenv.config();

async function checkAvg() {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        const turnaroundRes = await Policy.aggregate([
            { $match: { status: { $in: ["active", "rejected"] } } },
            { $project: { policyNumber: 1, status: 1, diff: { $subtract: ["$updatedAt", "$createdAt"] } } }
        ]);
        console.log("Turnaround analysis:");
        turnaroundRes.forEach(r => {
            console.log(`${r.policyNumber}: ${r.status} | Diff: ${r.diff} ms (${(r.diff / 1000 / 60).toFixed(1)} min)`);
        });

        const avg = await Policy.aggregate([
            { $match: { status: { $in: ["active", "rejected"] } } },
            { $group: { _id: null, avg: { $avg: { $subtract: ["$updatedAt", "$createdAt"] } } } }
        ]);
        console.log("Calculated Avg:", avg[0]?.avg || 0);

        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}
checkAvg();
