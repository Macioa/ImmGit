const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const fixturesPath = path.join(__dirname, '..', 'test-fixtures');
const simpleRepoPath = path.join(fixturesPath, 'simple-repo');
const submoduleRepoPath = path.join(fixturesPath, 'submodule-repo');
const submodule1Path = path.join(submoduleRepoPath, 'submodule-1');
const submodule2Path = path.join(submoduleRepoPath, 'submodule-2');

function removeExistingFixtures() {
  console.log('Removing existing test fixtures...');
  
  if (fs.existsSync(fixturesPath)) {
    fs.rmSync(fixturesPath, { recursive: true, force: true });
  }
}

function configureGitIfNeeded(repoPath) {
  try {
    execSync('git config user.email', { cwd: repoPath, stdio: 'pipe' });
  } catch {
    execSync('git config user.email "test@example.com"', { cwd: repoPath, stdio: 'pipe' });
  }
  
  try {
    execSync('git config user.name', { cwd: repoPath, stdio: 'pipe' });
  } catch {
    execSync('git config user.name "Test User"', { cwd: repoPath, stdio: 'pipe' });
  }
}

function createSimpleRepo() {
  // Create directory structure
  fs.mkdirSync(simpleRepoPath, { recursive: true });
  
  // Create README.md
  fs.writeFileSync(path.join(simpleRepoPath, 'README.md'), 'Simple Repository\n\nThis is a simple git repository for testing.\n');
  
  // Initialize git repo
  execSync('git init', { cwd: simpleRepoPath, stdio: 'pipe' });
  configureGitIfNeeded(simpleRepoPath);
  execSync('git add .', { cwd: simpleRepoPath, stdio: 'pipe' });
  execSync('git commit -m "Initial commit"', { cwd: simpleRepoPath, stdio: 'pipe' });
}

function createSubmoduleRepos() {
  // Create submodule-1
  fs.mkdirSync(submodule1Path, { recursive: true });
  fs.writeFileSync(path.join(submodule1Path, 'README.md'), 'Submodule 1\n\nThis is the first submodule.\n');
  
  execSync('git init', { cwd: submodule1Path, stdio: 'pipe' });
  configureGitIfNeeded(submodule1Path);
  execSync('git add .', { cwd: submodule1Path, stdio: 'pipe' });
  execSync('git commit -m "Initial commit"', { cwd: submodule1Path, stdio: 'pipe' });
  
  // Create submodule-2
  fs.mkdirSync(submodule2Path, { recursive: true });
  fs.writeFileSync(path.join(submodule2Path, 'README.md'), 'Submodule 2\n\nThis is the second submodule.\n');
  
  execSync('git init', { cwd: submodule2Path, stdio: 'pipe' });
  configureGitIfNeeded(submodule2Path);
  execSync('git add .', { cwd: submodule2Path, stdio: 'pipe' });
  execSync('git commit -m "Initial commit"', { cwd: submodule2Path, stdio: 'pipe' });
}

function createSubmoduleRepo() {
  // Create main repo directory
  fs.mkdirSync(submoduleRepoPath, { recursive: true });
  
  // Create README.md
  fs.writeFileSync(path.join(submoduleRepoPath, 'README.md'), 'Submodule Repository\n\nThis repository contains submodules for testing.\n');
  
  // Initialize git repo
  execSync('git init', { cwd: submoduleRepoPath, stdio: 'pipe' });
  configureGitIfNeeded(submoduleRepoPath);
  
  // Add initial commit (only README.md)
  execSync('git add README.md', { cwd: submoduleRepoPath, stdio: 'pipe' });
  execSync('git commit -m "Initial commit"', { cwd: submoduleRepoPath, stdio: 'pipe' });
  
  // Add submodules
  execSync('git submodule add ./submodule-1 submodule-1', { cwd: submoduleRepoPath, stdio: 'pipe' });
  execSync('git submodule add ./submodule-2 submodule-2', { cwd: submoduleRepoPath, stdio: 'pipe' });
  execSync('git add .gitmodules', { cwd: submoduleRepoPath, stdio: 'pipe' });
  execSync('git commit -m "Add submodules"', { cwd: submoduleRepoPath, stdio: 'pipe' });
}

function setupTestFixtures() {
  console.log('Setting up test fixtures from scratch...');
  
  try {
    console.log('Removing existing test fixtures...');
    removeExistingFixtures();
    
    console.log('Creating simple-repo...');
    createSimpleRepo();
    
    console.log('Creating submodule repositories...');
    createSubmoduleRepos();
    
    console.log('Creating submodule-repo...');
    createSubmoduleRepo();
    
    console.log('Test fixtures setup complete');
  } catch (error) {
    console.error('Error setting up test fixtures:', error.message);
    throw error;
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

// Jest global setup function
module.exports = async () => {
  setupTestFixtures();
};
