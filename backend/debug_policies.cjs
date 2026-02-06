const axios = require('axios');

const BASE_URL = 'http://localhost:5000/api';

async function debug() {
    try {
        console.log('Logging in...');
        let token;
        try {
            const loginRes = await axios.post(`${BASE_URL}/auth/login`, {
                email: 'john.doe@example.com',
                password: 'StandardPassword123!'
            });
            token = loginRes.data.token;
            console.log('Logged in. Token acquired.');
        } catch (e) {
            console.log('Login failed, registering unique user...');
            const unique = Date.now();
            const regRes = await axios.post(`${BASE_URL}/auth/register`, {
                fullName: 'John Doe',
                email: `john.doe.${unique}@example.com`,
                password: 'StandardPassword123!',
                phone: `09${Math.floor(Math.random() * 100000000)}`,
                role: 'customer'
            });
            token = regRes.data.token;
            console.log(`Registered ${unique} and logged in. Token acquired.`);
        }

        console.log('Fetching policies...');
        const res = await axios.get(`${BASE_URL}/policies/my-policies`, {
            headers: { Authorization: `Bearer ${token}` }
        });
        console.log('Response:', JSON.stringify(res.data, null, 2));
    } catch (e) {
        if (e.response) {
            console.error('FAILED with status:', e.response.status);
            console.error('Error data:', JSON.stringify(e.response.data, null, 2));
        } else {
            console.error('FAILED:', e.message);
        }
    }
}

debug();
