import axios from 'axios';

const API_URL = 'http://localhost:5000/api';

async function testRoleLogin(role) {
    const email = `test_${role}_${Date.now()}@example.com`;
    const password = 'Password123!';

    console.log(`\nTesting login for role: ${role}`);

    try {
        // 1. Register
        console.log(`Registering ${email}...`);
        const regRes = await axios.post(`${API_URL}/auth/register`, {
            fullName: `Test ${role}`,
            email,
            password,
            phone: '0911223344',
            role
        });
        console.log(`✅ Registration status: ${regRes.status}`);

        // 2. Login
        console.log(`Logging in ${email}...`);
        const loginRes = await axios.post(`${API_URL}/auth/login`, {
            email,
            password
        });
        console.log(`✅ Login status: ${loginRes.status}`);
        console.log(`   Returned Role: ${loginRes.data.role}`);

        return true;
    } catch (error) {
        console.error(`❌ Error testing ${role}:`, error.response?.data || error.message);
        return false;
    }
}

async function runTests() {
    await testRoleLogin('customer');
    await testRoleLogin('claim_officer');
    await testRoleLogin('underwriter');
}

runTests();
