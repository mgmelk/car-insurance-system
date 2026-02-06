const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '.env') });

const PolicySchema = new mongoose.Schema({}, { strict: false });
const Policy = mongoose.model('Policy', PolicySchema);

async function inspect() {
    try {
        await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/tsehay_insurance');
        console.log('Connected to DB');

        const policies = await Policy.find({});
        console.log(`Found ${policies.length} policies.`);

        policies.forEach(p => {
            try {
                // Check basic fields
                if (!p.policyNumber) console.error(`Policy ${p._id} missing policyNumber`);
                if (!p.customerId) console.error(`Policy ${p._id} missing customerId`);
                if (!p.premiumBreakdown) console.warn(`Policy ${p._id} missing premiumBreakdown`);
            } catch (e) {
                console.error(`Error inspecting policy ${p._id}:`, e);
            }
        });

        console.log('Inspection complete.');
        process.exit(0);
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
}

inspect();
