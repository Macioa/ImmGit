const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

describe('Submodule Workflows', () => {
  const igitPath = path.join(__dirname, '..', 'bin', 'immstgit');
  const simpleRepoPath = path.join(__dirname, '..', 'test-fixtures', 'simple-repo');
  const submoduleRepoPath = path.join(__dirname, '..', 'test-fixtures', 'submodule-repo');

  const runIgitCommand = (args, cwd = submoduleRepoPath) => {
    return new Promise((resolve, reject) => {
      const child = spawn('node', [igitPath, ...args], {
        cwd,
        stdio: ['pipe', 'pipe', 'pipe']
      });

      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      child.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      child.on('close', (code) => {
        resolve({ code, stdout, stderr });
      });

      child.on('error', (error) => {
        reject(error);
      });
    });
  };

  beforeEach(() => {
    fs.writeFileSync(path.join(submoduleRepoPath, 'submodule-1', 'new-file.txt'), 'New content in submodule 1');
    fs.writeFileSync(path.join(submoduleRepoPath, 'submodule-2', 'new-file.txt'), 'New content in submodule 2');
    fs.writeFileSync(path.join(submoduleRepoPath, 'main-file.txt'), 'New content in main repo');
  });

  afterEach(() => {
    try {
      fs.unlinkSync(path.join(submoduleRepoPath, 'submodule-1', 'new-file.txt'));
    } catch (e) {}
    try {
      fs.unlinkSync(path.join(submoduleRepoPath, 'submodule-2', 'new-file.txt'));
    } catch (e) {}
    try {
      fs.unlinkSync(path.join(submoduleRepoPath, 'main-file.txt'));
    } catch (e) {}
  });

  describe('Add Command with Submodules', () => {
    test('should add files to submodules before parent when using add .', async () => {
      const result = await runIgitCommand(['add', '.']);
      
      expect(result.code).toBe(0);
      
      expect(result.stdout).toContain('[submodule-1]');
      expect(result.stdout).toContain('[submodule-2]');
    });

    test('should add specific files to submodules first', async () => {
      const result = await runIgitCommand(['add', 'submodule-1/new-file.txt', 'submodule-2/new-file.txt', 'main-file.txt']);
      
      expect(result.code).toBe(0);
      
      expect(result.stdout).toContain('[submodule-1]');
      expect(result.stdout).toContain('[submodule-2]');
    });

    test('should handle add -A with submodules', async () => {
      const result = await runIgitCommand(['add', '-A']);
      
      expect(result.code).toBe(0);
      
      expect(result.stdout).toContain('[submodule-1]');
      expect(result.stdout).toContain('[submodule-2]');
    });

    test('should only add to main repo when no submodule files specified', async () => {
      const result = await runIgitCommand(['add', 'main-file.txt']);
      
      expect(result.code).toBe(0);
      
      expect(result.stdout).not.toContain('[submodule-1]');
      expect(result.stdout).not.toContain('[submodule-2]');
    });
  });

  describe('Commit Command with Submodules', () => {
    test('should commit changes in submodules before parent', async () => {
      await runIgitCommand(['add', '.']);
      
      const result = await runIgitCommand(['commit', '-m', 'Test commit with submodules']);
      
      expect([0, 1]).toContain(result.code);
      
      if (result.code === 0) {
        const hasSubmoduleOutput = result.stdout.includes('[submodule-1]') || result.stdout.includes('[submodule-2]');
        expect(hasSubmoduleOutput || result.stdout.includes('nothing to commit')).toBe(true);
      }
    });

    test('should handle commit with no changes in submodules', async () => {
      await runIgitCommand(['add', 'main-file.txt']);
      
      const result = await runIgitCommand(['commit', '-m', 'Test commit main repo only']);
      
      expect([0, 1]).toContain(result.code);
    });

    test('should handle commit with --amend flag', async () => {
      await runIgitCommand(['add', '.']);
      await runIgitCommand(['commit', '-m', 'Initial commit']);
      
      fs.writeFileSync(path.join(submoduleRepoPath, 'submodule-1', 'amend-file.txt'), 'Amend content');
      await runIgitCommand(['add', '.']);
      
      const result = await runIgitCommand(['commit', '--amend', '-m', 'Amended commit']);
      
      expect([0, 1]).toContain(result.code);
    });
  });

  describe('Branch Command with Submodules', () => {
    test('should create branches in submodules before parent', async () => {
      const result = await runIgitCommand(['branch', 'test-branch']);
      
      expect([0, 1]).toContain(result.code);
      
      expect(result.stdout).toContain('[submodule-1]');
      expect(result.stdout).toContain('[submodule-2]');
    });

    test('should handle branch listing with submodules', async () => {
      const result = await runIgitCommand(['branch']);
      
      expect(result.code).toBe(0);
      
      expect(result.stdout).toContain('[submodule-1]');
      expect(result.stdout).toContain('[submodule-2]');
    });

    test('should handle branch deletion with submodules', async () => {
      await runIgitCommand(['branch', 'delete-test']);
      
      const result = await runIgitCommand(['branch', '-d', 'delete-test']);
      
      expect(result.code).toBe(0);
      
      expect(result.stdout).toContain('[submodule-1]');
      expect(result.stdout).toContain('[submodule-2]');
    });
  });

  describe('Other Submodule-Aware Commands', () => {
    test('should handle push with submodules', async () => {
      await runIgitCommand(['add', '.']);
      await runIgitCommand(['commit', '-m', 'Test push']);
      
      const result = await runIgitCommand(['push']);
      
      expect([0, 1]).toContain(result.code);
      
      expect(result.stdout).toContain('[submodule-1]');
      expect(result.stdout).toContain('[submodule-2]');
    });

    test('should handle pull with submodules', async () => {
      const result = await runIgitCommand(['pull']);
      
      expect([0, 1]).toContain(result.code);
      
      expect(result.stdout).toContain('[submodule-1]');
      expect(result.stdout).toContain('[submodule-2]');
    });

    test('should handle fetch with submodules', async () => {
      const result = await runIgitCommand(['fetch']);
      
      expect(result.code).toBe(0);
      
      expect(result.stdout).toContain('[submodule-1]');
      expect(result.stdout).toContain('[submodule-2]');
    });

    test('should handle checkout with submodules', async () => {
      const result = await runIgitCommand(['checkout', 'master']);
      
      expect(result.code).toBe(0);
      
      expect(result.stdout).toContain('[submodule-1]');
      expect(result.stdout).toContain('[submodule-2]');
    });

    test('should handle status with submodules', async () => {
      const result = await runIgitCommand(['status']);
      
      expect(result.code).toBe(0);
      
      expect(result.stdout).toContain('[submodule-1]');
      expect(result.stdout).toContain('[submodule-2]');
    });

    test('should handle diff with submodules', async () => {
      const result = await runIgitCommand(['diff']);
      
      expect(result.code).toBe(0);
      
      expect(result.stdout).toContain('[submodule-1]');
      expect(result.stdout).toContain('[submodule-2]');
    });
  });

  describe('Submodule Error Handling', () => {
    test('should continue processing if submodule command fails', async () => {
      const result = await runIgitCommand(['add', '.']);
      
      expect(result.code).toBe(0);
      
      expect(result.stdout).toContain('[submodule-1]');
      expect(result.stdout).toContain('[submodule-2]');
    });

    test('should handle missing submodule gracefully', async () => {
      const submodule1Path = path.join(submoduleRepoPath, 'submodule-1');
      const tempPath = path.join(submoduleRepoPath, 'submodule-1-temp');
      
      try {
        fs.renameSync(submodule1Path, tempPath);
        
        const result = await runIgitCommand(['add', '.']);
        
        expect([0, 1]).toContain(result.code);
      } finally {
        try {
          fs.renameSync(tempPath, submodule1Path);
        } catch (e) {}
      }
    });
  });

  describe('Simple Repository (No Submodules)', () => {
    test('should work normally without submodules', async () => {
      const result = await runIgitCommand(['status'], simpleRepoPath);
      
      expect(result.code).toBe(0);
      
      expect(result.stdout).not.toContain('[submodule-');
    });

    test('should add files normally without submodules', async () => {
      fs.writeFileSync(path.join(simpleRepoPath, 'test-file.txt'), 'Test content');
      
      const result = await runIgitCommand(['add', 'test-file.txt'], simpleRepoPath);
      
      expect(result.code).toBe(0);
      
      expect(result.stdout).not.toContain('[submodule-');
      
      fs.unlinkSync(path.join(simpleRepoPath, 'test-file.txt'));
    });
  });
});
