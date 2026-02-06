import axios from 'axios';

const API_URL = 'http://localhost:5000/api';

async function verifyFixes() {
    try {
        console.log("1. Logging in as customer...");
        const loginRes = await axios.post(`${API_URL}/auth/login`, {
            email: 'customer@tsehay.com',
            password: 'StandardPassword123!'
        });
        const { token, role, email, _id } = loginRes.data;
        const headers = { Authorization: `Bearer ${token}` };

        console.log(`- Logged in as: ${email} (Role: ${role}, ID: ${_id})`);

        console.log("2. Creating a NEW policy...");
        const policyRes = await axios.post(`${API_URL}/policies`, {
            lineOfBusiness: 'motor',
            productName: 'Motor Comprehensive',
            sumInsured: 900000,
            inceptionDate: new Date(),
            expiryDate: new Date(new Date().setFullYear(new Date().getFullYear() + 1)),
            riskDetails: {
                make: 'Toyota',
                model: 'Rav4',
                yearOfManufacture: 2024,
                usage: 'private'
            }
        }, { headers });

        const policy = policyRes.data.policy;
        console.log(`- Policy Created: ${policy.policyNumber} (ID: ${policy._id})`);

        console.log("3. Fetching My Policies...");
        const myPoliciesRes = await axios.get(`${API_URL}/policies/my-policies`, { headers });
        console.log("- My Policies Response Data:", JSON.stringify(myPoliciesRes.data, null, 2));

        if (myPoliciesRes.data.policies) {
            const found = myPoliciesRes.data.policies.find(p => p.policyNumber === policy.policyNumber);
            console.log(`- Policy in my-policies list: ${found ? 'YES' : 'NO'}`);
        }

        console.log("4. Fetching Dashboard Stats...");
        const statsRes = await axios.get(`${API_URL}/dashboard/customer/stats`, { headers });
        console.log("- Stats Response Data:", JSON.stringify(statsRes.data, null, 2));

        console.log("5. Testing Payment...");
        const payRes = await axios.post(`${API_URL}/payments`, {
            policyId: policy._id,
            amount: policy.premiumBreakdown.totalPayable,
            paymentMethod: 'mobile_money'
        }, { headers });
        console.log(`- Payment success: ${payRes.data.success}`);

    } catch (error) {
        console.error("Verification Error:", error.response?.data || error.message);
    }
}

verifyFixes();
