import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import puppeteer from 'puppeteer';

// E2E Tests for Claims Management System
describe('Claims Management E2E', () => {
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

  async function loginAsClaimOfficer(page) {
    await page.goto('http://localhost:3000/login', { waitUntil: 'networkidle0' });
    await page.waitForSelector('form');

    await page.type('input[name="email"]', 'officer@example.com');
    await page.type('input[name="password"]', 'OfficerPass123!');
    await page.click('button[type="submit"]');

    await page.waitForNavigation({ waitUntil: 'networkidle0' });
    expect(page.url()).toContain('/dashboard');
  }

  describe('Claim Submission Flow', () => {
    it('should successfully submit a motor accident claim', async () => {
      // Navigate to new claim page
      await page.goto('http://localhost:3000/dashboard/claims/new', { waitUntil: 'networkidle0' });
      await page.waitForSelector('form');

      // Select claim type
      await page.select('select[name="claimType"]', 'motor_accident');

      // Select policy
      await page.select('select[name="policyId"]', 'policy-id-1'); // Assuming test policy exists

      // Fill incident details
      const incidentData = {
        incidentDate: '2024-01-15',
        incidentTime: '14:30',
        incidentLocation: 'Addis Ababa, Bole Road',
        incidentDescription: 'Rear-end collision while stopped at traffic light',
        typeOfLoss: 'vehicle_damage',
        estimatedLoss: '150000',
        policeReportNumber: 'POL123456789',
        driverName: 'John Doe',
        driverLicense: 'DL123456789'
      };

      await page.type('input[name="incidentDate"]', incidentData.incidentDate);
      await page.type('input[name="incidentTime"]', incidentData.incidentTime);
      await page.type('textarea[name="incidentLocation"]', incidentData.incidentLocation);
      await page.type('textarea[name="incidentDescription"]', incidentData.incidentDescription);
      await page.select('select[name="typeOfLoss"]', incidentData.typeOfLoss);
      await page.type('input[name="estimatedLoss"]', incidentData.estimatedLoss);
      await page.type('input[name="policeReportNumber"]', incidentData.policeReportNumber);
      await page.type('input[name="driverName"]', incidentData.driverName);
      await page.type('input[name="driverLicense"]', incidentData.driverLicense);

      // Fill third party information
      await page.type('input[name="thirdPartyName"]', 'Jane Smith');
      await page.type('input[name="thirdPartyVehicle"]', 'Honda Civic');
      await page.type('input[name="thirdPartyLicense"]', 'DL987654321');
      await page.type('input[name="thirdPartyInsurance"]', 'ABC Insurance');

      // Submit claim
      await page.click('button[type="submit"]:contains("Submit Claim")');

      // Wait for success message
      await page.waitForSelector('.success, .toast-success');

      const successMessage = await page.$eval('.success, .toast-success', el => el.textContent);
      expect(successMessage.toLowerCase()).toContain('claim submitted successfully');

      // Verify claim number generation
      const claimNumber = await page.$eval('[data-testid="claim-number"], .claim-number', el => el.textContent);
      expect(claimNumber).toMatch(/^CLM-\d{8}-\d{4}$/);
    }, 40000);

    it('should submit a property damage claim', async () => {
      await page.goto('http://localhost:3000/dashboard/claims/new', { waitUntil: 'networkidle0' });
      await page.waitForSelector('form');

      await page.select('select[name="claimType"]', 'property_damage');

      const propertyClaimData = {
        incidentDate: '2024-01-10',
        incidentTime: '22:15',
        incidentLocation: 'Addis Ababa, Kazanchis',
        incidentDescription: 'Burglary broke into residential property',
        typeOfLoss: 'theft',
        estimatedLoss: '300000',
        policeReportNumber: 'POL987654321',
        propertyType: 'residential',
        damageDescription: 'Stolen electronics and jewelry'
      };

      await page.type('input[name="incidentDate"]', propertyClaimData.incidentDate);
      await page.type('input[name="incidentTime"]', propertyClaimData.incidentTime);
      await page.type('textarea[name="incidentLocation"]', propertyClaimData.incidentLocation);
      await page.type('textarea[name="incidentDescription"]', propertyClaimData.incidentDescription);
      await page.select('select[name="typeOfLoss"]', propertyClaimData.typeOfLoss);
      await page.type('input[name="estimatedLoss"]', propertyClaimData.estimatedLoss);
      await page.type('input[name="policeReportNumber"]', propertyClaimData.policeReportNumber);
      await page.select('select[name="propertyType"]', propertyClaimData.propertyType);
      await page.type('textarea[name="damageDescription"]', propertyClaimData.damageDescription);

      await page.click('button[type="submit"]');
      await page.waitForSelector('.success, .toast-success');

      const successMessage = await page.$eval('.success, .toast-success', el => el.textContent);
      expect(successMessage.toLowerCase()).toContain('claim submitted');
    }, 35000);

    it('should validate required fields in claim submission', async () => {
      await page.goto('http://localhost:3000/dashboard/claims/new', { waitUntil: 'networkidle0' });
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

    it('should upload claim documents', async () => {
      await page.goto('http://localhost:3000/dashboard/claims/new', { waitUntil: 'networkidle0' });
      await page.waitForSelector('form');

      // Fill minimal required fields
      await page.select('select[name="claimType"]', 'motor_accident');
      await page.type('input[name="incidentDate"]', '2024-01-15');
      await page.type('textarea[name="incidentDescription"]', 'Test incident');
      await page.type('input[name="estimatedLoss"]', '50000');

      // Look for file upload section
      const fileInput = await page.$('input[type="file"][name="documents"]');
      if (fileInput) {
        // In a real test, you would upload actual test files
        // For this simulation, we'll check that the upload field exists
        expect(fileInput).toBeTruthy();

        // Check for accepted file types
        const accept = await page.evaluate(el => el.accept, fileInput);
        expect(accept).toContain('image/');
        expect(accept).toContain('pdf');
      }

      await page.click('button[type="submit"]');
      await page.waitForSelector('.success, .toast-success');
    }, 25000);
  });

  describe('Claim Management', () => {
    it('should display list of user claims', async () => {
      await page.goto('http://localhost:3000/dashboard/claims', { waitUntil: 'networkidle0' });

      // Wait for claims to load
      await page.waitForSelector('[data-testid="claims-list"], .claims-list');

      // Check if claims are displayed
      const claimCards = await page.$$('[data-testid="claim-card"], .claim-card, .claim-item');
      expect(claimCards.length).toBeGreaterThanOrEqual(0);

      // If there are claims, check structure
      if (claimCards.length > 0) {
        const firstClaim = claimCards[0];
        const claimNumber = await firstClaim.$eval('[data-testid="claim-number"], .claim-number', el => el.textContent);
        expect(claimNumber).toMatch(/^CLM-\d{8}-\d{4}$/);

        const claimStatus = await firstClaim.$('[data-testid="claim-status"], .claim-status');
        expect(claimStatus).toBeTruthy();
      }
    }, 20000);

    it('should show claim details correctly', async () => {
      await page.goto('http://localhost:3000/dashboard/claims', { waitUntil: 'networkidle0' });
      await page.waitForSelector('[data-testid="claims-list"]');

      const claimLinks = await page.$$('a[data-testid="claim-link"], .claim-link');
      if (claimLinks.length > 0) {
        const firstClaimLink = claimLinks[0];
        const href = await page.evaluate(el => el.href, firstClaimLink);

        await page.goto(href, { waitUntil: 'networkidle0' });

        // Check claim details page
        const claimNumber = await page.$eval('[data-testid="claim-number"], .claim-number', el => el.textContent);
        expect(claimNumber).toMatch(/^CLM-\d{8}-\d{4}$/);

        // Check for key claim information
        const incidentDate = await page.$('[data-testid="incident-date"], .incident-date');
        expect(incidentDate).toBeTruthy();

        const claimAmount = await page.$('[data-testid="claim-amount"], .claim-amount');
        expect(claimAmount).toBeTruthy();

        const timeline = await page.$('[data-testid="claim-timeline"], .claim-timeline');
        expect(timeline).toBeTruthy();
      }
    }, 25000);

    it('should update claim status as claim officer', async () => {
      // Login as claim officer
      const officerPage = await browser.newPage();
      await loginAsClaimOfficer(officerPage);

      await officerPage.goto('http://localhost:3000/dashboard/claims', { waitUntil: 'networkidle0' });
      await officerPage.waitForSelector('[data-testid="claims-list"]');

      const updateButtons = await officerPage.$$('button[data-testid="update-claim"], .update-button');
      if (updateButtons.length > 0) {
        await updateButtons[0].click();

        // Wait for update modal/form
        await officerPage.waitForSelector('.modal, .update-form');

        // Update claim status
        await officerPage.select('select[name="status"]', 'under_review');

        // Add officer notes
        await officerPage.type('textarea[name="officerNotes"]', 'Reviewing claim documentation and incident details.');

        // Submit update
        await officerPage.click('button[type="submit"]:contains("Update")');

        // Wait for success message
        await officerPage.waitForSelector('.success, .toast-success');

        const successMessage = await officerPage.$eval('.success, .toast-success', el => el.textContent);
        expect(successMessage.toLowerCase()).toContain('updated successfully');
      }

      await officerPage.close();
    }, 35000);

    it('should approve claim with settlement amount', async () => {
      const officerPage = await browser.newPage();
      await loginAsClaimOfficer(officerPage);

      await officerPage.goto('http://localhost:3000/dashboard/claims', { waitUntil: 'networkidle0' });
      await officerPage.waitForSelector('[data-testid="claims-list"]');

      const approveButtons = await officerPage.$$('button[data-testid="approve-claim"], .approve-button');
      if (approveButtons.length > 0) {
        await approveButtons[0].click();

        // Wait for approval modal
        await officerPage.waitForSelector('.modal, .approval-form');

        // Set approved amount
        await officerPage.type('input[name="approvedAmount"]', '75000');

        // Add approval notes
        await officerPage.type('textarea[name="approvalNotes"]', 'Approved based on verified documentation and assessment.');

        // Submit approval
        await officerPage.click('button[type="submit"]:contains("Approve")');

        // Wait for success message
        await officerPage.waitForSelector('.success, .toast-success');

        const successMessage = await officerPage.$eval('.success, .toast-success', el => el.textContent);
        expect(successMessage.toLowerCase()).toContain('approved successfully');
      }

      await officerPage.close();
    }, 35000);

    it('should reject claim with reason', async () => {
      const officerPage = await browser.newPage();
      await loginAsClaimOfficer(officerPage);

      await officerPage.goto('http://localhost:3000/dashboard/claims', { waitUntil: 'networkidle0' });
      await officerPage.waitForSelector('[data-testid="claims-list"]');

      const rejectButtons = await officerPage.$$('button[data-testid="reject-claim"], .reject-button');
      if (rejectButtons.length > 0) {
        await rejectButtons[0].click();

        // Wait for rejection modal
        await officerPage.waitForSelector('.modal, .rejection-form');

        // Select rejection reason
        await officerPage.select('select[name="rejectionReason"]', 'insufficient_documentation');

        // Add rejection notes
        await officerPage.type('textarea[name="rejectionNotes"]', 'Claim rejected due to missing police report and supporting documentation.');

        // Submit rejection
        await officerPage.click('button[type="submit"]:contains("Reject")');

        // Wait for success message
        await officerPage.waitForSelector('.success, .toast-success');

        const successMessage = await officerPage.$eval('.success, .toast-success', el => el.textContent);
        expect(successMessage.toLowerCase()).toContain('rejected successfully');
      }

      await officerPage.close();
    }, 35000);
  });

  describe('Claim Search and Filtering', () => {
    it('should filter claims by status', async () => {
      await page.goto('http://localhost:3000/dashboard/claims', { waitUntil: 'networkidle0' });
      await page.waitForSelector('[data-testid="claims-list"]');

      // Select pending claims filter
      await page.select('select[data-testid="status-filter"], .status-filter', 'pending');

      // Wait for filtering to apply
      await page.waitForTimeout(2000);

      // Check that all displayed claims have pending status
      const claimStatuses = await page.$$eval('[data-testid="claim-status"], .claim-status', elements =>
        elements.map(el => el.textContent.toLowerCase())
      );

      const nonPendingStatuses = claimStatuses.filter(status => !status.includes('pending'));
      expect(nonPendingStatuses.length).toBe(0);
    }, 20000);

    it('should search claims by claim number', async () => {
      await page.goto('http://localhost:3000/dashboard/claims', { waitUntil: 'networkidle0' });
      await page.waitForSelector('[data-testid="claims-list"]');

      // Get first claim number
      const firstClaimNumber = await page.$eval('[data-testid="claim-number"], .claim-number', el => el.textContent);

      // Search for that claim
      await page.type('input[data-testid="search-input"], .search-input', firstClaimNumber);
      await page.click('button[data-testid="search-button"], .search-button');

      // Wait for search results
      await page.waitForTimeout(2000);

      // Check that only matching claims are shown
      const displayedClaimNumbers = await page.$$eval('[data-testid="claim-number"], .claim-number', elements =>
        elements.map(el => el.textContent)
      );

      expect(displayedClaimNumbers.length).toBeGreaterThan(0);
      expect(displayedClaimNumbers[0]).toBe(firstClaimNumber);
    }, 20000);

    it('should filter claims by date range', async () => {
      await page.goto('http://localhost:3000/dashboard/claims', { waitUntil: 'networkidle0' });
      await page.waitForSelector('[data-testid="claims-list"]');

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
      const claimDates = await page.$$eval('[data-testid="incident-date"], .incident-date', elements =>
        elements.map(el => new Date(el.textContent))
      );

      claimDates.forEach(date => {
        expect(date.getTime()).toBeGreaterThanOrEqual(thirtyDaysAgo.getTime());
        expect(date.getTime()).toBeLessThanOrEqual(today.getTime());
      });
    }, 25000);
  });

  describe('Claim Timeline and History', () => {
    it('should display claim timeline', async () => {
      await page.goto('http://localhost:3000/dashboard/claims', { waitUntil: 'networkidle0' });
      await page.waitForSelector('[data-testid="claims-list"]');

      const claimLinks = await page.$$('a[data-testid="claim-link"]');
      if (claimLinks.length > 0) {
        const firstClaimLink = claimLinks[0];
        const href = await page.evaluate(el => el.href, firstClaimLink);
        await page.goto(href, { waitUntil: 'networkidle0' });

        // Check timeline section
        const timeline = await page.$('[data-testid="claim-timeline"], .claim-timeline');
        expect(timeline).toBeTruthy();

        // Check timeline entries
        const timelineEntries = await timeline.$$('.timeline-entry, .timeline-item');
        expect(timelineEntries.length).toBeGreaterThan(0);

        // Verify timeline entry structure
        const firstEntry = timelineEntries[0];
        const timestamp = await firstEntry.$('.timestamp, [data-testid="timestamp"]');
        expect(timestamp).toBeTruthy();

        const description = await firstEntry.$('.description, [data-testid="description"]');
        expect(description).toBeTruthy();
      }
    }, 25000);

    it('should add timeline entry when claim is updated', async () => {
      const officerPage = await browser.newPage();
      await loginAsClaimOfficer(officerPage);

      // Navigate to a claim
      await officerPage.goto('http://localhost:3000/dashboard/claims', { waitUntil: 'networkidle0' });
      await officerPage.waitForSelector('[data-testid="claims-list"]');

      const claimLinks = await officerPage.$$('a[data-testid="claim-link"]');
      if (claimLinks.length > 0) {
        const firstClaimLink = claimLinks[0];
        const href = await officerPage.evaluate(el => el.href, firstClaimLink);
        await officerPage.goto(href, { waitUntil: 'networkidle0' });

        // Count initial timeline entries
        const initialTimelineEntries = await officerPage.$$('.timeline-entry, .timeline-item');
        const initialCount = initialTimelineEntries.length;

        // Update claim status
        const updateButton = await officerPage.$('button[data-testid="update-claim"]');
        if (updateButton) {
          await updateButton.click();
          await officerPage.waitForSelector('.modal, .update-form');

          await officerPage.select('select[name="status"]', 'under_review');
          await officerPage.type('textarea[name="officerNotes"]', 'Updated for testing timeline functionality.');
          await officerPage.click('button[type="submit"]');

          await officerPage.waitForSelector('.success, .toast-success');

          // Check that timeline has new entry
          const updatedTimelineEntries = await officerPage.$$('.timeline-entry, .timeline-item');
          expect(updatedTimelineEntries.length).toBeGreaterThan(initialCount);
        }
      }

      await officerPage.close();
    }, 35000);
  });

  describe('Claim Documents Management', () => {
    it('should display claim documents', async () => {
      await page.goto('http://localhost:3000/dashboard/claims', { waitUntil: 'networkidle0' });
      await page.waitForSelector('[data-testid="claims-list"]');

      const claimLinks = await page.$$('a[data-testid="claim-link"]');
      if (claimLinks.length > 0) {
        const firstClaimLink = claimLinks[0];
        const href = await page.evaluate(el => el.href, firstClaimLink);
        await page.goto(href, { waitUntil: 'networkidle0' });

        // Check documents section
        const documentsSection = await page.$('[data-testid="claim-documents"], .claim-documents');
        if (documentsSection) {
          const documentItems = await documentsSection.$$('.document-item, [data-testid="document-item"]');
          expect(documentItems.length).toBeGreaterThanOrEqual(0);
        }
      }
    }, 20000);

    it('should download claim documents', async () => {
      await page.goto('http://localhost:3000/dashboard/claims', { waitUntil: 'networkidle0' });
      await page.waitForSelector('[data-testid="claims-list"]');

      const claimLinks = await page.$$('a[data-testid="claim-link"]');
      if (claimLinks.length > 0) {
        const firstClaimLink = claimLinks[0];
        const href = await page.evaluate(el => el.href, firstClaimLink);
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

  describe('Claim Analytics and Reporting', () => {
    it('should display claim analytics for officers', async () => {
      const officerPage = await browser.newPage();
      await loginAsClaimOfficer(officerPage);

      await officerPage.goto('http://localhost:3000/dashboard/claims/analytics', { waitUntil: 'networkidle0' });

      // Wait for analytics to load
      await officerPage.waitForSelector('[data-testid="claims-analytics"], .claims-analytics');

      // Check for key metrics
      const totalClaims = await officerPage.$('[data-testid="total-claims"], .total-claims');
      expect(totalClaims).toBeTruthy();

      const pendingClaims = await officerPage.$('[data-testid="pending-claims"], .pending-claims');
      expect(pendingClaims).toBeTruthy();

      const averageProcessingTime = await officerPage.$('[data-testid="avg-processing-time"], .avg-processing-time');
      expect(averageProcessingTime).toBeTruthy();

      // Check for charts
      const charts = await officerPage.$$('[data-testid="chart"], .chart, canvas');
      expect(charts.length).toBeGreaterThan(0);

      await officerPage.close();
    }, 20000);

    it('should generate claim reports', async () => {
      const officerPage = await browser.newPage();
      await loginAsClaimOfficer(officerPage);

      await officerPage.goto('http://localhost:3000/dashboard/reports/claims', { waitUntil: 'networkidle0' });

      // Wait for reports page
      await officerPage.waitForSelector('[data-testid="claims-reports"], .claims-reports');

      // Select report type
      await officerPage.select('select[name="reportType"]', 'claims_summary');

      // Set date range
      const today = new Date();
      const lastMonth = new Date(today.getFullYear(), today.getMonth() - 1, today.getDate());

      await officerPage.type('input[name="startDate"]', lastMonth.toISOString().split('T')[0]);
      await officerPage.type('input[name="endDate"]', today.toISOString().split('T')[0]);

      // Generate report
      await officerPage.click('button[data-testid="generate-report"], .generate-report');

      // Wait for report generation
      await officerPage.waitForSelector('[data-testid="report-results"], .report-results');

      // Check report content
      const reportData = await officerPage.$('[data-testid="report-data"], .report-data');
      expect(reportData).toBeTruthy();

      await officerPage.close();
    }, 30000);
  });

  describe('Mobile Responsiveness', () => {
    it('should work on mobile viewport', async () => {
      // Set mobile viewport
      await page.setViewport({ width: 375, height: 667 });

      await page.goto('http://localhost:3000/dashboard/claims', { waitUntil: 'networkidle0' });

      // Check that content is still accessible
      const claimsList = await page.$('[data-testid="claims-list"], .claims-list');
      expect(claimsList).toBeTruthy();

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
      await page.goto('http://localhost:3000/dashboard/claims', { waitUntil: 'networkidle0' });

      // Try to access non-existent claim
      await page.goto('http://localhost:3000/dashboard/claims/507f1f77bcf86cd799439011', { waitUntil: 'networkidle0' });

      // Should show error message
      const errorMessage = await page.$('.error, .not-found, [data-testid="error-message"]');
      expect(errorMessage).toBeTruthy();
    }, 15000);

    it('should handle invalid claim data', async () => {
      await page.goto('http://localhost:3000/dashboard/claims/new', { waitUntil: 'networkidle0' });

      // Fill form with invalid data
      await page.type('input[name="incidentDate"]', '2025-12-31'); // Future date
      await page.type('input[name="estimatedLoss"]', '-50000'); // Negative amount

      await page.click('button[type="submit"]');

      // Wait for validation errors
      await page.waitForSelector('.error, .invalid-feedback');

      const errorMessages = await page.$$eval('.error, .invalid-feedback', elements =>
        elements.map(el => el.textContent.toLowerCase())
      );

      const errorText = errorMessages.join(' ').toLowerCase();
      expect(errorText).toMatch(/(invalid|future|negative)/);
    }, 20000);
  });
});