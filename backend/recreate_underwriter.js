import mongoose from 'mongoose';
import dotenv from 'dotenv';
import User from './models/User.js';

dotenv.config();

async function recreateUnderwriter() {
    try {
        await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/tsehay_insurance');

        await User.deleteOne({ email: 'verify_underwriter@example.com' });
        console.log('Old underwriter deleted');

        const user = new User({
            fullName: 'Verify Underwriter',
            email: 'verify_underwriter@example.com',
            password: 'Password123!',
            phone: '0911223344',
            role: 'underwriter'
        });

        await user.save({ validateBeforeSave: false });
        console.log('New underwriter created with role "underwriter"');

        await mongoose.disconnect();
    } catch (error) {
        console.error('Error:', error);
    }
}

recreateUnderwriter();
