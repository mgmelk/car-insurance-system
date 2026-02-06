import mongoose from 'mongoose';
import dotenv from 'dotenv';
import User from './models/User.js';

dotenv.config();

async function listUsers() {
    try {
        await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/tsehay_insurance');

        const users = await User.find({}, 'fullName email role');
        const roles = ['admin', 'agent', 'customer', 'claim_officer', 'underwriter', 'supervisor'];

        console.log('--- USER ACCOUNTS BY ROLE ---');
        for (const role of roles) {
            const roleUsers = users.filter(u => u.role === role);
            if (roleUsers.length > 0) {
                console.log(`\n[${role.toUpperCase()}]`);
                roleUsers.forEach(u => console.log(` - ${u.email} (${u.fullName})`));
            }
        }

        // Find any users with roles not in the list
        const otherUsers = users.filter(u => !roles.includes(u.role));
        if (otherUsers.length > 0) {
            console.log('\n[OTHER ROLES]');
            otherUsers.forEach(u => console.log(` - ${u.email} (${u.fullName}) [Role: ${u.role}]`));
        }

        await mongoose.disconnect();
    } catch (error) {
        console.error('Error:', error);
    }
}

listUsers();
