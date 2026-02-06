import mongoose from 'mongoose';
import dotenv from 'dotenv';
import User from './models/User.js';
import Agent from './models/Agent.js';

dotenv.config();

const MONGO_URI = 'mongodb://127.0.0.1:27017/tsehayInsurance';
const PASSWORD = 'StandardPassword123!'; // Very safe length

const users = [
    {
        fullName: 'Test Customer',
        email: 'customer@tsehay.com',
        role: 'customer',
        phone: '0911000001',
        identification: { idType: 'national_id', idNumber: 'ID-CUST-001' }
    },
    {
        fullName: 'Test Agent',
        email: 'agent@tsehay.com',
        role: 'agent',
        phone: '0911000002'
    },
    {
        fullName: 'Test Admin',
        email: 'admin@tsehay.com',
        role: 'admin',
        phone: '0911000003'
    },
    {
        fullName: 'Test Claim Officer',
        email: 'officer@tsehay.com',
        role: 'claim_officer',
        phone: '0911000004'
    },
    {
        fullName: 'Test Underwriter',
        email: 'underwriter@tsehay.com',
        role: 'underwriter',
        phone: '0911000005'
    }
];

async function seed() {
    try {
        console.log('Connecting to MongoDB...');
        await mongoose.connect(MONGO_URI);
        console.log('Connected.');

        for (const data of users) {
            try {
                console.log(`Processing: ${data.email}`);

                // Delete if exists to ensure clean start
                await User.deleteOne({ email: data.email });

                const user = new User({
                    ...data,
                    password: PASSWORD
                });

                await user.save({ validateBeforeSave: false });
                console.log(` - User ${data.email} created.`);

                if (data.role === 'agent') {
                    await Agent.deleteOne({ userId: user._id });
                    const agent = new Agent({
                        userId: user._id,
                        agentId: 'AG-2025-123456',
                        phoneNumber: data.phone,
                        address: { region: 'Addis Ababa' },
                        license: {
                            number: 'LIC-TEST-001',
                            issueDate: new Date(),
                            expiryDate: new Date(Date.now() + 365 * 86400000)
                        },
                        employment: { joinDate: new Date() }
                    });
                    await agent.save({ validateBeforeSave: false });
                    console.log(` - Agent profile created.`);
                }
            } catch (err) {
                console.error(`FAILED for ${data.email}:`, err.message);
                if (err.errors) {
                    Object.keys(err.errors).forEach(key => {
                        console.error(`   - ${key}: ${err.errors[key].message}`);
                    });
                }
            }
        }

        console.log('\n--- SEEDING COMPLETE ---');
        console.log('Credentials for all roles:');
        users.forEach(u => console.log(`Role: ${u.role.padEnd(15)} | Email: ${u.email.padEnd(25)} | Pass: ${PASSWORD}`));

        await mongoose.disconnect();
        process.exit(0);
    } catch (error) {
        console.error('Seed Error:', error);
        process.exit(1);
    }
}

seed();
