import axios from 'axios';

const API_URL = 'http://localhost:5000/api';

// Test Data
const timestamp = Date.now();
const testUser = {
    email: `test_subscriber_${timestamp}@example.com`,
    source: 'manual'
};

const adminUser = {
    email: 'aysheshimtinsae@gmail.com',
    password: 'Password123!',
    role: 'admin'
};

async function runTests() {
    console.log('🚀 Starting Newsletter System Tests...\n');

    let adminToken = '';
    let subscriberId = '';

    // 1. Authenticate as Admin
    console.log('1️⃣  Authenticating as Admin...');
    try {
        const loginRes = await axios.post(`${API_URL}/auth/login`, {
            email: adminUser.email,
            password: adminUser.password
        });
        adminToken = loginRes.data.token;
        console.log('   ✅ Admin logged in successfully');
    } catch (error) {
        console.error('   ❌ Admin login failed:', error.message);
        if (error.response) console.error('      Response:', JSON.stringify(error.response.data));
        return;
    }

    // 2. Public Subscribe
    console.log('\n2️⃣  Testing Public Subscription...');
    try {
        const res = await axios.post(`${API_URL}/newsletter/subscribe`, testUser);
        console.log('   ✅ Subscription successful:', res.data.message);
    } catch (error) {
        console.error('   ❌ Subscription failed:', error.message);
        if (error.response) console.error('      Response:', JSON.stringify(error.response.data));
    }

    // 2b. Re-subscribe (Idempotency)
    console.log('   Testing Re-subscription...');
    try {
        const res = await axios.post(`${API_URL}/newsletter/subscribe`, testUser);
        console.log('   ✅ Re-subscription handled:', res.data.message);
    } catch (error) {
        console.error('   ❌ Re-subscription failed:', error.message);
    }

    // 3. Admin List Subscribers
    console.log('\n3️⃣  Testing Admin List Subscribers...');
    try {
        const res = await axios.get(`${API_URL}/newsletter/subscribers`, {
            headers: { Authorization: `Bearer ${adminToken}` },
            params: { search: testUser.email }
        });

        // console.log('List response:', JSON.stringify(res.data, null, 2));

        const found = res.data.subscribers.find(s => s.email === testUser.email.toLowerCase());
        if (found) {
            console.log('   ✅ Subscriber found in admin list');
            subscriberId = found._id;
        } else {
            console.error('   ❌ Subscriber NOT found in admin list');
            console.log('      Found:', res.data.subscribers.map(s => s.email));
        }
    } catch (error) {
        console.error('   ❌ Failed to list subscribers:', error.message);
        if (error.response) console.error('      Response:', JSON.stringify(error.response.data));
    }

    // 4. Admin Send Email
    console.log('\n4️⃣  Testing Admin Send Email...');
    try {
        const res = await axios.post(`${API_URL}/newsletter/send-email`, {
            subject: 'Test Newsletter ' + timestamp,
            content: 'This is a test email sent from the verification script.',
            targetStatus: 'active'
        }, {
            headers: { Authorization: `Bearer ${adminToken}` }
        });
        console.log('   ✅ Email send triggered:', res.data.message);
        console.log(`      Sent to: ${res.data.sent} subscribers`);
    } catch (error) {
        console.error('   ❌ Failed to send email:', error.message);
        if (error.response) console.error('      Response:', JSON.stringify(error.response.data));
    }

    // 5. Admin Delete Subscriber
    if (subscriberId) {
        console.log('\n5️⃣  Testing Admin Delete Subscriber...');
        try {
            await axios.delete(`${API_URL}/newsletter/subscribers/${subscriberId}`, {
                headers: { Authorization: `Bearer ${adminToken}` }
            });
            console.log('   ✅ Subscriber deleted successfully');
        } catch (error) {
            console.error('   ❌ Failed to delete subscriber:', error.message);
            if (error.response) console.error('      Response:', JSON.stringify(error.response.data));
        }
    }

    console.log('\n🏁 Tests Completed');
}

runTests();
