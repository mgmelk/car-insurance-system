module.exports = {
  ...require('./package.json').jest,
  testMatch: ['**/tests/integration/**/*.test.js'],
  testPathIgnorePatterns: [],
  testEnvironment: 'node',
  setupFilesAfterEnv: ['<rootDir>/tests/setup.js'],
  globalSetup: '<rootDir>/tests/integration/setup.js',
  globalTeardown: '<rootDir>/tests/integration/teardown.js',
  testTimeout: 30000,
  maxWorkers: 1, // Integration tests often need to run serially
  collectCoverageFrom: [
    'routes/**/*.js',
    'models/**/*.js',
    'middleware/**/*.js',
    'services/**/*.js',
    '!tests/**'
  ]
};