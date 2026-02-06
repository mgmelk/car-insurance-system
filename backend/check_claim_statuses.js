import mongoose from 'mongoose';
import Claim from './models/Claim.js';
import dotenv from 'dotenv';

dotenv.config();

async function checkClaims() {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        console.log("Connected to MongoDB");

        const statuses = await Claim.aggregate([
            { $group: { _id: "$status", count: { $sum: 1 } } }
        ]);

        console.log("Claim Status Counts:");
        statuses.forEach(s => {
            console.log(`${s._id}: ${s.count}`);
        });

        const pendingClaims = await Claim.find({
            status: { $in: ["submitted", "under_review", "acknowledged"] }
        }).select('claimNumber status');

        console.log("\nPending Claims Details:");
        pendingClaims.forEach(c => {
            console.log(`${c.claimNumber} - ${c.status}`);
        });

        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}

checkClaims();
