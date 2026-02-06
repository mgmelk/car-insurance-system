import axios from 'axios';

const API_URL = 'http://localhost:5000/api';

async function verifyDashboard(role, endpoints) {
    const email = `verify_${role}@example.com`;
    const password = 'Password123!';

    console.log(`\n--- Verifying Dashboard for: ${role} ---`);

    let token;
    try {
        // 1. Try Login
        const loginRes = await axios.post(`${API_URL}/auth/login`, { email, password });
        token = loginRes.data.token;
        console.log(`✅ Login successful as ${role}`);
    } catch (error) {
        console.log(`ℹ️ Login failed, attempting to register ${role}...`);
        try {
            const regRes = await axios.post(`${API_URL}/auth/register`, {
                fullName: `Verify ${role}`,
                email,
                password,
                phone: '0911223344',
                role
            });
            token = regRes.data.token;
            console.log(`✅ Registration successful as ${role}`);
        } catch (regError) {
            console.error(`❌ Registration failed for ${role}:`, regError.response?.data || regError.message);
            return;
        }
    }

    const config = { headers: { Authorization: `Bearer ${token}` } };

    // 2. Test Endpoints
    for (const endpoint of endpoints) {
        try {
            const res = await axios.get(`${API_URL}${endpoint}`, config);
            console.log(`✅ ${endpoint}: ${res.status}`);
        } catch (e) {
            console.error(`❌ ${endpoint}: ${e.response?.status} - ${JSON.stringify(e.response?.data) || e.message}`);
        }
    }
}

async function runVerification() {
    // 1. Customer
    await verifyDashboard('customer', [
        '/dashboard/customer/stats',
        '/policies/my-policies',
        '/payments/upcoming',
        '/claims/my-claims'
    ]);

    // 2. Agent
    await verifyDashboard('agent', [
        '/agents/dashboard/stats',
        '/agents/dashboard/recent-policies',
        '/agents/dashboard/upcoming-renewals',
        '/agents/dashboard/top-clients'
    ]);

    // 3. Claim Officer
    await verifyDashboard('claim_officer', [
        '/claims/dashboard/stats',
        '/claims/dashboard/priority-queue',
        '/claims/dashboard/flagged',
        '/claims/dashboard/team-activity'
    ]);

    // 4. Admin
    await verifyDashboard('admin', [
        '/dashboard',
        '/reports',
        '/admin/users'
    ]);
}

runVerification();
