module.exports = {
  ...require('./package.json').jest,
  testMatch: ['**/tests/performance/**/*.test.js'],
  testPathIgnorePatterns: [],
  testEnvironment: 'node',
  setupFilesAfterEnv: ['<rootDir>/tests/performance/setup.js'],
  testTimeout: 120000, // Performance tests can take longer
  maxWorkers: 1, // Performance tests should run serially
  collectCoverage: false, // Performance tests don't need coverage
  reporters: [
    'default',
    ['jest-junit', {
      outputDirectory: 'test-results/performance',
      outputName: 'performance-junit.xml'
    }]
  ],
  // Custom test results processor for performance metrics
  testResultsProcessor: '<rootDir>/tests/performance/results-processor.js'
};