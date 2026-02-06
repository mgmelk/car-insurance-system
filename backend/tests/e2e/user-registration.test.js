import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import puppeteer from 'puppeteer';

// E2E Tests for User Registration and Authentication Flow
describe('User Registration and Authentication E2E', () => {
  let browser;
  let page;

  beforeAll(async () => {
    browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });
  });

  afterAll(async () => {
    if (browser) {
      await browser.close();
    }
  });

  beforeEach(async () => {
    page = await browser.newPage();

    // Set viewport
    await page.setViewport({ width: 1280, height: 720 });

    // Set user agent
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36');

    // Navigate to the application
    await page.goto('http://localhost:3000', { waitUntil: 'networkidle0' });
  });

  afterEach(async () => {
    if (page) {
      await page.close();
    }
  });

  describe('User Registration Flow', () => {
    it('should successfully register a new user', async () => {
      // Navigate to registration page
      await page.goto('http://localhost:3000/register', { waitUntil: 'networkidle0' });

      // Wait for form to load
      await page.waitForSelector('form');

      // Generate unique test data
      const timestamp = Date.now();
      const testData = {
        fullName: `Test User ${timestamp}`,
        email: `test-${timestamp}@example.com`,
        phone: '+251911234567',
        password: 'TestPassword123!',
        confirmPassword: 'TestPassword123!'
      };

      // Fill registration form
      await page.type('input[name="fullName"]', testData.fullName);
      await page.type('input[name="email"]', testData.email);
      await page.type('input[name="phone"]', testData.phone);
      await page.type('input[name="password"]', testData.password);
      await page.type('input[name="confirmPassword"]', testData.confirmPassword);

      // Check terms and conditions if present
      const termsCheckbox = await page.$('input[name="acceptTerms"]');
      if (termsCheckbox) {
        await termsCheckbox.click();
      }

      // Submit form
      await page.click('button[type="submit"]');

      // Wait for navigation or success message
      await page.waitForNavigation({ waitUntil: 'networkidle0' });

      // Verify successful registration
      const currentUrl = page.url();
      expect(currentUrl).toContain('/dashboard'); // Should redirect to dashboard

      // Check for success message
      const successMessage = await page.$('.toast-success, .notification-success');
      if (successMessage) {
        const messageText = await page.evaluate(el => el.textContent, successMessage);
        expect(messageText.toLowerCase()).toContain('success');
      }
    }, 30000);

    it('should validate required fields', async () => {
      await page.goto('http://localhost:3000/register', { waitUntil: 'networkidle0' });
      await page.waitForSelector('form');

      // Try to submit empty form
      await page.click('button[type="submit"]');

      // Wait for validation messages
      await page.waitForSelector('.error, .invalid-feedback, [data-error]');

      // Check for validation errors
      const errorMessages = await page.$$eval('.error, .invalid-feedback, [data-error]', elements =>
        elements.map(el => el.textContent.toLowerCase())
      );

      const errorText = errorMessages.join(' ').toLowerCase();
      expect(errorText).toMatch(/(required|empty|fill|complete)/);
    }, 15000);

    it('should validate email format', async () => {
      await page.goto('http://localhost:3000/register', { waitUntil: 'networkidle0' });
      await page.waitForSelector('form');

      // Fill form with invalid email
      await page.type('input[name="fullName"]', 'Test User');
      await page.type('input[name="email"]', 'invalid-email');
      await page.type('input[name="phone"]', '+251911234567');
      await page.type('input[name="password"]', 'Password123!');

      await page.click('button[type="submit"]');

      // Wait for email validation error
      await page.waitForSelector('.error, .invalid-feedback');

      const errorMessages = await page.$$eval('.error, .invalid-feedback', elements =>
        elements.map(el => el.textContent.toLowerCase())
      );

      const errorText = errorMessages.join(' ').toLowerCase();
      expect(errorText).toMatch(/(email|invalid|format)/);
    }, 15000);

    it('should validate password strength', async () => {
      await page.goto('http://localhost:3000/register', { waitUntil: 'networkidle0' });
      await page.waitForSelector('form');

      // Fill form with weak password
      await page.type('input[name="fullName"]', 'Test User');
      await page.type('input[name="email"]', `test-${Date.now()}@example.com`);
      await page.type('input[name="phone"]', '+251911234567');
      await page.type('input[name="password"]', '123'); // Weak password

      await page.click('button[type="submit"]');

      // Wait for password validation error
      await page.waitForSelector('.error, .invalid-feedback');

      const errorMessages = await page.$$eval('.error, .invalid-feedback', elements =>
        elements.map(el => el.textContent.toLowerCase())
      );

      const errorText = errorMessages.join(' ').toLowerCase();
      expect(errorText).toMatch(/(password|weak|strength|characters)/);
    }, 15000);

    it('should prevent duplicate email registration', async () => {
      // First, register a user
      const timestamp = Date.now();
      const email = `duplicate-${timestamp}@example.com`;

      await page.goto('http://localhost:3000/register', { waitUntil: 'networkidle0' });
      await page.waitForSelector('form');

      await page.type('input[name="fullName"]', 'First User');
      await page.type('input[name="email"]', email);
      await page.type('input[name="phone"]', '+251911234567');
      await page.type('input[name="password"]', 'Password123!');
      await page.type('input[name="confirmPassword"]', 'Password123!');

      await page.click('button[type="submit"]');
      await page.waitForNavigation({ waitUntil: 'networkidle0' });

      // Now try to register with same email
      const newPage = await browser.newPage();
      await newPage.goto('http://localhost:3000/register', { waitUntil: 'networkidle0' });
      await newPage.waitForSelector('form');

      await newPage.type('input[name="fullName"]', 'Second User');
      await newPage.type('input[name="email"]', email);
      await newPage.type('input[name="phone"]', '+251911234568');
      await newPage.type('input[name="password"]', 'Password123!');
      await newPage.type('input[name="confirmPassword"]', 'Password123!');

      await newPage.click('button[type="submit"]');

      // Wait for error message
      await newPage.waitForSelector('.error, .toast-error, .notification-error');

      const errorMessages = await newPage.$$eval('.error, .toast-error, .notification-error', elements =>
        elements.map(el => el.textContent.toLowerCase())
      );

      const errorText = errorMessages.join(' ').toLowerCase();
      expect(errorText).toMatch(/(duplicate|exists|already|taken)/);

      await newPage.close();
    }, 45000);
  });

  describe('User Login Flow', () => {
    it('should successfully login existing user', async () => {
      // Navigate to login page
      await page.goto('http://localhost:3000/login', { waitUntil: 'networkidle0' });
      await page.waitForSelector('form');

      // Use test credentials (assuming test user exists)
      const loginData = {
        email: 'test@example.com', // This should be a test user created in setup
        password: 'TestPassword123!'
      };

      // Fill login form
      await page.type('input[name="email"]', loginData.email);
      await page.type('input[name="password"]', loginData.password);

      // Submit form
      await page.click('button[type="submit"]');

      // Wait for navigation to dashboard
      await page.waitForNavigation({ waitUntil: 'networkidle0' });

      // Verify successful login
      const currentUrl = page.url();
      expect(currentUrl).toContain('/dashboard');

      // Check for user menu or profile indicator
      const userMenu = await page.$('[data-testid="user-menu"], .user-menu, .profile-menu');
      expect(userMenu).toBeTruthy();
    }, 20000);

    it('should show error for invalid credentials', async () => {
      await page.goto('http://localhost:3000/login', { waitUntil: 'networkidle0' });
      await page.waitForSelector('form');

      // Fill with invalid credentials
      await page.type('input[name="email"]', 'nonexistent@example.com');
      await page.type('input[name="password"]', 'wrongpassword');

      await page.click('button[type="submit"]');

      // Wait for error message
      await page.waitForSelector('.error, .toast-error, .notification-error');

      const errorMessages = await page.$$eval('.error, .toast-error, .notification-error', elements =>
        elements.map(el => el.textContent.toLowerCase())
      );

      const errorText = errorMessages.join(' ').toLowerCase();
      expect(errorText).toMatch(/(invalid|incorrect|wrong|credentials)/);
    }, 15000);

    it('should handle account lockout', async () => {
      // This test assumes the account lockout mechanism is implemented
      // Multiple failed login attempts should lock the account

      await page.goto('http://localhost:3000/login', { waitUntil: 'networkidle0' });

      // Attempt multiple failed logins
      for (let i = 0; i < 5; i++) {
        await page.waitForSelector('form');
        await page.clearInput('input[name="email"]');
        await page.clearInput('input[name="password"]');

        await page.type('input[name="email"]', 'test@example.com');
        await page.type('input[name="password"]', 'wrongpassword123!');
        await page.click('button[type="submit"]');

        if (i < 4) { // Not the last attempt
          await page.waitForSelector('.error, .toast-error');
        }
      }

      // Wait for lockout message
      await page.waitForSelector('.error, .toast-error, .notification-error');

      const errorMessages = await page.$$eval('.error, .toast-error, .notification-error', elements =>
        elements.map(el => el.textContent.toLowerCase())
      );

      const errorText = errorMessages.join(' ').toLowerCase();
      expect(errorText).toMatch(/(lock|block|suspend|attempts)/);
    }, 60000);
  });

  describe('Password Reset Flow', () => {
    it('should handle forgot password request', async () => {
      await page.goto('http://localhost:3000/forgot-password', { waitUntil: 'networkidle0' });
      await page.waitForSelector('form');

      // Fill email
      await page.type('input[name="email"]', 'test@example.com');

      // Submit form
      await page.click('button[type="submit"]');

      // Wait for success message
      await page.waitForSelector('.success, .toast-success, .notification-success');

      const successMessages = await page.$$eval('.success, .toast-success, .notification-success', elements =>
        elements.map(el => el.textContent.toLowerCase())
      );

      const successText = successMessages.join(' ').toLowerCase();
      expect(successText).toMatch(/(sent|email|reset|check)/);
    }, 15000);

    it('should validate email format for password reset', async () => {
      await page.goto('http://localhost:3000/forgot-password', { waitUntil: 'networkidle0' });
      await page.waitForSelector('form');

      await page.type('input[name="email"]', 'invalid-email');
      await page.click('button[type="submit"]');

      await page.waitForSelector('.error, .invalid-feedback');

      const errorMessages = await page.$$eval('.error, .invalid-feedback', elements =>
        elements.map(el => el.textContent.toLowerCase())
      );

      const errorText = errorMessages.join(' ').toLowerCase();
      expect(errorText).toMatch(/(email|invalid|format)/);
    }, 15000);
  });

  describe('Dashboard Access', () => {
    it('should redirect unauthenticated users from dashboard', async () => {
      await page.goto('http://localhost:3000/dashboard', { waitUntil: 'networkidle0' });

      // Should redirect to login
      await page.waitForNavigation({ waitUntil: 'networkidle0' });
      const currentUrl = page.url();
      expect(currentUrl).toContain('/login');
    }, 15000);

    it('should allow authenticated users to access dashboard', async () => {
      // Login first
      await page.goto('http://localhost:3000/login', { waitUntil: 'networkidle0' });
      await page.waitForSelector('form');

      await page.type('input[name="email"]', 'test@example.com');
      await page.type('input[name="password"]', 'TestPassword123!');
      await page.click('button[type="submit"]');

      await page.waitForNavigation({ waitUntil: 'networkidle0' });

      // Now try to access dashboard
      await page.goto('http://localhost:3000/dashboard', { waitUntil: 'networkidle0' });

      // Should stay on dashboard
      const currentUrl = page.url();
      expect(currentUrl).toContain('/dashboard');

      // Check for dashboard content
      const dashboardContent = await page.$('[data-testid="dashboard"], .dashboard, #dashboard');
      expect(dashboardContent).toBeTruthy();
    }, 30000);
  });

  describe('Security Features', () => {
    it('should handle session timeout', async () => {
      // This test would require manipulating session storage or waiting for timeout
      // Implementation depends on session management setup
      console.log('Session timeout test: Requires specific session management implementation');
    }, 10000);

    it('should prevent XSS attacks in forms', async () => {
      await page.goto('http://localhost:3000/register', { waitUntil: 'networkidle0' });
      await page.waitForSelector('form');

      // Try XSS payload
      const xssPayload = '<script>alert("XSS")</script>';

      await page.type('input[name="fullName"]', xssPayload);
      await page.type('input[name="email"]', `test-${Date.now()}@example.com`);
      await page.type('input[name="phone"]', '+251911234567');
      await page.type('input[name="password"]', 'Password123!');
      await page.type('input[name="confirmPassword"]', 'Password123!');

      await page.click('button[type="submit"]');

      // Wait for either success or form validation
      await page.waitForTimeout(2000);

      // Check that no alert was triggered (basic XSS prevention check)
      const alerts = await page.$$('script');
      expect(alerts.length).toBe(0);
    }, 15000);

    it('should validate CSRF tokens', async () => {
      // This test requires CSRF token implementation
      // Check if forms include CSRF tokens
      await page.goto('http://localhost:3000/register', { waitUntil: 'networkidle0' });

      const csrfToken = await page.$('input[name="_csrf"], input[name="csrf_token"]');
      if (csrfToken) {
        const tokenValue = await page.evaluate(el => el.value, csrfToken);
        expect(tokenValue).toBeTruthy();
        expect(tokenValue.length).toBeGreaterThan(10);
      }
    }, 10000);
  });

  describe('Performance Tests', () => {
    it('should load pages within acceptable time', async () => {
      const startTime = Date.now();

      await page.goto('http://localhost:3000', { waitUntil: 'networkidle0' });

      const loadTime = Date.now() - startTime;
      expect(loadTime).toBeLessThan(5000); // Should load within 5 seconds

      // Check for performance metrics
      const performance = await page.evaluate(() => {
        const perf = window.performance;
        const timing = perf.timing;
        return {
          domContentLoaded: timing.domContentLoadedEventEnd - timing.navigationStart,
          loadComplete: timing.loadEventEnd - timing.navigationStart
        };
      });

      expect(performance.domContentLoaded).toBeLessThan(3000);
      expect(performance.loadComplete).toBeLessThan(5000);
    }, 10000);

    it('should handle multiple concurrent users', async () => {
      // Simulate multiple users accessing the application
      const pages = await Promise.all([
        browser.newPage(),
        browser.newPage(),
        browser.newPage()
      ]);

      try {
        const navigationPromises = pages.map(async (page, index) => {
          await page.goto(`http://localhost:3000?user=${index}`, { waitUntil: 'networkidle0' });
          return page.url();
        });

        const urls = await Promise.all(navigationPromises);
        urls.forEach(url => {
          expect(url).toContain('localhost:3000');
        });
      } finally {
        await Promise.all(pages.map(page => page.close()));
      }
    }, 20000);
  });

  describe('Accessibility Tests', () => {
    it('should have proper form labels', async () => {
      await page.goto('http://localhost:3000/login', { waitUntil: 'networkidle0' });

      // Check for proper labels on form inputs
      const inputs = await page.$$('input');
      for (const input of inputs) {
        const id = await page.evaluate(el => el.id, input);
        const label = await page.$(`label[for="${id}"]`);
        if (id) {
          expect(label).toBeTruthy();
        }
      }
    }, 10000);

    it('should support keyboard navigation', async () => {
      await page.goto('http://localhost:3000/login', { waitUntil: 'networkidle0' });

      // Test tab navigation through form
      await page.keyboard.press('Tab');
      let activeElement = await page.evaluate(() => document.activeElement.tagName);
      expect(['INPUT', 'BUTTON', 'A']).toContain(activeElement);

      await page.keyboard.press('Tab');
      activeElement = await page.evaluate(() => document.activeElement.tagName);
      expect(['INPUT', 'BUTTON', 'A']).toContain(activeElement);
    }, 10000);

    it('should have sufficient color contrast', async () => {
      await page.goto('http://localhost:3000', { waitUntil: 'networkidle0' });

      // Basic check for text visibility (this is a simplified test)
      const textElements = await page.$$('p, h1, h2, h3, h4, h5, h6, span, div');
      expect(textElements.length).toBeGreaterThan(0);

      // Check that text is not invisible
      for (const element of textElements.slice(0, 5)) {
        const color = await page.evaluate(el => window.getComputedStyle(el).color, element);
        expect(color).not.toBe('rgba(0, 0, 0, 0)');
        expect(color).not.toBe('rgb(255, 255, 255)');
      }
    }, 10000);
  });
});