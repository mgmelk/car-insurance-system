import mongoose from "mongoose";
import User from "./models/User.js";
import dotenv from "dotenv";

dotenv.config();

const checkDB = async () => {
    try {
        const uri = process.env.MONGO_URI || "mongodb://localhost:27017/tsehay_insurance";
        console.log("Connecting to:", uri);
        await mongoose.connect(uri);
        console.log("Connected.");

        const users = await User.find({}, "email role");
        console.log("Users in DB:");
        console.log(JSON.stringify(users, null, 2));

        process.exit(0);
    } catch (error) {
        console.error(error);
        process.exit(1);
    }
};

checkDB();
