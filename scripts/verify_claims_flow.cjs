const axios = require('axios');
const mongoose = require('mongoose');

const BASE_URL = 'http://localhost:5000/api';
let customerToken = '';
let officerToken = '';
let policyId = '';
let claimId = '';

async function loginUser(email, password) {
    try {
        const res = await axios.post(`${BASE_URL}/auth/login`, { email, password });
        return res.data.token;
    } catch (error) {
        // console.error(`Login failed for ${email}:`, error.response?.data?.message || error.message);
        throw error;
    }
}

async function run() {
    console.log('--- Starting Claims Workflow Verification (CJS) ---');

    try {
        // 1. Login as Customer
        console.log('\n[1] Logging in as Customer...');
        try {
            customerToken = await loginUser('john.doe@example.com', 'password123');
        } catch (e) {
            console.log('    Login failed, registering new customer...');
            const unique = Date.now();
            const res = await axios.post(`${BASE_URL}/auth/register`, {
                fullName: `Test Customer ${unique}`,
                email: `customer${unique}@example.com`,
                password: 'password123',
                phone: `0911${unique.toString().slice(-6)}`,
                role: 'customer'
            });
            customerToken = res.data.token;
            console.log(`    Registered: customer${unique}@example.com`);
        }
        console.log('    Customer logged in.');

        // 2. Get Policies
        console.log('\n[2] Fetching Policies...');
        const policiesRes = await axios.get(`${BASE_URL}/policies/my-policies`, {
            headers: { Authorization: `Bearer ${customerToken}` }
        });

        // We check for statuses we enabled in frontend
        let validPolicies = policiesRes.data.policies.filter(p => ['approved', 'active', 'expired', 'grace_period', 'pending_payment'].includes(p.status));
        // Note: I included 'pending_payment' here just to match what might be available, 
        // although frontend explicitly filters for ['approved', 'active', 'expired', 'grace_period'] in my change.
        // Wait, I should stick to the frontend filter to be accurate!
        validPolicies = policiesRes.data.policies.filter(p => ['approved', 'active', 'expired', 'grace_period'].includes(p.status));

        if (validPolicies.length === 0) {
            console.log('    No valid policies found. Creating a new policy...');
            // Simulate policy creation
            const policyRes = await axios.post(`${BASE_URL}/policies`, {
                lineOfBusiness: 'motor',
                productName: 'Comprehensive Motor Insurance',
                sumInsured: 500000,
                riskDetails: { make: 'Toyota', model: 'Corolla', yearOfManufacture: 2020, usage: 'private' },
                inceptionDate: new Date(),
                paymentFrequency: 'annual'
            }, { headers: { Authorization: `Bearer ${customerToken}` } });

            policyId = policyRes.data.policy._id;

            // Login as Admin to activate it so it passes the filter
            console.log('    Activating the new policy to make it valid for claims...');
            const adminToken = await loginUser('admin@tsehay.com', 'admin123'); // Default admin
            await axios.put(`${BASE_URL}/policies/${policyId}/activate`, {}, {
                headers: { Authorization: `Bearer ${adminToken}` }
            });
            console.log('    Policy activated.');

        } else {
            policyId = validPolicies[0]._id;
            console.log(`    Found existing valid policy: ${validPolicies[0].policyNumber} (${validPolicies[0].status})`);
        }

        // 3. Login as Officer
        console.log('\n[3] Logging in as Claim Officer...');
        try {
            officerToken = await loginUser('officer@tsehay.com', 'password123');
        } catch (e) {
            console.log('    Login failed, creating officer via Admin...');
            const adminToken = await loginUser('admin@tsehay.com', 'admin123');
            const unique = Date.now();
            await axios.post(`${BASE_URL}/users`, {
                fullName: `Claim Officer ${unique}`,
                email: `officer${unique}@tsehay.com`,
                password: 'password123',
                role: 'claim_officer',
                phone: `0922${unique.toString().slice(-6)}`
            }, { headers: { Authorization: `Bearer ${adminToken}` } });

            officerToken = await loginUser(`officer${unique}@tsehay.com`, 'password123');
        }
        console.log('    Officer logged in.');

        // 4. File a Claim
        console.log('\n[4] Filing a Claim...');
        const claimData = {
            policyId: policyId,
            incidentDate: new Date().toISOString(),
            incidentLocation: "Test Location, Addis Ababa",
            typeOfLoss: "collision",
            estimatedLoss: 15000.00,
            incidentDescription: "Test collision during verification script execution.",
            incidentCategory: "accident"
        };

        const claimRes = await axios.post(`${BASE_URL}/claims`, claimData, {
            headers: { Authorization: `Bearer ${customerToken}` }
        });

        claimId = claimRes.data.claim._id;
        console.log(`    Claim Submitted. ID: ${claimId}, Status: ${claimRes.data.claim.status}`);

        if (claimRes.data.claim.status !== 'submitted') {
            throw new Error(`Expected status 'submitted', got '${claimRes.data.claim.status}'`);
        }

        // 5. Officer Reviews Claim
        console.log('\n[5] Officer Fetching Pending Claims...');
        const queueRes = await axios.get(`${BASE_URL}/claims?status=submitted`, {
            headers: { Authorization: `Bearer ${officerToken}` }
        });

        const found = queueRes.data.claims.find(c => c._id === claimId);
        if (found) {
            console.log('    Claim found in officer queue.');
        } else {
            console.log('    WARNING: Claim not found in queue immediately. Proceeding anyway.');
        }

        // 6. Approve Claim
        console.log('\n[6] Approving Claim...');
        const approveRes = await axios.patch(`${BASE_URL}/claims/${claimId}/status`, {
            status: 'approved',
            approvedAmount: 14000.00,
            note: "Verified by automated script."
        }, {
            headers: { Authorization: `Bearer ${officerToken}` }
        });

        console.log(`    Approval Response Status: ${approveRes.data.claim.status}`);

        if (approveRes.data.claim.status !== 'approved') {
            throw new Error('Claim status did not update to approved');
        }

        console.log('\n--- Verification SUCCESS ---');

    } catch (error) {
        console.error('\n--- Verification FAILED ---');
        console.error(error.response?.data?.message || error.message);
        if (error.response?.data) console.error(JSON.stringify(error.response.data, null, 2));
        process.exit(1);
    }
}

run();
