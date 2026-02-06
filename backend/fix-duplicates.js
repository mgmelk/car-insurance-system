import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

const mongoUri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/tsehayInsurance";

async function fixIntegrity() {
    try {
        await mongoose.connect(mongoUri);
        console.log("Connected to DB");

        const User = mongoose.model('User', new mongoose.Schema({}, { strict: false }));
        const Policy = mongoose.model('Policy', new mongoose.Schema({}, { strict: false }));

        const email = 'customer@tsehay.com';
        const users = await User.find({ email });

        console.log(`Found ${users.length} users with email ${email}`);

        if (users.length <= 1) {
            console.log("No duplicates found to fix.");
        } else {
            // Keep the one from the verification script (the one with policies)
            const goodId = new mongoose.Types.ObjectId('69755eaf6fc113f60cab024d');
            const badUsers = users.filter(u => !u._id.equals(goodId));

            console.log(`Consolidating to ID: ${goodId}`);

            for (const badUser of badUsers) {
                console.log(`Removing bad user: ${badUser._id}`);
                // Move any stray policies just in case
                const result = await Policy.updateMany(
                    { customerId: badUser._id },
                    { $set: { customerId: goodId } }
                );
                console.log(`  Moved ${result.modifiedCount} policies to good user.`);
                await User.deleteOne({ _id: badUser._id });
            }
        }

        // Try to enforce unique index
        console.log("Attempting to enforce unique index on email...");
        try {
            await mongoose.connection.db.collection('users').dropIndex('email_1');
        } catch (e) { }

        await mongoose.connection.db.collection('users').createIndex({ email: 1 }, { unique: true });
        console.log("Unique index enforced.");

        process.exit(0);
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
}

fixIntegrity();
