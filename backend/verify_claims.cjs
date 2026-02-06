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
        if (error.code === 'ECONNREFUSED') {
            console.error("Error: Backend server is not running on port 5000. Please start the server.");
            process.exit(1);
        }
        throw error;
    }
}

async function run() {
    console.log('--- Starting Claims Workflow Verification (Backend Local) ---');

    try {
        // 1. Login as Customer
        console.log('\n[1] Logging in as Customer...');
        try {
            customerToken = await loginUser('john.doe@example.com', 'StandardPassword123!');
        } catch (e) {
            console.log('    Login failed, registering new customer...');
            const unique = Date.now();
            const res = await axios.post(`${BASE_URL}/auth/register`, {
                fullName: `Test Customer ${unique}`,
                email: `customer${unique}@example.com`,
                password: 'StandardPassword123!',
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

        let validPolicies = policiesRes.data.policies.filter(p => ['approved', 'active', 'expired', 'grace_period', 'pending_payment'].includes(p.status));

        if (validPolicies.length === 0) {
            console.log('    No valid policies found. Creating a new policy...');
            const policyRes = await axios.post(`${BASE_URL}/policies`, {
                lineOfBusiness: 'motor',
                productName: 'Comprehensive Motor Insurance',
                sumInsured: 500000,
                riskDetails: { make: 'Toyota', model: 'Corolla', yearOfManufacture: 2020, usage: 'private' },
                inceptionDate: new Date(),
                paymentFrequency: 'annual'
            }, { headers: { Authorization: `Bearer ${customerToken}` } });

            policyId = policyRes.data.policy._id;

            console.log('    Activating the new policy...');
            const adminToken = await loginUser('admin@tsehay.com', 'StandardPassword123!');
            await axios.put(`${BASE_URL}/policies/${policyId}/activate`, {}, {
                headers: { Authorization: `Bearer ${adminToken}` }
            });
            console.log('    Policy activated.');

        } else {
            policyId = validPolicies[0]._id;
            console.log(`    Found existing valid policy: ${validPolicies[0].policyNumber}`);
        }

        // 3. Login as Officer
        console.log('\n[3] Logging in as Claim Officer...');
        try {
            officerToken = await loginUser('officer@tsehay.com', 'StandardPassword123!');
        } catch (e) {
            console.log('    Login failed, creating officer via Admin...');
            const adminToken = await loginUser('admin@tsehay.com', 'StandardPassword123!');
            const unique = Date.now();
            await axios.post(`${BASE_URL}/users`, {
                fullName: `Claim Officer ${unique}`,
                email: `officer${unique}@tsehay.com`,
                password: 'StandardPassword123!',
                role: 'claim_officer',
                phone: `0922${unique.toString().slice(-6)}`
            }, { headers: { Authorization: `Bearer ${adminToken}` } });

            officerToken = await loginUser(`officer${unique}@tsehay.com`, 'StandardPassword123!');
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
            incidentDescription: "Test collision verification.",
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

        // 5. Officer Approve
        console.log('\n[5] Approving Claim...');
        const approveRes = await axios.patch(`${BASE_URL}/claims/${claimId}/status`, {
            status: 'approved',
            approvedAmount: 14000.00,
            note: "Verified by script."
        }, {
            headers: { Authorization: `Bearer ${officerToken}` }
        });

        console.log(`    Status updated to: ${approveRes.data.claim.status}`);

        if (approveRes.data.claim.status !== 'approved') {
            throw new Error('Claim status did not update to approved');
        }

        console.log('\n--- Verification SUCCESS ---');

    } catch (error) {
        console.error('\n--- Verification FAILED ---');
        if (error.response?.data) console.error(JSON.stringify(error.response.data, null, 2));
        console.error(error.response?.data?.message || error.message);
        process.exit(1);
    }
}

run();
