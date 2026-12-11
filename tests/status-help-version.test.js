const { spawn } = require('child_process');
const path = require('path');

describe('Status, Help, and Version Commands', () => {
  const igitPath = path.join(__dirname, '..', 'bin', 'immstgit');

  const runIgitCommand = (args) => {
    return new Promise((resolve, reject) => {
      const child = spawn('node', [igitPath, ...args], {
        cwd: __dirname,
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

  describe('version command', () => {
    test('should show immstgit version and all installed tool versions', async () => {
      const result = await runIgitCommand(['version']);
      
      expect(result.code).toBe(0);
      expect(result.stdout).toContain('immstgit:');
      expect(result.stdout).toContain('0.0.3');
      
      if (result.stdout.includes('git:')) {
        expect(result.stdout).toMatch(/git:\s*\d+\.\d+\.\d+/);
      }
    });

    test('should handle missing tools gracefully', async () => {
      const result = await runIgitCommand(['version']);
      
      expect(result.code).toBe(0);
      expect(result.code).toBe(0);
    });
  });

  describe('help command', () => {
    test('should show help for all installed tools', async () => {
      const result = await runIgitCommand(['help']);
      
      expect(result.code).toBe(0);
      expect(result.stdout).toContain('Git Tools Help:');
      expect(result.stdout).toContain('supports all commands from the following utilities');
      
      if (result.stdout.includes('git:')) {
        expect(result.stdout).toContain('Core Git tool');
        expect(result.stdout).toContain('Available commands:');
      }
    });

    test('should handle no installed tools gracefully', async () => {
      const result = await runIgitCommand(['help']);
      
      expect(result.code).toBe(0);
      expect(result.code).toBe(0);
    });
  });

  describe('tools-status command', () => {
    test('should show installation status of all tools', async () => {
      const result = await runIgitCommand(['tools-status']);
      
      expect(result.code).toBe(0);
      expect(result.stdout).toContain('Tool Installation Status:');
      
      expect(result.stdout).toContain('git');
      expect(result.stdout).toContain('github_cli');
      expect(result.stdout).toContain('gitlab_cli');
      expect(result.stdout).toContain('repo_tool');
      
      expect(result.stdout).toMatch(/[✓✗]\s+git\s+\(git\):\s+(Installed|Not Installed)/);
    });
  });

  describe('help-tool command', () => {
    test('should show help for specific tool', async () => {
      const result = await runIgitCommand(['help-tool', 'git']);
      
      expect(result.code).toBe(0);
      expect(result.stdout).toContain('git Help:');
      expect(result.stdout).toContain('Core Git tool');
      expect(result.stdout).toContain('Available commands:');
    });

    test('should handle non-existent tool', async () => {
      const result = await runIgitCommand(['help-tool', 'nonexistent']);
      
      expect(result.code).toBe(0);
      const output = result.stdout + result.stderr;
      expect(output).toContain("Tool 'nonexistent' not found");
    });
  });

  describe('list command', () => {
    test('should list available commands for each tool', async () => {
      const result = await runIgitCommand(['list']);
      
      expect(result.code).toBe(0);
      expect(result.stdout).toContain('Available Commands by Tool:');
      
      expect(result.stdout).toContain('git:');
      expect(result.stdout).toContain('github_cli:');
      expect(result.stdout).toContain('gitlab_cli:');
      expect(result.stdout).toContain('repo_tool:');
    });
  });

  describe('priority command', () => {
    test('should show tool priority order', async () => {
      const result = await runIgitCommand(['priority']);
      
      expect(result.code).toBe(0);
      expect(result.stdout).toContain('Tool Priority Order:');
      expect(result.stdout).toContain('1. git');
      expect(result.stdout).toContain('2. github_cli');
      expect(result.stdout).toContain('3. gitlab_cli');
      expect(result.stdout).toContain('4. repo_tool');
    });
  });

  describe('custom command', () => {
    test('should show overridden commands and custom operations', async () => {
      const result = await runIgitCommand(['custom']);
      
      expect(result.code).toBe(0);
      expect(result.stdout).toContain('Overridden Commands:');
      expect(result.stdout).toContain('Custom Operations (with handlers):');
      
      expect(result.stdout).toContain('add');
      expect(result.stdout).toContain('commit');
      expect(result.stdout).toContain('branch');
    });
  });
});
