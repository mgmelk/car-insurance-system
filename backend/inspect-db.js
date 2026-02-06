import mongoose from 'mongoose';
import dotenv from 'dotenv';
import User from './models/User.js';
import Policy from './models/Policy.js';

dotenv.config();

const inspect = async () => {
    try {
        const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/tsehayInsurance';
        console.log(`Connecting to: ${uri}`);
        await mongoose.connect(uri);
        console.log('Connected to DB');

        const usersCount = await User.countDocuments();
        const policiesCount = await Policy.countDocuments();
        console.log(`Total Users: ${usersCount}`);
        console.log(`Total Policies: ${policiesCount}`);

        const allUsers = await User.find();
        const userMap = {};
        console.log('\n--- All Users in DB ---');
        allUsers.forEach(u => {
            console.log(`ID: ${u._id} | Email: ${u.email} | Role: ${u.role}`);
            userMap[u._id.toString()] = u.email;
        });

        const allPolicies = await Policy.find();
        console.log('\n--- All Policies in DB ---');
        allPolicies.forEach(p => {
            const ownerEmail = userMap[p.customerId?.toString()] || 'UNKNOWN';
            console.log(`Number: ${p.policyNumber} | Status: ${p.status} | Owner: ${ownerEmail} (${p.customerId})`);
        });

        process.exit(0);
    } catch (error) {
        console.error(error);
        process.exit(1);
    }
};

inspect();
