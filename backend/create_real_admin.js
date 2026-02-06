import mongoose from 'mongoose';
import dotenv from 'dotenv';
import User from './models/User.js';

import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

const createAdmin = async () => {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        console.log('Connected to MongoDB');

        const email = 'aysheshimtinsae@gmail.com';
        const password = 'Password123!'; // Set a default password
        const fullName = 'Tsehay Admin';

        let user = await User.findOne({ email });

        if (user) {
            console.log('Admin user already exists. Updating role...');
            user.role = 'admin';
            // In a real scenario, you might want to reset the password too if user forgot it
            // user.password = password; 
            // Note: If you reset password here, hashing middleware in User model must run. 
            // Better to use findOneAndUpdate or save() if middleware handles hashing on mod.
            // For now, let's assume we just ensure role is admin.
            await user.save();
            console.log('Admin role updated.');
        } else {
            console.log('Creating new admin user...');
            user = await User.create({
                fullName,
                email,
                password,
                role: 'admin',
                phone: '0911000000',
                address: 'Addis Ababa'
            });
            console.log('Admin user created successfully.');
        }

        console.log(`\n✅ Admin setup complete:`);
        console.log(`Email: ${email}`);
        console.log(`Password: ${password}`);

        process.exit(0);
    } catch (error) {
        console.error('Error creating admin:', error);
        process.exit(1);
    }
};

createAdmin();
