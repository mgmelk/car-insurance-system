import mongoose from "mongoose";
import User from "./models/User.js";
import dotenv from "dotenv";

dotenv.config();

const createAdmin = async () => {
    try {
        await mongoose.connect(process.env.MONGO_URI || "mongodb://localhost:27017/tsehayInsurance");
        console.log("Connected to DB.");

        const email = "admin@tsehay.com";
        const password = "StandardPassword123!";

        // Check if exists
        const exists = await User.findOne({ email });
        if (exists) {
            console.log("Admin already exists. Resetting password...");
            exists.password = password; // Requesting save calls pre-save hash
            exists.role = "admin";
            await exists.save();
            console.log("Admin updated.");
        } else {
            await User.create({
                fullName: "System Administrator",
                email,
                password,
                phone: "0000000000",
                role: "admin",
                address: { city: "Addis Ababa" }
            });
            console.log("Admin created.");
        }

        console.log(`\nVerified Credentials:\nEmail: ${email}\nPassword: ${password}`);
        process.exit(0);
    } catch (error) {
        console.error(error);
        process.exit(1);
    }
};

createAdmin();
