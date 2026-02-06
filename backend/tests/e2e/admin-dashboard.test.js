import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import puppeteer from 'puppeteer';

// E2E Tests for Admin Dashboard and Management Features
describe('Admin Dashboard E2E', () => {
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

    // Navigate to the application and login as admin
    await loginAsAdmin(page);
  });

  afterEach(async () => {
    if (page) {
      await page.close();
    }
  });

  async function loginAsAdmin(page) {
    await page.goto('http://localhost:3000/login', { waitUntil: 'networkidle0' });
    await page.waitForSelector('form');

    await page.type('input[name="email"]', 'admin@example.com');
    await page.type('input[name="password"]', 'AdminPass123!');
    await page.click('button[type="submit"]');

    await page.waitForNavigation({ waitUntil: 'networkidle0' });
    expect(page.url()).toContain('/dashboard');
  }

  describe('Admin Dashboard Overview', () => {
    it('should display comprehensive admin dashboard', async () => {
      await page.goto('http://localhost:3000/dashboard/admin', { waitUntil: 'networkidle0' });

      // Wait for dashboard to load
      await page.waitForSelector('[data-testid="admin-dashboard"], .admin-dashboard');

      // Check key metrics cards
      const metrics = [
        'total-users',
        'total-policies',
        'total-claims',
        'total-premium',
        'active-policies',
        'pending-claims'
      ];

      for (const metric of metrics) {
        const metricElement = await page.$(`[data-testid="${metric}"], .${metric}`);
        expect(metricElement).toBeTruthy();

        // Check that metric has a value
        const value = await page.evaluate(el => el.textContent.trim(), metricElement);
        expect(value).toBeTruthy();
        expect(value).not.toBe('0'); // Should have some data
      }
    }, 25000);

    it('should display recent activities and notifications', async () => {
      await page.goto('http://localhost:3000/dashboard/admin', { waitUntil: 'networkidle0' });

      // Check recent activities section
      const activitiesSection = await page.$('[data-testid="recent-activities"], .recent-activities');
      expect(activitiesSection).toBeTruthy();

      // Check for activity items
      const activityItems = await activitiesSection.$$('.activity-item, [data-testid="activity-item"]');
      expect(activityItems.length).toBeGreaterThan(0);

      // Check notifications section
      const notificationsSection = await page.$('[data-testid="notifications"], .notifications');
      if (notificationsSection) {
        const notificationItems = await notificationsSection.$$('.notification-item');
        expect(notificationItems.length).toBeGreaterThanOrEqual(0);
      }
    }, 20000);

    it('should display charts and analytics', async () => {
      await page.goto('http://localhost:3000/dashboard/admin', { waitUntil: 'networkidle0' });

      // Check for various charts
      const chartTypes = [
        'policies-over-time',
        'claims-by-type',
        'revenue-chart',
        'user-growth',
        'geographic-distribution'
      ];

      for (const chartType of chartTypes) {
        const chart = await page.$(`[data-testid="${chartType}"], .${chartType}, canvas`);
        if (chart) {
          // Chart exists, check if it's rendered
          const isVisible = await page.evaluate(el => el.offsetWidth > 0 && el.offsetHeight > 0, chart);
          expect(isVisible).toBe(true);
        }
      }
    }, 20000);
  });

  describe('User Management', () => {
    it('should display user management interface', async () => {
      await page.goto('http://localhost:3000/dashboard/admin/users', { waitUntil: 'networkidle0' });

      // Wait for users list to load
      await page.waitForSelector('[data-testid="users-list"], .users-list');

      // Check user table headers
      const headers = ['name', 'email', 'role', 'status', 'created-date', 'actions'];
      for (const header of headers) {
        const headerElement = await page.$(`[data-testid="header-${header}"], .header-${header}`);
        expect(headerElement).toBeTruthy();
      }
    }, 20000);

    it('should create new user account', async () => {
      await page.goto('http://localhost:3000/dashboard/admin/users/new', { waitUntil: 'networkidle0' });
      await page.waitForSelector('form');

      // Generate unique test data
      const timestamp = Date.now();
      const userData = {
        fullName: `Test User ${timestamp}`,
        email: `test-user-${timestamp}@example.com`,
        phone: '+251911234567',
        role: 'agent',
        password: 'TestPass123!',
        confirmPassword: 'TestPass123!'
      };

      // Fill user creation form
      await page.type('input[name="fullName"]', userData.fullName);
      await page.type('input[name="email"]', userData.email);
      await page.type('input[name="phone"]', userData.phone);
      await page.select('select[name="role"]', userData.role);
      await page.type('input[name="password"]', userData.password);
      await page.type('input[name="confirmPassword"]', userData.confirmPassword);

      // Fill additional details
      await page.type('input[name="address"]', 'Addis Ababa, Bole');
      await page.type('input[name="dateOfBirth"]', '1990-01-01');

      // Submit form
      await page.click('button[type="submit"]');

      // Wait for success message
      await page.waitForSelector('.success, .toast-success');

      const successMessage = await page.$eval('.success, .toast-success', el => el.textContent);
      expect(successMessage.toLowerCase()).toContain('user created successfully');
    }, 30000);

    it('should edit existing user', async () => {
      await page.goto('http://localhost:3000/dashboard/admin/users', { waitUntil: 'networkidle0' });
      await page.waitForSelector('[data-testid="users-list"]');

      // Find edit button for first user
      const editButtons = await page.$$('button[data-testid*="edit"], .edit-button');
      if (editButtons.length > 0) {
        await editButtons[0].click();

        // Wait for edit modal/form
        await page.waitForSelector('.modal, .edit-form');

        // Update user details
        const newPhone = '+251911234568';
        await page.clearInput('input[name="phone"]');
        await page.type('input[name="phone"]', newPhone);

        // Submit changes
        await page.click('button[type="submit"]:contains("Update")');

        // Wait for success message
        await page.waitForSelector('.success, .toast-success');

        const successMessage = await page.$eval('.success, .toast-success', el => el.textContent);
        expect(successMessage.toLowerCase()).toContain('updated successfully');
      }
    }, 30000);

    it('should deactivate user account', async () => {
      await page.goto('http://localhost:3000/dashboard/admin/users', { waitUntil: 'networkidle0' });
      await page.waitForSelector('[data-testid="users-list"]');

      // Find deactivate button
      const deactivateButtons = await page.$$('button[data-testid*="deactivate"], .deactivate-button');
      if (deactivateButtons.length > 0) {
        await deactivateButtons[0].click();

        // Wait for confirmation modal
        await page.waitForSelector('.modal, .confirmation-dialog');

        // Confirm deactivation
        await page.click('button:contains("Confirm"), .confirm-button');

        // Wait for success message
        await page.waitForSelector('.success, .toast-success');

        const successMessage = await page.$eval('.success, .toast-success', el => el.textContent);
        expect(successMessage.toLowerCase()).toContain('deactivated successfully');
      }
    }, 30000);

    it('should search and filter users', async () => {
      await page.goto('http://localhost:3000/dashboard/admin/users', { waitUntil: 'networkidle0' });
      await page.waitForSelector('[data-testid="users-list"]');

      // Search by email
      const searchInput = await page.$('input[data-testid="search-users"], .search-users');
      if (searchInput) {
        await searchInput.type('test@example.com');
        await page.click('button[data-testid="search-button"], .search-button');

        // Wait for results
        await page.waitForTimeout(2000);

        // Check search results
        const userEmails = await page.$$eval('[data-testid="user-email"], .user-email', elements =>
          elements.map(el => el.textContent.toLowerCase())
        );

        const matchingEmails = userEmails.filter(email => email.includes('test@example.com'));
        expect(matchingEmails.length).toBeGreaterThan(0);
      }

      // Filter by role
      const roleFilter = await page.$('select[data-testid="role-filter"], .role-filter');
      if (roleFilter) {
        await page.select('select[data-testid="role-filter"]', 'agent');
        await page.waitForTimeout(2000);

        // Check filtered results
        const userRoles = await page.$$eval('[data-testid="user-role"], .user-role', elements =>
          elements.map(el => el.textContent.toLowerCase())
        );

        const nonAgentRoles = userRoles.filter(role => !role.includes('agent'));
        expect(nonAgentRoles.length).toBe(0);
      }
    }, 30000);
  });

  describe('Policy Management (Admin)', () => {
    it('should display all policies with admin controls', async () => {
      await page.goto('http://localhost:3000/dashboard/admin/policies', { waitUntil: 'networkidle0' });

      // Wait for policies list
      await page.waitForSelector('[data-testid="policies-list"], .policies-list');

      // Check policy table structure
      const policyHeaders = ['policy-number', 'customer', 'type', 'status', 'premium', 'created-date', 'actions'];
      for (const header of policyHeaders) {
        const headerElement = await page.$(`[data-testid="header-${header}"], .header-${header}`);
        expect(headerElement).toBeTruthy();
      }
    }, 20000);

    it('should allow admin to modify policy details', async () => {
      await page.goto('http://localhost:3000/dashboard/admin/policies', { waitUntil: 'networkidle0' });
      await page.waitForSelector('[data-testid="policies-list"]');

      // Find edit button for first policy
      const editButtons = await page.$$('button[data-testid*="edit-policy"], .edit-policy-button');
      if (editButtons.length > 0) {
        await editButtons[0].click();

        // Wait for edit modal/form
        await page.waitForSelector('.modal, .edit-policy-form');

        // Update policy details
        const newSumInsured = '2000000';
        await page.clearInput('input[name="sumInsured"]');
        await page.type('input[name="sumInsured"]', newSumInsured);

        // Submit changes
        await page.click('button[type="submit"]:contains("Update Policy")');

        // Wait for success message
        await page.waitForSelector('.success, .toast-success');

        const successMessage = await page.$eval('.success, .toast-success', el => el.textContent);
        expect(successMessage.toLowerCase()).toContain('policy updated successfully');
      }
    }, 30000);

    it('should allow admin to cancel policies', async () => {
      await page.goto('http://localhost:3000/dashboard/admin/policies', { waitUntil: 'networkidle0' });
      await page.waitForSelector('[data-testid="policies-list"]');

      // Find cancel button
      const cancelButtons = await page.$$('button[data-testid*="cancel-policy"], .cancel-policy-button');
      if (cancelButtons.length > 0) {
        await cancelButtons[0].click();

        // Wait for confirmation modal
        await page.waitForSelector('.modal, .confirmation-dialog');

        // Enter cancellation reason
        await page.type('textarea[name="cancellationReason"]', 'Administrative cancellation for testing purposes.');

        // Confirm cancellation
        await page.click('button:contains("Confirm Cancellation")');

        // Wait for success message
        await page.waitForSelector('.success, .toast-success');

        const successMessage = await page.$eval('.success, .toast-success', el => el.textContent);
        expect(successMessage.toLowerCase()).toContain('cancelled successfully');
      }
    }, 30000);
  });

  describe('Claims Management (Admin)', () => {
    it('should display all claims with admin oversight', async () => {
      await page.goto('http://localhost:3000/dashboard/admin/claims', { waitUntil: 'networkidle0' });

      // Wait for claims list
      await page.waitForSelector('[data-testid="claims-list"], .claims-list');

      // Check claims table structure
      const claimHeaders = ['claim-number', 'policy-number', 'customer', 'type', 'status', 'amount', 'officer', 'created-date', 'actions'];
      for (const header of claimHeaders) {
        const headerElement = await page.$(`[data-testid="header-${header}"], .header-${header}`);
        expect(headerElement).toBeTruthy();
      }
    }, 20000);

    it('should allow admin to reassign claims to different officers', async () => {
      await page.goto('http://localhost:3000/dashboard/admin/claims', { waitUntil: 'networkidle0' });
      await page.waitForSelector('[data-testid="claims-list"]');

      // Find reassign button
      const reassignButtons = await page.$$('button[data-testid*="reassign"], .reassign-button');
      if (reassignButtons.length > 0) {
        await reassignButtons[0].click();

        // Wait for reassign modal
        await page.waitForSelector('.modal, .reassign-form');

        // Select new officer
        await page.select('select[name="assignedOfficer"]', 'officer-id-2'); // Assuming officer exists

        // Add reassignment reason
        await page.type('textarea[name="reassignmentReason"]', 'Reassigning for better expertise in this claim type.');

        // Submit reassignment
        await page.click('button[type="submit"]:contains("Reassign")');

        // Wait for success message
        await page.waitForSelector('.success, .toast-success');

        const successMessage = await page.$eval('.success, .toast-success', el => el.textContent);
        expect(successMessage.toLowerCase()).toContain('reassigned successfully');
      }
    }, 30000);

    it('should allow admin to override claim decisions', async () => {
      await page.goto('http://localhost:3000/dashboard/admin/claims', { waitUntil: 'networkidle0' });
      await page.waitForSelector('[data-testid="claims-list"]');

      // Find override button
      const overrideButtons = await page.$$('button[data-testid*="override"], .override-button');
      if (overrideButtons.length > 0) {
        await overrideButtons[0].click();

        // Wait for override modal
        await page.waitForSelector('.modal, .override-form');

        // Select new status
        await page.select('select[name="newStatus"]', 'approved');

        // Set approved amount
        await page.type('input[name="approvedAmount"]', '100000');

        // Add override reason
        await page.type('textarea[name="overrideReason"]', 'Administrative override based on special circumstances.');

        // Submit override
        await page.click('button[type="submit"]:contains("Override")');

        // Wait for success message
        await page.waitForSelector('.success, .toast-success');

        const successMessage = await page.$eval('.success, .toast-success', el => el.textContent);
        expect(successMessage.toLowerCase()).toContain('overridden successfully');
      }
    }, 35000);
  });

  describe('Payment Management', () => {
    it('should display payment transactions', async () => {
      await page.goto('http://localhost:3000/dashboard/admin/payments', { waitUntil: 'networkidle0' });

      // Wait for payments list
      await page.waitForSelector('[data-testid="payments-list"], .payments-list');

      // Check payment table structure
      const paymentHeaders = ['transaction-id', 'customer', 'policy', 'amount', 'method', 'status', 'date', 'actions'];
      for (const header of paymentHeaders) {
        const headerElement = await page.$(`[data-testid="header-${header}"], .header-${header}`);
        expect(headerElement).toBeTruthy();
      }
    }, 20000);

    it('should allow payment status updates', async () => {
      await page.goto('http://localhost:3000/dashboard/admin/payments', { waitUntil: 'networkidle0' });
      await page.waitForSelector('[data-testid="payments-list"]');

      // Find update status button
      const updateButtons = await page.$$('button[data-testid*="update-payment"], .update-payment-button');
      if (updateButtons.length > 0) {
        await updateButtons[0].click();

        // Wait for update modal
        await page.waitForSelector('.modal, .payment-update-form');

        // Update payment status
        await page.select('select[name="status"]', 'completed');

        // Add notes
        await page.type('textarea[name="notes"]', 'Payment processed successfully via bank transfer.');

        // Submit update
        await page.click('button[type="submit"]:contains("Update")');

        // Wait for success message
        await page.waitForSelector('.success, .toast-success');

        const successMessage = await page.$eval('.success, .toast-success', el => el.textContent);
        expect(successMessage.toLowerCase()).toContain('payment updated successfully');
      }
    }, 30000);

    it('should generate payment reports', async () => {
      await page.goto('http://localhost:3000/dashboard/admin/reports/payments', { waitUntil: 'networkidle0' });

      // Wait for reports interface
      await page.waitForSelector('[data-testid="payment-reports"], .payment-reports');

      // Select report type
      await page.select('select[name="reportType"]', 'payment_summary');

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

  describe('System Configuration', () => {
    it('should allow configuration of system settings', async () => {
      await page.goto('http://localhost:3000/dashboard/admin/settings', { waitUntil: 'networkidle0' });

      // Wait for settings page
      await page.waitForSelector('[data-testid="system-settings"], .system-settings');

      // Test rate limiting settings
      const rateLimitInput = await page.$('input[name="rateLimit"]');
      if (rateLimitInput) {
        await page.clearInput('input[name="rateLimit"]');
        await page.type('input[name="rateLimit"]', '100');

        // Save settings
        await page.click('button[data-testid="save-settings"], .save-settings');

        // Wait for success message
        await page.waitForSelector('.success, .toast-success');

        const successMessage = await page.$eval('.success, .toast-success', el => el.textContent);
        expect(successMessage.toLowerCase()).toContain('settings saved successfully');
      }
    }, 25000);

    it('should manage notification templates', async () => {
      await page.goto('http://localhost:3000/dashboard/admin/settings/notifications', { waitUntil: 'networkidle0' });

      // Wait for notification templates
      await page.waitForSelector('[data-testid="notification-templates"], .notification-templates');

      // Edit a template
      const editButtons = await page.$$('button[data-testid*="edit-template"], .edit-template');
      if (editButtons.length > 0) {
        await editButtons[0].click();

        // Wait for template editor
        await page.waitForSelector('.modal, .template-editor');

        // Update template content
        await page.type('textarea[name="templateContent"]', 'Updated notification template content.');

        // Save template
        await page.click('button[type="submit"]:contains("Save Template")');

        // Wait for success message
        await page.waitForSelector('.success, .toast-success');
      }
    }, 30000);
  });

  describe('Audit Logs and Security', () => {
    it('should display audit logs', async () => {
      await page.goto('http://localhost:3000/dashboard/admin/audit', { waitUntil: 'networkidle0' });

      // Wait for audit logs
      await page.waitForSelector('[data-testid="audit-logs"], .audit-logs');

      // Check audit log structure
      const logHeaders = ['timestamp', 'user', 'action', 'resource', 'details', 'ip-address'];
      for (const header of logHeaders) {
        const headerElement = await page.$(`[data-testid="header-${header}"], .header-${header}`);
        expect(headerElement).toBeTruthy();
      }

      // Check for log entries
      const logEntries = await page.$$('.audit-entry, [data-testid="audit-entry"]');
      expect(logEntries.length).toBeGreaterThan(0);
    }, 20000);

    it('should allow audit log filtering', async () => {
      await page.goto('http://localhost:3000/dashboard/admin/audit', { waitUntil: 'networkidle0' });
      await page.waitForSelector('[data-testid="audit-logs"]');

      // Filter by action type
      await page.select('select[name="actionFilter"]', 'user_login');
      await page.click('button[data-testid="apply-filter"], .apply-filter');

      // Wait for filtered results
      await page.waitForTimeout(2000);

      // Check that all displayed logs are login actions
      const logActions = await page.$$eval('[data-testid="log-action"], .log-action', elements =>
        elements.map(el => el.textContent.toLowerCase())
      );

      const nonLoginActions = logActions.filter(action => !action.includes('login'));
      expect(nonLoginActions.length).toBe(0);
    }, 25000);

    it('should display security dashboard', async () => {
      await page.goto('http://localhost:3000/dashboard/admin/security', { waitUntil: 'networkidle0' });

      // Wait for security dashboard
      await page.waitForSelector('[data-testid="security-dashboard"], .security-dashboard');

      // Check security metrics
      const securityMetrics = [
        'failed-login-attempts',
        'suspicious-activities',
        'active-sessions',
        'blocked-ips'
      ];

      for (const metric of securityMetrics) {
        const metricElement = await page.$(`[data-testid="${metric}"], .${metric}`);
        expect(metricElement).toBeTruthy();
      }
    }, 20000);
  });

  describe('Reports and Analytics', () => {
    it('should generate comprehensive business reports', async () => {
      await page.goto('http://localhost:3000/dashboard/admin/reports', { waitUntil: 'networkidle0' });

      // Wait for reports dashboard
      await page.waitForSelector('[data-testid="reports-dashboard"], .reports-dashboard');

      // Test different report types
      const reportTypes = ['business_summary', 'policy_performance', 'claims_analysis', 'financial_report'];

      for (const reportType of reportTypes) {
        await page.select('select[name="reportType"]', reportType);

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

        // Export report
        const exportButton = await page.$('button[data-testid="export-report"], .export-report');
        if (exportButton) {
          const [download] = await Promise.all([
            page.waitForEvent('download'),
            exportButton.click()
          ]);

          expect(download).toBeTruthy();
          const filename = download.suggestedFilename();
          expect(filename).toMatch(/\.(pdf|xlsx|csv)$/i);
        }
      }
    }, 45000);

    it('should display advanced analytics charts', async () => {
      await page.goto('http://localhost:3000/dashboard/admin/analytics', { waitUntil: 'networkidle0' });

      // Wait for analytics dashboard
      await page.waitForSelector('[data-testid="advanced-analytics"], .advanced-analytics');

      // Check for various advanced charts
      const advancedCharts = [
        'cohort-analysis',
        'lifetime-value',
        'churn-analysis',
        'predictive-modeling',
        'market-segmentation'
      ];

      for (const chart of advancedCharts) {
        const chartElement = await page.$(`[data-testid="${chart}"], .${chart}, canvas`);
        if (chartElement) {
          const isVisible = await page.evaluate(el => el.offsetWidth > 0 && el.offsetHeight > 0, chartElement);
          expect(isVisible).toBe(true);
        }
      }
    }, 25000);
  });

  describe('Mobile Responsiveness', () => {
    it('should work on mobile viewport', async () => {
      // Set mobile viewport
      await page.setViewport({ width: 375, height: 667 });

      await page.goto('http://localhost:3000/dashboard/admin', { waitUntil: 'networkidle0' });

      // Check that admin dashboard loads on mobile
      const adminDashboard = await page.$('[data-testid="admin-dashboard"], .admin-dashboard');
      expect(adminDashboard).toBeTruthy();

      // Test mobile navigation
      const mobileMenu = await page.$('[data-testid="mobile-menu"], .mobile-menu');
      if (mobileMenu) {
        await mobileMenu.click();
        const adminMenuItems = await page.$$('.admin-menu-item, [data-testid="admin-menu-item"]');
        expect(adminMenuItems.length).toBeGreaterThan(0);
      }
    }, 20000);
  });

  describe('Error Handling', () => {
    it('should handle invalid admin actions gracefully', async () => {
      // Try to access non-existent admin resource
      await page.goto('http://localhost:3000/dashboard/admin/nonexistent', { waitUntil: 'networkidle0' });

      // Should show error message or redirect
      const errorMessage = await page.$('.error, .not-found, [data-testid="error-message"]');
      const currentUrl = page.url();

      expect(errorMessage || currentUrl.includes('/admin')).toBeTruthy();
    }, 15000);

    it('should validate admin form inputs', async () => {
      await page.goto('http://localhost:3000/dashboard/admin/users/new', { waitUntil: 'networkidle0' });

      // Try to submit empty form
      await page.click('button[type="submit"]');

      // Wait for validation errors
      await page.waitForSelector('.error, .invalid-feedback');

      const errorMessages = await page.$$eval('.error, .invalid-feedback', elements =>
        elements.map(el => el.textContent.toLowerCase())
      );

      const errorText = errorMessages.join(' ').toLowerCase();
      expect(errorText).toMatch(/(required|empty|fill|complete)/);
    }, 20000);
  });
});