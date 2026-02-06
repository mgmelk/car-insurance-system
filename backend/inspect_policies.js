import mongoose from 'mongoose';
import Policy from './models/Policy.js';
import dotenv from 'dotenv';
dotenv.config();

async function checkPolicies() {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        console.log("Connected to MongoDB");
        const policies = await Policy.find({}).select('policyNumber status sumInsured createdAt updatedAt');
        console.log("Policy Details:");
        policies.forEach(p => {
            console.log(`${p.policyNumber}: ${p.status} | SI: ${p.sumInsured} | Created: ${p.createdAt} | Updated: ${p.updatedAt}`);
        });
        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}
checkPolicies();
