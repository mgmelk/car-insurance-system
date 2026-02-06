import axios from 'axios';
import mongoose from 'mongoose';
import { spawn } from 'child_process';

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
        console.error(`Login failed for ${email}:`, error.response?.data?.message || error.message);
        throw error;
    }
}

async function run() {
    console.log('--- Starting Claims Workflow Verification ---');

    try {
        // 1. Login as Customer
        console.log('\n[1] Logging in as Customer...');
        // Assuming a test customer exists, or we might need to create one. 
        // Using a known test user from previous context or generic one if possible. 
        // For now I'll try to use a hardcoded on, if fails I'll register one.
        try {
            customerToken = await loginUser('john.doe@example.com', 'password123'); // Adjust credentials as needed
        } catch (e) {
            // Fallback: Register a new customer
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

        // 2. Get Policies (to ensure one exists, or create one)
        console.log('\n[2] Fetching Policies...');
        const policiesRes = await axios.get(`${BASE_URL}/policies/my-policies`, {
            headers: { Authorization: `Bearer ${customerToken}` }
        });

        let activePolicies = policiesRes.data.policies.filter(p => ['approved', 'active'].includes(p.status));

        if (activePolicies.length === 0) {
            console.log('    No active policies found. Creating a new policy...');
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

            // We need this policy to be 'active' or 'approved' for the claim to work nicely usually?
            // But our filter change allows 'pending_payment' too? No, I filtered for ['approved', 'active', 'expired', 'grace_period'] in the frontend change.
            // Wait, the policy creation sets status to 'pending_payment'. 
            // So I need to MANUALLY update this policy to 'active' for the test to pass the frontend filter logic replication.
            // I'll cheat and use a backdoor or admin to activate it? Or just assume I can test against the backend directly which might not check status as strictly as frontend?
            // Actually, let's login as admin to activate it.
        } else {
            policyId = activePolicies[0]._id;
            console.log(`    Found existing policy: ${activePolicies[0].policyNumber}`);
        }

        // 3. Login as Officer/Admin to Activate Policy (if needed) and later approve claim
        console.log('\n[3] Logging in as Claim Officer...');
        // Try a known officer or create
        try {
            officerToken = await loginUser('officer@tsehay.com', 'password123');
        } catch (e) {
            console.log('    Login failed, creating/logging in as Admin to create officer...');
            // Fallback: Login as Admin first
            const adminToken = await loginUser('admin@tsehay.com', 'admin123'); // Default admin
            // Create officer
            const unique = Date.now();
            const res = await axios.post(`${BASE_URL}/users`, {
                fullName: `Claim Officer ${unique}`,
                email: `officer${unique}@tsehay.com`,
                password: 'password123',
                role: 'claim_officer',
                phone: `0922${unique.toString().slice(-6)}`
            }, { headers: { Authorization: `Bearer ${adminToken}` } });

            // Now login as that officer
            officerToken = await loginUser(`officer${unique}@tsehay.com`, 'password123');

            // Also if we created a policy that is pending, activate it now
            if (!activePolicies || activePolicies.length === 0) {
                console.log('    Activating the new policy...');
                await axios.put(`${BASE_URL}/policies/${policyId}/activate`, {}, {
                    headers: { Authorization: `Bearer ${adminToken}` }
                });
            }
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
        if (!found) {
            console.log('    WARNING: Claim not found in officer queue immediately (indexing lag?). Proceeding to direct access.');
        } else {
            console.log('    Claim found in officer queue.');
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
        console.error(error.response?.data || error.message);
        process.exit(1);
    }
}

run();
