import mongoose from "mongoose";
import dotenv from "dotenv";
dotenv.config({ path: "./backend/.env" });

const dbUri = process.env.MONGODB_URI || "mongodb://localhost:27017/tsehay-insurance";

async function checkData() {
    try {
        await mongoose.connect(dbUri);
        console.log("Connected to MongoDB");

        const Policy = mongoose.model("Policy", new mongoose.Schema({}, { strict: false }));

        const count = await Policy.countDocuments();
        console.log(`Total Policies: ${count}`);

        const statusCounts = await Policy.aggregate([
            { $group: { _id: "$status", count: { $sum: 1 } } }
        ]);
        console.log("Status Counts:", statusCounts);

        const lobCounts = await Policy.aggregate([
            { $group: { _id: "$lineOfBusiness", count: { $sum: 1 } } }
        ]);
        console.log("LOB Counts:", lobCounts);

        const recent = await Policy.find().sort({ createdAt: -1 }).limit(1).lean();
        console.log("Most recent policy:", JSON.stringify(recent, null, 2));

        await mongoose.disconnect();
    } catch (err) {
        console.error(err);
    }
}

checkData();
