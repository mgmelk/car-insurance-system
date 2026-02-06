import axios from 'axios';

const API_URL = 'http://localhost:5000/api/auth';
const TEST_USER = {
    fullName: 'Test Verifier',
    email: `verifier_${Date.now()}@example.com`,
    password: 'Password123!',
    phone: '0911223344',
    role: 'customer'
};

const runVerification = async () => {
    console.log('Starting Authentication Verification...');

    try {
        // 1. Register
        console.log(`\n1. Testing Registration for ${TEST_USER.email}...`);
        const registerRes = await axios.post(`${API_URL}/register`, TEST_USER);
        console.log('✅ Registration Successful:', registerRes.status);
        console.log('Token received:', !!registerRes.data.token);

        // 2. Login
        console.log(`\n2. Testing Login for ${TEST_USER.email}...`);
        const loginRes = await axios.post(`${API_URL}/login`, {
            email: TEST_USER.email,
            password: TEST_USER.password
        });
        console.log('✅ Login Successful:', loginRes.status);
        console.log('Token received:', !!loginRes.data.token);

    } catch (error) {
        console.error('❌ Verification Failed:');
        if (error.response) {
            console.error('Status:', error.response.status);
            console.error('Data:', error.response.data);
        } else {
            console.error('Error:', error.message);
        }
        process.exit(1);
    }
};

runVerification();
