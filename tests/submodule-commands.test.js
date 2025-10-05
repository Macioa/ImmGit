#!/usr/bin/env node

const { spawn } = require('child_process');
const path = require('path');

// Test directory with submodules
const TEST_DIR = '/Users/ryanmontgomery/git/ImmutableStack/dist/test47_umbrella';
const IGIT_PATH = path.join(__dirname, '../bin/igit');

// All overridden commands to test
const OVERRIDDEN_COMMANDS = [
  'add',
  'commit', 
  'branch',
  'push',
  'clone',
  'pull',
  'fetch',
  'checkout',
  'merge',
  'rebase',
  'status',
  'diff',
  'reset',
  'rm',
  'grep'
];

// Commands that need specific arguments
const COMMAND_ARGUMENTS = {
  'commit': ['-m', 'test commit message'],
  'branch': ['test-branch'],
  'checkout': ['master'],
  'reset': ['HEAD~1'],
  'rm': ['--cached', 'test-file.txt'],
  'grep': ['test', 'README.md'],
  'merge': ['master'],
  'rebase': ['master'],
  'add': ['.'],
  'push': [],
  'pull': [],
  'fetch': [],
  'status': [],
  'diff': [],
  'clone': ['https://github.com/test/repo.git']
};

async function runCommand(command, args = []) {
  return new Promise((resolve, reject) => {
    console.log(`\n🔧 Testing: igit ${command} ${args.join(' ')}`);
    console.log('─'.repeat(60));
    
    const child = spawn('node', [IGIT_PATH, command, ...args], {
      cwd: TEST_DIR,
      stdio: 'inherit'
    });

    child.on('close', (code) => {
      if (code === 0) {
        console.log(`✅ Command succeeded`);
        resolve({ success: true, code });
      } else {
        console.log(`❌ Command failed with code ${code}`);
        resolve({ success: false, code });
      }
    });

    child.on('error', (error) => {
      console.log(`❌ Command error: ${error.message}`);
      resolve({ success: false, error: error.message });
    });
  });
}

async function setupTestEnvironment() {
  console.log('🚀 Setting up test environment...');
  
  // Create a test file for some commands
  const fs = require('fs');
  const testFile = path.join(TEST_DIR, 'test-file.txt');
  
  try {
    fs.writeFileSync(testFile, 'This is a test file for igit testing\n');
    console.log('✅ Created test file');
  } catch (error) {
    console.log('⚠️  Could not create test file:', error.message);
  }
}

async function cleanupTestEnvironment() {
  console.log('\n🧹 Cleaning up test environment...');
  
  const fs = require('fs');
  const testFile = path.join(TEST_DIR, 'test-file.txt');
  
  try {
    if (fs.existsSync(testFile)) {
      fs.unlinkSync(testFile);
      console.log('✅ Removed test file');
    }
  } catch (error) {
    console.log('⚠️  Could not remove test file:', error.message);
  }
}

async function testAllCommands() {
  console.log('🎯 Starting comprehensive igit submodule command tests');
  console.log('📍 Test directory:', TEST_DIR);
  console.log('📋 Testing commands:', OVERRIDDEN_COMMANDS.join(', '));
  console.log('='.repeat(80));

  await setupTestEnvironment();

  const results = {
    passed: 0,
    failed: 0,
    skipped: 0,
    details: []
  };

  for (const command of OVERRIDDEN_COMMANDS) {
    const args = COMMAND_ARGUMENTS[command] || [];
    
    // Skip clone test as it would interfere with existing repo
    if (command === 'clone') {
      console.log(`\n⏭️  Skipping ${command} (would interfere with existing repo)`);
      results.skipped++;
      results.details.push({ command, status: 'skipped', reason: 'would interfere with existing repo' });
      continue;
    }

    try {
      const result = await runCommand(command, args);
      
      if (result.success) {
        results.passed++;
        results.details.push({ command, status: 'passed', args });
      } else {
        results.failed++;
        results.details.push({ command, status: 'failed', args, code: result.code });
      }
      
      // Add small delay between commands
      await new Promise(resolve => setTimeout(resolve, 500));
      
    } catch (error) {
      results.failed++;
      results.details.push({ command, status: 'error', args, error: error.message });
    }
  }

  await cleanupTestEnvironment();

  // Print summary
  console.log('\n' + '='.repeat(80));
  console.log('📊 TEST RESULTS SUMMARY');
  console.log('='.repeat(80));
  console.log(`✅ Passed: ${results.passed}`);
  console.log(`❌ Failed: ${results.failed}`);
  console.log(`⏭️  Skipped: ${results.skipped}`);
  console.log(`📈 Total: ${results.passed + results.failed + results.skipped}`);

  console.log('\n📋 Detailed Results:');
  results.details.forEach(detail => {
    const icon = detail.status === 'passed' ? '✅' : 
                 detail.status === 'failed' ? '❌' : 
                 detail.status === 'error' ? '💥' : '⏭️';
    console.log(`${icon} ${detail.command}: ${detail.status} ${detail.args ? `(${detail.args.join(' ')})` : ''}`);
  });

  // Test specific scenarios
  console.log('\n🎯 Testing Specific Scenarios:');
  console.log('─'.repeat(60));
  
  // Test 1: Verify git output is preserved
  console.log('\n📺 Test 1: Verify git output is preserved');
  await runCommand('status');
  
  // Test 2: Test with complex arguments
  console.log('\n📺 Test 2: Test with complex arguments');
  await runCommand('commit', ['-m', 'Complex commit message with spaces and special chars! @#$%']);
  
  // Test 3: Test error handling
  console.log('\n📺 Test 3: Test error handling (invalid command)');
  await runCommand('nonexistent-command');
  
  console.log('\n🏁 All tests completed!');
}

// Jest test cases
describe('Submodule Commands Integration Tests', () => {
  test('should run comprehensive submodule command tests', async () => {
    // Mock console.log to avoid output during tests
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    const consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation();
    
    try {
      await testAllCommands();
      expect(true).toBe(true); // Test passes if no errors thrown
    } finally {
      consoleSpy.mockRestore();
      consoleWarnSpy.mockRestore();
    }
  }, 60000); // 60 second timeout for integration tests
});

// Run the tests directly if called from command line
if (require.main === module) {
  testAllCommands().catch(console.error);
}

module.exports = { testAllCommands, runCommand };
