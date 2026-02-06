import mongoose from 'mongoose';
import Claim from './models/Claim.js';
import dotenv from 'dotenv';
dotenv.config();

async function checkClaims() {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        const count = await Claim.countDocuments({});
        console.log(`Total Claims: ${count}`);
        const paid = await Claim.find({ status: "paid" });
        console.log(`Paid Claims: ${paid.length}`);
        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}
checkClaims();
