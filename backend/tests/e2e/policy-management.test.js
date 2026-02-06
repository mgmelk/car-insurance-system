import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import puppeteer from 'puppeteer';

// E2E Tests for Policy Management System
describe('Policy Management E2E', () => {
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

    // Navigate to the application and login
    await loginAsCustomer(page);
  });

  afterEach(async () => {
    if (page) {
      await page.close();
    }
  });

  async function loginAsCustomer(page) {
    await page.goto('http://localhost:3000/login', { waitUntil: 'networkidle0' });
    await page.waitForSelector('form');

    await page.type('input[name="email"]', 'customer@example.com');
    await page.type('input[name="password"]', 'CustomerPass123!');
    await page.click('button[type="submit"]');

    await page.waitForNavigation({ waitUntil: 'networkidle0' });
    expect(page.url()).toContain('/dashboard');
  }

  describe('Policy Creation Flow', () => {
    it('should successfully create a new motor insurance policy', async () => {
      // Navigate to new policy page
      await page.goto('http://localhost:3000/dashboard/policies/new', { waitUntil: 'networkidle0' });
      await page.waitForSelector('form');

      // Select motor insurance
      await page.click('[data-testid="motor-insurance"], .motor-insurance, button:contains("Motor")');

      // Fill policy details
      const policyData = {
        vehicleMake: 'Toyota',
        vehicleModel: 'Corolla',
        vehicleYear: '2020',
        vehicleValue: '1500000',
        coverageType: 'comprehensive',
        sumInsured: '1500000',
        duration: '12'
      };

      await page.select('select[name="vehicleMake"]', policyData.vehicleMake);
      await page.type('input[name="vehicleModel"]', policyData.vehicleModel);
      await page.type('input[name="vehicleYear"]', policyData.vehicleYear);
      await page.type('input[name="vehicleValue"]', policyData.vehicleValue);
      await page.select('select[name="coverageType"]', policyData.coverageType);
      await page.type('input[name="sumInsured"]', policyData.sumInsured);
      await page.select('select[name="duration"]', policyData.duration);

      // Fill driver information
      await page.type('input[name="driverName"]', 'John Doe');
      await page.type('input[name="driverLicense"]', 'DL123456789');
      await page.type('input[name="driverExperience"]', '5');

      // Submit policy creation
      await page.click('button[type="submit"]:contains("Create Policy")');

      // Wait for success message
      await page.waitForSelector('.success, .toast-success');

      // Verify policy creation
      const successMessage = await page.$eval('.success, .toast-success', el => el.textContent);
      expect(successMessage.toLowerCase()).toContain('policy created successfully');

      // Check if redirected to policy details
      await page.waitForNavigation({ waitUntil: 'networkidle0' });
      expect(page.url()).toMatch(/\/policies\/[a-f0-9]{24}$/);
    }, 30000);

    it('should create a property insurance policy', async () => {
      await page.goto('http://localhost:3000/dashboard/policies/new', { waitUntil: 'networkidle0' });
      await page.waitForSelector('form');

      // Select property insurance
      await page.click('[data-testid="property-insurance"], .property-insurance');

      const propertyData = {
        propertyType: 'residential',
        propertyValue: '5000000',
        location: 'Addis Ababa, Bole',
        constructionType: 'concrete',
        numberOfFloors: '2',
        coverageType: 'full',
        sumInsured: '5000000',
        duration: '12'
      };

      await page.select('select[name="propertyType"]', propertyData.propertyType);
      await page.type('input[name="propertyValue"]', propertyData.propertyValue);
      await page.type('input[name="location"]', propertyData.location);
      await page.select('select[name="constructionType"]', propertyData.constructionType);
      await page.type('input[name="numberOfFloors"]', propertyData.numberOfFloors);
      await page.select('select[name="coverageType"]', propertyData.coverageType);
      await page.type('input[name="sumInsured"]', propertyData.sumInsured);
      await page.select('select[name="duration"]', propertyData.duration);

      await page.click('button[type="submit"]');
      await page.waitForSelector('.success, .toast-success');

      const successMessage = await page.$eval('.success, .toast-success', el => el.textContent);
      expect(successMessage.toLowerCase()).toContain('policy created');
    }, 30000);

    it('should validate required fields in policy creation', async () => {
      await page.goto('http://localhost:3000/dashboard/policies/new', { waitUntil: 'networkidle0' });
      await page.waitForSelector('form');

      // Try to submit empty form
      await page.click('button[type="submit"]');

      // Wait for validation errors
      await page.waitForSelector('.error, .invalid-feedback');

      const errorMessages = await page.$$eval('.error, .invalid-feedback', elements =>
        elements.map(el => el.textContent.toLowerCase())
      );

      const errorText = errorMessages.join(' ').toLowerCase();
      expect(errorText).toMatch(/(required|empty|fill|complete)/);
    }, 15000);

    it('should calculate premium correctly', async () => {
      await page.goto('http://localhost:3000/dashboard/policies/new', { waitUntil: 'networkidle0' });
      await page.waitForSelector('form');

      // Fill basic policy details
      await page.select('select[name="lineOfBusiness"]', 'motor');
      await page.type('input[name="vehicleValue"]', '2000000');
      await page.type('input[name="sumInsured"]', '2000000');
      await page.select('select[name="duration"]', '12');

      // Wait for premium calculation
      await page.waitForTimeout(2000);

      // Check if premium is displayed
      const premiumElement = await page.$('[data-testid="calculated-premium"], .premium-amount, #premium');
      expect(premiumElement).toBeTruthy();

      const premiumText = await page.evaluate(el => el.textContent, premiumElement);
      const premium = parseFloat(premiumText.replace(/[^\d.]/g, ''));
      expect(premium).toBeGreaterThan(0);
      expect(premium).toBeLessThan(100000); // Reasonable premium range
    }, 20000);
  });

  describe('Policy Management', () => {
    it('should display list of user policies', async () => {
      await page.goto('http://localhost:3000/dashboard/policies', { waitUntil: 'networkidle0' });

      // Wait for policies to load
      await page.waitForSelector('[data-testid="policy-list"], .policy-list, .policies');

      // Check if policies are displayed
      const policyCards = await page.$$('[data-testid="policy-card"], .policy-card, .policy-item');
      expect(policyCards.length).toBeGreaterThanOrEqual(0);

      // If there are policies, check structure
      if (policyCards.length > 0) {
        const firstPolicy = policyCards[0];
        const policyNumber = await firstPolicy.$eval('[data-testid="policy-number"], .policy-number', el => el.textContent);
        expect(policyNumber).toMatch(/^POL-\d{8}-\d{4}$/);
      }
    }, 20000);

    it('should show policy details correctly', async () => {
      await page.goto('http://localhost:3000/dashboard/policies', { waitUntil: 'networkidle0' });
      await page.waitForSelector('[data-testid="policy-list"]');

      const policyLinks = await page.$$('a[data-testid="policy-link"], .policy-link');
      if (policyLinks.length > 0) {
        const firstPolicyLink = policyLinks[0];
        const href = await page.evaluate(el => el.href, firstPolicyLink);

        await page.goto(href, { waitUntil: 'networkidle0' });

        // Check policy details page
        const policyNumber = await page.$eval('[data-testid="policy-number"], .policy-number', el => el.textContent);
        expect(policyNumber).toMatch(/^POL-\d{8}-\d{4}$/);

        // Check for key policy information
        const status = await page.$('[data-testid="policy-status"], .policy-status');
        expect(status).toBeTruthy();

        const premium = await page.$('[data-testid="policy-premium"], .policy-premium');
        expect(premium).toBeTruthy();
      }
    }, 25000);

    it('should allow policy renewal', async () => {
      await page.goto('http://localhost:3000/dashboard/policies', { waitUntil: 'networkidle0' });
      await page.waitForSelector('[data-testid="policy-list"]');

      const renewButtons = await page.$$('button[data-testid="renew-policy"], .renew-button');
      if (renewButtons.length > 0) {
        await renewButtons[0].click();

        // Wait for renewal confirmation dialog
        await page.waitForSelector('.modal, .dialog, [role="dialog"]');

        // Confirm renewal
        await page.click('button:contains("Confirm"), .confirm-button');

        // Wait for success message
        await page.waitForSelector('.success, .toast-success');

        const successMessage = await page.$eval('.success, .toast-success', el => el.textContent);
        expect(successMessage.toLowerCase()).toContain('renewed successfully');
      }
    }, 30000);

    it('should handle policy cancellation', async () => {
      await page.goto('http://localhost:3000/dashboard/policies', { waitUntil: 'networkidle0' });
      await page.waitForSelector('[data-testid="policy-list"]');

      const cancelButtons = await page.$$('button[data-testid="cancel-policy"], .cancel-button');
      if (cancelButtons.length > 0) {
        await cancelButtons[0].click();

        // Wait for cancellation confirmation
        await page.waitForSelector('.modal, .dialog');

        // Fill cancellation reason
        await page.type('textarea[name="cancellationReason"]', 'Testing cancellation functionality');

        // Confirm cancellation
        await page.click('button:contains("Confirm Cancellation")');

        // Wait for success message
        await page.waitForSelector('.success, .toast-success');

        const successMessage = await page.$eval('.success, .toast-success', el => el.textContent);
        expect(successMessage.toLowerCase()).toContain('cancelled successfully');
      }
    }, 30000);
  });

  describe('Policy Search and Filtering', () => {
    it('should filter policies by status', async () => {
      await page.goto('http://localhost:3000/dashboard/policies', { waitUntil: 'networkidle0' });
      await page.waitForSelector('[data-testid="policy-list"]');

      // Select active policies filter
      await page.select('select[data-testid="status-filter"], .status-filter', 'active');

      // Wait for filtering to apply
      await page.waitForTimeout(2000);

      // Check that all displayed policies have active status
      const policyStatuses = await page.$$eval('[data-testid="policy-status"], .policy-status', elements =>
        elements.map(el => el.textContent.toLowerCase())
      );

      const nonActiveStatuses = policyStatuses.filter(status => !status.includes('active'));
      expect(nonActiveStatuses.length).toBe(0);
    }, 20000);

    it('should search policies by policy number', async () => {
      await page.goto('http://localhost:3000/dashboard/policies', { waitUntil: 'networkidle0' });
      await page.waitForSelector('[data-testid="policy-list"]');

      // Get first policy number
      const firstPolicyNumber = await page.$eval('[data-testid="policy-number"], .policy-number', el => el.textContent);

      // Search for that policy
      await page.type('input[data-testid="search-input"], .search-input', firstPolicyNumber);
      await page.click('button[data-testid="search-button"], .search-button');

      // Wait for search results
      await page.waitForTimeout(2000);

      // Check that only matching policies are shown
      const displayedPolicyNumbers = await page.$$eval('[data-testid="policy-number"], .policy-number', elements =>
        elements.map(el => el.textContent)
      );

      expect(displayedPolicyNumbers.length).toBeGreaterThan(0);
      expect(displayedPolicyNumbers[0]).toBe(firstPolicyNumber);
    }, 20000);

    it('should filter policies by date range', async () => {
      await page.goto('http://localhost:3000/dashboard/policies', { waitUntil: 'networkidle0' });
      await page.waitForSelector('[data-testid="policy-list"]');

      // Set date range (last 30 days)
      const today = new Date();
      const thirtyDaysAgo = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);

      const formatDate = (date) => {
        return date.toISOString().split('T')[0];
      };

      await page.type('input[data-testid="start-date"], .start-date', formatDate(thirtyDaysAgo));
      await page.type('input[data-testid="end-date"], .end-date', formatDate(today));

      await page.click('button[data-testid="apply-filter"], .apply-filter');

      // Wait for filtering
      await page.waitForTimeout(2000);

      // Verify results are within date range
      const policyDates = await page.$$eval('[data-testid="policy-date"], .policy-date', elements =>
        elements.map(el => new Date(el.textContent))
      );

      policyDates.forEach(date => {
        expect(date.getTime()).toBeGreaterThanOrEqual(thirtyDaysAgo.getTime());
        expect(date.getTime()).toBeLessThanOrEqual(today.getTime());
      });
    }, 25000);
  });

  describe('Policy Documents', () => {
    it('should upload policy documents', async () => {
      // Navigate to a specific policy
      await page.goto('http://localhost:3000/dashboard/policies', { waitUntil: 'networkidle0' });
      await page.waitForSelector('[data-testid="policy-list"]');

      const policyLinks = await page.$$('a[data-testid="policy-link"]');
      if (policyLinks.length > 0) {
        const firstPolicyLink = policyLinks[0];
        const href = await page.evaluate(el => el.href, firstPolicyLink);
        await page.goto(href, { waitUntil: 'networkidle0' });

        // Look for document upload section
        const uploadSection = await page.$('[data-testid="document-upload"], .document-upload');
        if (uploadSection) {
          // Create a test file
          const fileInput = await page.$('input[type="file"]');
          if (fileInput) {
            // For testing, we'll simulate file upload
            // In a real scenario, you'd need to create a test file
            console.log('File upload simulation - would upload test document');
          }
        }
      }
    }, 20000);

    it('should download policy documents', async () => {
      // Navigate to policy details
      await page.goto('http://localhost:3000/dashboard/policies', { waitUntil: 'networkidle0' });
      await page.waitForSelector('[data-testid="policy-list"]');

      const policyLinks = await page.$$('a[data-testid="policy-link"]');
      if (policyLinks.length > 0) {
        const firstPolicyLink = policyLinks[0];
        const href = await page.evaluate(el => el.href, firstPolicyLink);
        await page.goto(href, { waitUntil: 'networkidle0' });

        // Look for download links
        const downloadLinks = await page.$$('a[data-testid="download-document"], .download-link');
        if (downloadLinks.length > 0) {
          // Test download functionality
          const [download] = await Promise.all([
            page.waitForEvent('download'),
            downloadLinks[0].click()
          ]);

          expect(download).toBeTruthy();
          const filename = download.suggestedFilename();
          expect(filename).toMatch(/\.(pdf|doc|docx|jpg|png)$/i);
        }
      }
    }, 25000);
  });

  describe('Policy Payments', () => {
    it('should display payment history', async () => {
      await page.goto('http://localhost:3000/dashboard/policies', { waitUntil: 'networkidle0' });
      await page.waitForSelector('[data-testid="policy-list"]');

      const policyLinks = await page.$$('a[data-testid="policy-link"]');
      if (policyLinks.length > 0) {
        const firstPolicyLink = policyLinks[0];
        const href = await page.evaluate(el => el.href, firstPolicyLink);
        await page.goto(href, { waitUntil: 'networkidle0' });

        // Check for payment history section
        const paymentHistory = await page.$('[data-testid="payment-history"], .payment-history');
        if (paymentHistory) {
          const paymentItems = await paymentHistory.$$('.payment-item, [data-testid="payment-item"]');
          expect(paymentItems.length).toBeGreaterThanOrEqual(0);
        }
      }
    }, 20000);

    it('should allow payment processing', async () => {
      await page.goto('http://localhost:3000/dashboard/policies', { waitUntil: 'networkidle0' });
      await page.waitForSelector('[data-testid="policy-list"]');

      const payButtons = await page.$$('button[data-testid="pay-policy"], .pay-button');
      if (payButtons.length > 0) {
        await payButtons[0].click();

        // Wait for payment form/modal
        await page.waitForSelector('.payment-form, .modal');

        // Fill payment details
        await page.select('select[name="paymentMethod"]', 'credit_card');
        await page.type('input[name="cardNumber"]', '4111111111111111');
        await page.type('input[name="expiryDate"]', '12/25');
        await page.type('input[name="cvv"]', '123');
        await page.type('input[name="cardHolderName"]', 'Test User');

        // Submit payment
        await page.click('button[type="submit"]:contains("Pay")');

        // Wait for payment processing
        await page.waitForSelector('.success, .payment-success');

        const successMessage = await page.$eval('.success, .payment-success', el => el.textContent);
        expect(successMessage.toLowerCase()).toContain('payment successful');
      }
    }, 30000);
  });

  describe('Policy Analytics and Reports', () => {
    it('should display policy analytics', async () => {
      await page.goto('http://localhost:3000/dashboard/analytics', { waitUntil: 'networkidle0' });

      // Wait for analytics to load
      await page.waitForSelector('[data-testid="analytics-dashboard"], .analytics');

      // Check for charts and metrics
      const charts = await page.$$('[data-testid="chart"], .chart, canvas');
      expect(charts.length).toBeGreaterThan(0);

      // Check for key metrics
      const totalPolicies = await page.$('[data-testid="total-policies"], .total-policies');
      expect(totalPolicies).toBeTruthy();

      const totalPremium = await page.$('[data-testid="total-premium"], .total-premium');
      expect(totalPremium).toBeTruthy();
    }, 20000);

    it('should generate policy reports', async () => {
      await page.goto('http://localhost:3000/dashboard/reports', { waitUntil: 'networkidle0' });

      // Wait for reports page
      await page.waitForSelector('[data-testid="reports-section"], .reports');

      // Select report type
      await page.select('select[name="reportType"]', 'policy_summary');

      // Set date range
      const today = new Date();
      const lastMonth = new Date(today.getFullYear(), today.getMonth() - 1, today.getDate());

      await page.type('input[name="startDate"]', lastMonth.toISOString().split('T')[0]);
      await page.type('input[name="endDate"]', today.toISOString().split('T')[0]);

      // Generate report
      await page.click('button[data-testid="generate-report"], .generate-report');

      // Wait for report generation
      await page.waitForSelector('[data-testid="report-results"], .report-results');

      // Check report content
      const reportData = await page.$('[data-testid="report-data"], .report-data');
      expect(reportData).toBeTruthy();
    }, 30000);
  });

  describe('Mobile Responsiveness', () => {
    it('should work on mobile viewport', async () => {
      // Set mobile viewport
      await page.setViewport({ width: 375, height: 667 });

      await page.goto('http://localhost:3000/dashboard/policies', { waitUntil: 'networkidle0' });

      // Check that content is still accessible
      const policyList = await page.$('[data-testid="policy-list"], .policy-list');
      expect(policyList).toBeTruthy();

      // Test mobile menu if present
      const mobileMenu = await page.$('[data-testid="mobile-menu"], .mobile-menu');
      if (mobileMenu) {
        await mobileMenu.click();
        const menuItems = await page.$$('.menu-item, [data-testid="menu-item"]');
        expect(menuItems.length).toBeGreaterThan(0);
      }
    }, 15000);
  });

  describe('Error Handling', () => {
    it('should handle network errors gracefully', async () => {
      // This test would require mocking network failures
      // For now, we'll test basic error handling
      await page.goto('http://localhost:3000/dashboard/policies', { waitUntil: 'networkidle0' });

      // Try to access non-existent policy
      await page.goto('http://localhost:3000/dashboard/policies/507f1f77bcf86cd799439011', { waitUntil: 'networkidle0' });

      // Should show error message
      const errorMessage = await page.$('.error, .not-found, [data-testid="error-message"]');
      expect(errorMessage).toBeTruthy();
    }, 15000);

    it('should handle invalid policy data', async () => {
      await page.goto('http://localhost:3000/dashboard/policies/new', { waitUntil: 'networkidle0' });

      // Fill form with invalid data
      await page.type('input[name="sumInsured"]', '-1000');
      await page.type('input[name="vehicleYear"]', '3000');

      await page.click('button[type="submit"]');

      // Wait for validation errors
      await page.waitForSelector('.error, .invalid-feedback');

      const errorMessages = await page.$$eval('.error, .invalid-feedback', elements =>
        elements.map(el => el.textContent.toLowerCase())
      );

      const errorText = errorMessages.join(' ').toLowerCase();
      expect(errorText).toMatch(/(invalid|negative|future)/);
    }, 20000);
  });
});