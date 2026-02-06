import axios from 'axios';

const API_URL = 'http://localhost:5000/api';
const PASSWORD = 'StandardPassword123!';

const users = [
    { role: 'customer', email: 'customer@tsehay.com' },
    { role: 'agent', email: 'agent@tsehay.com' },
    { role: 'admin', email: 'admin@tsehay.com' },
    { role: 'claim_officer', email: 'officer@tsehay.com' },
    { role: 'underwriter', email: 'underwriter@tsehay.com' }
];

async function verifyAll() {
    console.log('--- VERIFYING CREDENTIALS ---');
    for (const u of users) {
        try {
            const res = await axios.post(`${API_URL}/auth/login`, {
                email: u.email,
                password: PASSWORD
            });
            if (res.data.token) {
                console.log(`✅ [${u.role.toUpperCase()}] Login Successful`);
            } else {
                console.log(`❌ [${u.role.toUpperCase()}] Login Succeeded but no token returned`);
            }
        } catch (err) {
            console.log(`❌ [${u.role.toUpperCase()}] Login FAILED: ${err.response?.data?.message || err.message}`);
        }
    }
}

verifyAll();
