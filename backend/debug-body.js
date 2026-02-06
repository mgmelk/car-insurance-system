// Debug script to test body parsing
import fetch from 'node-fetch';

async function testBodyParsing() {
  try {
    console.log('Testing body parsing...');

    const response = await fetch('http://localhost:5000/api/test-register', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        fullName: 'Test User',
        email: 'test@example.com',
        password: 'password123',
        phone: '+1234567890',
        role: 'customer'
      })
    });

    const data = await response.json();
    console.log('Response:', data);

  } catch (error) {
    console.error('Error:', error.message);
  }
}

testBodyParsing();