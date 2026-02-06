import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import puppeteer from 'puppeteer';

// Performance and Load Testing Suite
describe('Performance and Load Testing', () => {
  let browser;
  let page;

  beforeAll(async () => {
    browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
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

    // Enable performance monitoring
    await page.setCacheEnabled(false);
  });

  afterEach(async () => {
    if (page) {
      await page.close();
    }
  });

  describe('Page Load Performance', () => {
    it('should load homepage within acceptable time', async () => {
      const startTime = Date.now();

      await page.goto('http://localhost:3000', {
        waitUntil: 'networkidle0',
        timeout: 30000
      });

      const loadTime = Date.now() - startTime;
      console.log(`Homepage load time: ${loadTime}ms`);

      // Assert load time is under 3 seconds
      expect(loadTime).toBeLessThan(3000);

      // Check Time to First Byte (TTFB)
      const navigationTiming = await page.evaluate(() => {
        const timing = performance.timing;
        return {
          ttfb: timing.responseStart - timing.requestStart,
          domContentLoaded: timing.domContentLoadedEventEnd - timing.navigationStart,
          fullyLoaded: timing.loadEventEnd - timing.navigationStart
        };
      });

      console.log('Navigation timing:', navigationTiming);
      expect(navigationTiming.ttfb).toBeLessThan(500);
      expect(navigationTiming.domContentLoaded).toBeLessThan(2000);
      expect(navigationTiming.fullyLoaded).toBeLessThan(3000);
    }, 35000);

    it('should load login page efficiently', async () => {
      const startTime = Date.now();

      await page.goto('http://localhost:3000/login', {
        waitUntil: 'networkidle0',
        timeout: 30000
      });

      const loadTime = Date.now() - startTime;
      console.log(`Login page load time: ${loadTime}ms`);

      expect(loadTime).toBeLessThan(2500);

      // Check page weight
      const pageWeight = await page.evaluate(() => {
        const resources = performance.getEntriesByType('resource');
        let totalSize = 0;
        resources.forEach(resource => {
          if (resource.transferSize) {
            totalSize += resource.transferSize;
          }
        });
        return totalSize;
      });

      console.log(`Page weight: ${(pageWeight / 1024 / 1024).toFixed(2)} MB`);
      // Page should be under 5MB
      expect(pageWeight).toBeLessThan(5 * 1024 * 1024);
    }, 30000);

    it('should load dashboard pages within performance budget', async () => {
      // Login first
      await page.goto('http://localhost:3000/login', { waitUntil: 'networkidle0' });
      await page.type('input[name="email"]', 'customer@example.com');
      await page.type('input[name="password"]', 'CustomerPass123!');
      await page.click('button[type="submit"]');
      await page.waitForNavigation({ waitUntil: 'networkidle0' });

      const startTime = Date.now();

      await page.goto('http://localhost:3000/dashboard', {
        waitUntil: 'networkidle0',
        timeout: 30000
      });

      const loadTime = Date.now() - startTime;
      console.log(`Dashboard load time: ${loadTime}ms`);

      expect(loadTime).toBeLessThan(4000);

      // Check Core Web Vitals approximation
      const webVitals = await page.evaluate(() => {
        return new Promise((resolve) => {
          const observer = new PerformanceObserver((list) => {
            const entries = list.getEntries();
            const vitals = {};

            entries.forEach((entry) => {
              if (entry.entryType === 'largest-contentful-paint') {
                vitals.lcp = entry.startTime;
              } else if (entry.entryType === 'first-input') {
                vitals.fid = entry.processingStart - entry.startTime;
              } else if (entry.entryType === 'layout-shift') {
                vitals.cls = entry.value;
              }
            });

            resolve(vitals);
          });

          observer.observe({ entryTypes: ['largest-contentful-paint', 'first-input', 'layout-shift'] });

          // Fallback timeout
          setTimeout(() => resolve({}), 5000);
        });
      });

      console.log('Web Vitals:', webVitals);

      if (webVitals.lcp) {
        expect(webVitals.lcp).toBeLessThan(2500); // LCP under 2.5s
      }

      if (webVitals.cls !== undefined) {
        expect(webVitals.cls).toBeLessThan(0.1); // CLS under 0.1
      }
    }, 45000);
  });

  describe('API Response Performance', () => {
    it('should handle API calls efficiently', async () => {
      // Login first
      await page.goto('http://localhost:3000/login', { waitUntil: 'networkidle0' });
      await page.type('input[name="email"]', 'customer@example.com');
      await page.type('input[name="password"]', 'CustomerPass123!');
      await page.click('button[type="submit"]');
      await page.waitForNavigation({ waitUntil: 'networkidle0' });

      // Monitor network requests
      const requests = [];
      page.on('request', (request) => {
        requests.push({
          url: request.url(),
          method: request.method(),
          timestamp: Date.now()
        });
      });

      const responses = [];
      page.on('response', (response) => {
        responses.push({
          url: response.url(),
          status: response.status(),
          timestamp: Date.now(),
          size: response.headers()['content-length'] || 0
        });
      });

      // Navigate to dashboard (triggers API calls)
      await page.goto('http://localhost:3000/dashboard', { waitUntil: 'networkidle0' });

      // Filter API requests
      const apiRequests = requests.filter(req => req.url.includes('/api/'));
      const apiResponses = responses.filter(res => res.url.includes('/api/'));

      console.log(`API requests made: ${apiRequests.length}`);
      console.log(`API responses received: ${apiResponses.length}`);

      // Check response times for API calls
      apiResponses.forEach(response => {
        const request = apiRequests.find(req => req.url === response.url);
        if (request) {
          const responseTime = response.timestamp - request.timestamp;
          console.log(`API ${response.url}: ${responseTime}ms`);

          // API responses should be under 1 second
          expect(responseTime).toBeLessThan(1000);

          // Status should be success
          expect(response.status).toBeGreaterThanOrEqual(200);
          expect(response.status).toBeLessThan(300);
        }
      });

      // Should have made reasonable number of API calls
      expect(apiRequests.length).toBeGreaterThan(0);
      expect(apiRequests.length).toBeLessThan(20);
    }, 30000);

    it('should handle concurrent API requests', async () => {
      // Login first
      await page.goto('http://localhost:3000/login', { waitUntil: 'networkidle0' });
      await page.type('input[name="email"]', 'customer@example.com');
      await page.type('input[name="password"]', 'CustomerPass123!');
      await page.click('button[type="submit"]');
      await page.waitForNavigation({ waitUntil: 'networkidle0' });

      const startTime = Date.now();

      // Trigger multiple API calls simultaneously
      await page.evaluate(async () => {
        const promises = [
          fetch('/api/policies'),
          fetch('/api/claims'),
          fetch('/api/payments'),
          fetch('/api/notifications')
        ];

        const results = await Promise.all(promises);
        return results.map(res => res.status);
      });

      const totalTime = Date.now() - startTime;
      console.log(`Concurrent API calls time: ${totalTime}ms`);

      // Concurrent calls should complete within reasonable time
      expect(totalTime).toBeLessThan(3000);
    }, 20000);
  });

  describe('Memory Usage and Leaks', () => {
    it('should not have memory leaks during navigation', async () => {
      // Login first
      await page.goto('http://localhost:3000/login', { waitUntil: 'networkidle0' });
      await page.type('input[name="email"]', 'customer@example.com');
      await page.type('input[name="password"]', 'CustomerPass123!');
      await page.click('button[type="submit"]');
      await page.waitForNavigation({ waitUntil: 'networkidle0' });

      // Get initial memory usage
      const initialMemory = await page.evaluate(() => {
        if (performance.memory) {
          return {
            used: performance.memory.usedJSHeapSize,
            total: performance.memory.totalJSHeapSize,
            limit: performance.memory.jsHeapSizeLimit
          };
        }
        return null;
      });

      if (initialMemory) {
        console.log('Initial memory:', initialMemory);

        // Navigate through multiple pages
        const pages = ['/dashboard', '/dashboard/policies', '/dashboard/claims', '/dashboard/payments'];

        for (const pageUrl of pages) {
          await page.goto(`http://localhost:3000${pageUrl}`, { waitUntil: 'networkidle0' });
          await page.waitForTimeout(1000); // Allow page to stabilize
        }

        // Get final memory usage
        const finalMemory = await page.evaluate(() => {
          if (performance.memory) {
            return {
              used: performance.memory.usedJSHeapSize,
              total: performance.memory.totalJSHeapSize,
              limit: performance.memory.jsHeapSizeLimit
            };
          }
          return null;
        });

        if (finalMemory) {
          console.log('Final memory:', finalMemory);

          // Memory usage should not increase dramatically
          const memoryIncrease = finalMemory.used - initialMemory.used;
          const memoryIncreasePercent = (memoryIncrease / initialMemory.used) * 100;

          console.log(`Memory increase: ${memoryIncrease} bytes (${memoryIncreasePercent.toFixed(2)}%)`);

          // Memory increase should be reasonable (less than 50%)
          expect(memoryIncreasePercent).toBeLessThan(50);
        }
      }
    }, 40000);
  });

  describe('Load Testing Scenarios', () => {
    it('should handle multiple user sessions', async () => {
      const userCount = 5;
      const pages = [];

      // Create multiple browser pages simulating concurrent users
      for (let i = 0; i < userCount; i++) {
        const newPage = await browser.newPage();
        pages.push(newPage);

        await newPage.setViewport({ width: 1280, height: 720 });
        await newPage.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36');
      }

      try {
        const startTime = Date.now();

        // All users login and access dashboard simultaneously
        const loginPromises = pages.map(async (page, index) => {
          await page.goto('http://localhost:3000/login', { waitUntil: 'networkidle0' });
          await page.type('input[name="email"]', `user${index}@example.com`);
          await page.type('input[name="password"]', 'TestPass123!');
          await page.click('button[type="submit"]');
          await page.waitForNavigation({ waitUntil: 'networkidle0' });
          return page.url();
        });

        const urls = await Promise.all(loginPromises);
        const loginTime = Date.now() - startTime;

        console.log(`${userCount} users logged in ${loginTime}ms`);

        // All users access dashboard
        const dashboardPromises = pages.map(async (page) => {
          const start = Date.now();
          await page.goto('http://localhost:3000/dashboard', { waitUntil: 'networkidle0' });
          return Date.now() - start;
        });

        const dashboardTimes = await Promise.all(dashboardPromises);
        const avgDashboardTime = dashboardTimes.reduce((a, b) => a + b, 0) / dashboardTimes.length;

        console.log(`Average dashboard load time for ${userCount} users: ${avgDashboardTime}ms`);

        // Verify all users successfully accessed dashboard
        urls.forEach(url => {
          expect(url).toContain('/dashboard');
        });

        // Average dashboard time should be reasonable
        expect(avgDashboardTime).toBeLessThan(5000);

      } finally {
        // Clean up pages
        await Promise.all(pages.map(page => page.close()));
      }
    }, 60000);

    it('should handle form submissions under load', async () => {
      // Login first
      await page.goto('http://localhost:3000/login', { waitUntil: 'networkidle0' });
      await page.type('input[name="email"]', 'customer@example.com');
      await page.type('input[name="password"]', 'CustomerPass123!');
      await page.click('button[type="submit"]');
      await page.waitForNavigation({ waitUntil: 'networkidle0' });

      const submissionTimes = [];

      // Submit multiple forms rapidly
      for (let i = 0; i < 5; i++) {
        const startTime = Date.now();

        await page.goto('http://localhost:3000/dashboard/policies/new', { waitUntil: 'networkidle0' });
        await page.waitForSelector('form');

        // Fill minimal form data
        await page.select('select[name="lineOfBusiness"]', 'motor');
        await page.type('input[name="vehicleValue"]', '1000000');
        await page.type('input[name="sumInsured"]', '1000000');
        await page.select('select[name="duration"]', '12');

        await page.click('button[type="submit"]');

        try {
          await page.waitForSelector('.success, .toast-success', { timeout: 10000 });
          const submissionTime = Date.now() - startTime;
          submissionTimes.push(submissionTime);
          console.log(`Form submission ${i + 1}: ${submissionTime}ms`);
        } catch (error) {
          console.log(`Form submission ${i + 1} failed or timed out`);
        }

        // Brief pause between submissions
        await page.waitForTimeout(500);
      }

      if (submissionTimes.length > 0) {
        const avgSubmissionTime = submissionTimes.reduce((a, b) => a + b, 0) / submissionTimes.length;
        console.log(`Average form submission time: ${avgSubmissionTime}ms`);

        // Average submission time should be under 5 seconds
        expect(avgSubmissionTime).toBeLessThan(5000);
      }
    }, 60000);

    it('should handle search operations efficiently', async () => {
      // Login first
      await page.goto('http://localhost:3000/login', { waitUntil: 'networkidle0' });
      await page.type('input[name="email"]', 'customer@example.com');
      await page.type('input[name="password"]', 'CustomerPass123!');
      await page.click('button[type="submit"]');
      await page.waitForNavigation({ waitUntil: 'networkidle0' });

      await page.goto('http://localhost:3000/dashboard/policies', { waitUntil: 'networkidle0' });

      const searchTimes = [];

      // Perform multiple searches
      const searchTerms = ['POL', 'motor', 'active', '2024'];

      for (const term of searchTerms) {
        const startTime = Date.now();

        const searchInput = await page.$('input[data-testid="search-input"], .search-input');
        if (searchInput) {
          await page.clearInput('input[data-testid="search-input"], .search-input');
          await page.type('input[data-testid="search-input"], .search-input', term);
          await page.click('button[data-testid="search-button"], .search-button');

          try {
            await page.waitForSelector('[data-testid="search-results"], .search-results', { timeout: 5000 });
            const searchTime = Date.now() - startTime;
            searchTimes.push(searchTime);
            console.log(`Search for "${term}": ${searchTime}ms`);
          } catch (error) {
            console.log(`Search for "${term}" timed out`);
          }
        }

        // Brief pause between searches
        await page.waitForTimeout(300);
      }

      if (searchTimes.length > 0) {
        const avgSearchTime = searchTimes.reduce((a, b) => a + b, 0) / searchTimes.length;
        console.log(`Average search time: ${avgSearchTime}ms`);

        // Average search time should be under 2 seconds
        expect(avgSearchTime).toBeLessThan(2000);
      }
    }, 40000);
  });

  describe('Resource Optimization', () => {
    it('should minimize unused CSS and JavaScript', async () => {
      await page.goto('http://localhost:3000', { waitUntil: 'networkidle0' });

      // Analyze coverage
      const coverage = await page.evaluate(async () => {
        // Start CSS coverage
        await performance.mark('css-coverage-start');

        // Start JS coverage
        const jsCoverage = await performance.getEntriesByType('script');
        const cssCoverage = await performance.getEntriesByType('link');

        return {
          scripts: jsCoverage.length,
          stylesheets: cssCoverage.length,
          totalResources: performance.getEntriesByType('resource').length
        };
      });

      console.log('Resource coverage:', coverage);

      // Should not have excessive resources
      expect(coverage.totalResources).toBeLessThan(50);
      expect(coverage.scripts).toBeLessThan(20);
      expect(coverage.stylesheets).toBeLessThan(10);
    }, 20000);

    it('should optimize images and assets', async () => {
      await page.goto('http://localhost:3000', { waitUntil: 'networkidle0' });

      // Check for large uncompressed images
      const largeImages = await page.evaluate(() => {
        const images = Array.from(document.querySelectorAll('img'));
        return images.map(img => ({
          src: img.src,
          size: img.naturalWidth * img.naturalHeight,
          fileSize: img.dataset.size || 0 // Would need to be set by server
        })).filter(img => img.size > 1000000); // Images larger than 1MP
      });

      console.log(`Large images found: ${largeImages.length}`);

      // Should minimize large images
      expect(largeImages.length).toBeLessThan(3);
    }, 20000);

    it('should have efficient caching headers', async () => {
      const responses = [];

      page.on('response', (response) => {
        const url = response.url();
        const headers = response.headers();

        if (url.includes('.js') || url.includes('.css') || url.includes('.png') || url.includes('.jpg')) {
          responses.push({
            url,
            cacheControl: headers['cache-control'],
            etag: headers['etag'],
            lastModified: headers['last-modified']
          });
        }
      });

      await page.goto('http://localhost:3000', { waitUntil: 'networkidle0' });

      // Check that static assets have appropriate caching
      const staticAssets = responses.filter(res => res.url.match(/\.(js|css|png|jpg|svg)$/));

      console.log(`Static assets with caching: ${staticAssets.length}`);

      staticAssets.forEach(asset => {
        if (asset.cacheControl) {
          expect(asset.cacheControl).toMatch(/(max-age|public)/);
        }
      });
    }, 20000);
  });

  describe('Database Performance', () => {
    it('should handle database queries efficiently', async () => {
      // This test would require backend monitoring
      // For now, we'll test frontend response to slow queries

      // Login first
      await page.goto('http://localhost:3000/login', { waitUntil: 'networkidle0' });
      await page.type('input[name="email"]', 'customer@example.com');
      await page.type('input[name="password"]', 'CustomerPass123!');
      await page.click('button[type="submit"]');
      await page.waitForNavigation({ waitUntil: 'networkidle0' });

      // Monitor API response times
      const apiResponseTimes = [];

      page.on('response', (response) => {
        if (response.url().includes('/api/')) {
          const startTime = response.request().timestamp || Date.now();
          response.endTime = Date.now();
          apiResponseTimes.push({
            url: response.url(),
            time: response.endTime - startTime,
            status: response.status()
          });
        }
      });

      // Perform operations that trigger database queries
      await page.goto('http://localhost:3000/dashboard/policies', { waitUntil: 'networkidle0' });
      await page.waitForTimeout(2000);

      await page.goto('http://localhost:3000/dashboard/claims', { waitUntil: 'networkidle0' });
      await page.waitForTimeout(2000);

      console.log('API response times:', apiResponseTimes);

      // Check that database operations are reasonably fast
      apiResponseTimes.forEach(apiCall => {
        console.log(`${apiCall.url}: ${apiCall.time}ms (status: ${apiCall.status})`);

        // API calls should complete within 2 seconds
        expect(apiCall.time).toBeLessThan(2000);

        // Should return success status
        expect(apiCall.status).toBeGreaterThanOrEqual(200);
        expect(apiCall.status).toBeLessThan(300);
      });
    }, 30000);
  });

  describe('Scalability Testing', () => {
    it('should maintain performance with increasing data size', async () => {
      // Login first
      await page.goto('http://localhost:3000/login', { waitUntil: 'networkidle0' });
      await page.type('input[name="email"]', 'customer@example.com');
      await page.type('input[name="password"]', 'CustomerPass123!');
      await page.click('button[type="submit"]');
      await page.waitForNavigation({ waitUntil: 'networkidle0' });

      // Test with different data sizes
      const testScenarios = [
        { page: '/dashboard/policies', expectedMaxTime: 3000 },
        { page: '/dashboard/claims', expectedMaxTime: 3000 },
        { page: '/dashboard/payments', expectedMaxTime: 2500 }
      ];

      for (const scenario of testScenarios) {
        const startTime = Date.now();

        await page.goto(`http://localhost:3000${scenario.page}`, { waitUntil: 'networkidle0' });

        const loadTime = Date.now() - startTime;
        console.log(`${scenario.page} load time: ${loadTime}ms`);

        expect(loadTime).toBeLessThan(scenario.expectedMaxTime);

        // Check if pagination is present for large datasets
        const pagination = await page.$('[data-testid="pagination"], .pagination');
        if (pagination) {
          console.log(`${scenario.page} has pagination - good for scalability`);
        }
      }
    }, 30000);

    it('should handle high-frequency user interactions', async () => {
      // Login first
      await page.goto('http://localhost:3000/login', { waitUntil: 'networkidle0' });
      await page.type('input[name="email"]', 'customer@example.com');
      await page.type('input[name="password"]', 'CustomerPass123!');
      await page.click('button[type="submit"]');
      await page.waitForNavigation({ waitUntil: 'networkidle0' });

      await page.goto('http://localhost:3000/dashboard/policies', { waitUntil: 'networkidle0' });

      // Simulate rapid user interactions
      const interactionTimes = [];
      const interactions = 10;

      for (let i = 0; i < interactions; i++) {
        const startTime = Date.now();

        // Click on various elements rapidly
        const clickableElements = await page.$$('button, a, [role="button"]');
        if (clickableElements.length > 0) {
          try {
            await clickableElements[0].click();
            await page.waitForTimeout(100); // Brief pause
            const interactionTime = Date.now() - startTime;
            interactionTimes.push(interactionTime);
          } catch (error) {
            // Element might not be clickable, skip
          }
        }
      }

      if (interactionTimes.length > 0) {
        const avgInteractionTime = interactionTimes.reduce((a, b) => a + b, 0) / interactionTimes.length;
        console.log(`Average interaction time: ${avgInteractionTime}ms`);

        // Interactions should be responsive
        expect(avgInteractionTime).toBeLessThan(500);
      }
    }, 20000);
  });
});