import axios from 'axios';

const API_URL = 'http://localhost:5000/api';

async function testUnderwriterLogin() {
    const email = 'verify_underwriter@example.com';
    const password = 'Password123!';

    console.log(`Attempting login for ${email}...`);
    try {
        const res = await axios.post(`${API_URL}/auth/login`, { email, password });
        console.log('✅ Login Successful!');
        console.log('Response Data:', JSON.stringify(res.data, null, 2));
    } catch (error) {
        console.error('❌ Login Failed!');
        if (error.response) {
            console.error('Status:', error.response.status);
            console.error('Data:', JSON.stringify(error.response.data, null, 2));
        } else {
            console.error('Message:', error.message);
        }
    }
}

testUnderwriterLogin();
