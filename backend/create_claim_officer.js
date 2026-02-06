import mongoose from "mongoose";
import User from "./models/User.js";
import dotenv from "dotenv";

dotenv.config();

const createClaimOfficer = async () => {
    try {
        // Hardcoding to match backend/.env exactly to avoid path resolution issues with dotenv
        const MONGO_URI = "mongodb://127.0.0.1:27017/tsehayInsurance";
        await mongoose.connect(MONGO_URI);
        console.log(`Connected to DB: ${MONGO_URI}`);

        const email = "officer@tsehay.com";
        const password = "officer123";

        // Check if exists
        const exists = await User.findOne({ email });
        if (exists) {
            console.log("Claim Officer already exists. Resetting password...");
            exists.password = password; // Requesting save calls pre-save hash
            exists.role = "claim_officer";
            await exists.save();
            console.log("Claim Officer updated.");
        } else {
            await User.create({
                fullName: "Sample Claim Officer",
                email,
                password,
                phone: "0911234567",
                role: "claim_officer",
                address: { city: "Addis Ababa" }
            });
            console.log("Claim Officer created.");
        }

        console.log(`\nVerified Credentials:\nEmail: ${email}\nPassword: ${password}`);
        process.exit(0);
    } catch (error) {
        console.error(error);
        process.exit(1);
    }
};

createClaimOfficer();
