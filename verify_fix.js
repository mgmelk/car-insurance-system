import mongoose from 'mongoose';
import User from './backend/models/User.js';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';

// Load env vars
dotenv.config();

const run = async () => {
    let connection;
    try {
        console.log("Connecting to DB...");
        // Use the connection string from env or default
        const mongoUri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/tsehay_insurance";
        connection = await mongoose.connect(mongoUri, {
            serverSelectionTimeoutMS: 5000
        });
        console.log("Connected to DB");

        const testEmail = 'test_verify_fix@example.com';
        const rawPassword = 'password123';

        // Clean up previous test user
        await User.deleteOne({ email: testEmail });

        console.log("--- Simulating Registration (as if via API) ---");
        // In the fixed code, the controller passes the raw password to the User constructor
        // and calls save(). The pre-save hook handles hashing.

        const user = new User({
            fullName: 'Test Verification',
            email: testEmail,
            password: rawPassword, // Plain text
            phone: '+251922222222',
            role: 'customer'
        });

        await user.save();
        console.log("User saved successfully.");

        // Reload user from DB to check what was stored
        const savedUser = await User.findOne({ email: testEmail }).select('+password');
        console.log("Stored Password Hash:", savedUser.password);

        // Verify the hash is valid for the raw password
        const isHashValid = await bcrypt.compare(rawPassword, savedUser.password);
        console.log(`Is stored hash valid for '${rawPassword}'?`, isHashValid);

        if (isHashValid) {
            console.log("SUCCESS: Password was hashed correctly once.");
        } else {
            console.error("FAILURE: Password hash is invalid (maybe double hashed?)");
            process.exit(1);
        }

        console.log("--- Simulating Login ---");
        // Login uses comparePassword method which calls bcrypt.compare
        const loginResult = await savedUser.comparePassword(rawPassword);
        console.log("Login (comparePassword) Result:", loginResult);

        if (loginResult) {
            console.log("SUCCESS: Login works!");
        } else {
            console.error("FAILURE: Login failed!");
            process.exit(1);
        }

    } catch (e) {
        console.error("Error during verification:", e);
        process.exit(1);
    } finally {
        if (connection) {
            await mongoose.disconnect();
            console.log("Disconnected DB");
        }
    }
};

run();
