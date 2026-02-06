import mongoose from "mongoose";
import User from "./models/User.js";
import Agent from "./models/Agent.js";
import dotenv from "dotenv";

dotenv.config();

const run = async () => {
    try {
        console.log("Connecting to DB...", process.env.MONGO_URI);
        await mongoose.connect(process.env.MONGO_URI || "mongodb://localhost:27017/tsehay_insurance");
        console.log("Connected.");

        const testEmail = `test_${Date.now()}@example.com`;
        console.log("Creating test user:", testEmail);

        const user = await User.create({
            fullName: "Debug User",
            email: testEmail,
            password: "password123",
            phone: "0911000000",
            role: "customer"
        });

        console.log("User created:", user._id);
        console.log("Testing password hash:", user.password);

        const isMatch = await user.comparePassword("password123");
        console.log("Password match result:", isMatch);

        console.log("Cleanup...");
        await User.deleteOne({ _id: user._id });
        console.log("Done.");

        process.exit(0);
    } catch (error) {
        console.error("AUTH DEBUG ERROR:");
        console.error(error);
        process.exit(1);
    }
};

run();
