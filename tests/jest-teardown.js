const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const fixturesPath = path.join(__dirname, '..', 'test-fixtures');

function removeExistingFixtures() {
  console.log('Removing existing test fixtures...');
  
  if (fs.existsSync(fixturesPath)) {
    fs.rmSync(fixturesPath, { recursive: true, force: true });
  }
}

function teardownTestFixtures() {
  console.log('Tearing down test fixtures...');
  
  try {
    removeExistingFixtures();
    console.log('Test fixtures teardown complete');
  } catch (error) {
    console.error('Error tearing down test fixtures:', error.message);
  }
}

// Jest global teardown function
module.exports = async () => {
  teardownTestFixtures();
};
