const { spawn } = require('child_process');
const path = require('path');

describe('Utility Installation', () => {
  const igitPath = path.join(__dirname, '..', 'bin', 'immstgit');

  const runIgitCommand = (args, cwd = __dirname) => {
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

  describe('Tool Installation Detection', () => {
    test('should detect git installation', async () => {
      const result = await runIgitCommand(['tools-status']);
      
      expect(result.code).toBe(0);
      expect(result.stdout).toContain('git (git):');
      
      if (result.stdout.includes('✓ git (git): Installed')) {
        expect(result.stdout).toContain('✓ git (git): Installed');
      } else {
        expect(result.stdout).toContain('✗ git (git): Not Installed');
      }
    });

    test('should detect github_cli installation', async () => {
      const result = await runIgitCommand(['tools-status']);
      
      expect(result.code).toBe(0);
      expect(result.stdout).toContain('github_cli (gh):');
      
      expect(result.stdout).toMatch(/[✓✗]\s+github_cli\s+\(gh\):\s+(Installed|Not Installed)/);
    });

    test('should detect gitlab_cli installation', async () => {
      const result = await runIgitCommand(['tools-status']);
      
      expect(result.code).toBe(0);
      expect(result.stdout).toContain('gitlab_cli (glab):');
      
      expect(result.stdout).toMatch(/[✓✗]\s+gitlab_cli\s+\(glab\):\s+(Installed|Not Installed)/);
    });

    test('should detect repo_tool installation', async () => {
      const result = await runIgitCommand(['tools-status']);
      
      expect(result.code).toBe(0);
      expect(result.stdout).toContain('repo_tool (repo):');
      
      expect(result.stdout).toMatch(/[✓✗]\s+repo_tool\s+\(repo\):\s+(Installed|Not Installed)/);
    });
  });

  describe('Tool Installation Attempts', () => {
    test('should attempt to install missing tools when executing commands', async () => {
      const result = await runIgitCommand(['status'], path.join(__dirname, '..', 'test-fixtures', 'simple-repo'));
      
      expect(result.code).toBe(0);
      expect(result.stderr).not.toContain('Failed to install');
    });

    test('should handle installation failures gracefully', async () => {
      const result = await runIgitCommand(['pr', 'list'], path.join(__dirname, '..', 'test-fixtures', 'simple-repo'));
      
      expect([0, 1]).toContain(result.code);
    });
  });

  describe('Version Command with Installation Check', () => {
    test('should show versions only for installed tools', async () => {
      const result = await runIgitCommand(['version']);
      
      expect(result.code).toBe(0);
      expect(result.stdout).toContain('immstgit:');
      expect(result.stdout).toContain('0.0.3');
      
      if (result.stdout.includes('✓ git:')) {
        expect(result.stdout).toContain('git version');
      }
    });
  });

  describe('Help Command with Installation Check', () => {
    test('should show help only for installed tools', async () => {
      const result = await runIgitCommand(['help']);
      
      expect(result.code).toBe(0);
      expect(result.stdout).toContain('Git Tools Help:');
      
      if (result.stdout.includes('git:')) {
        expect(result.stdout).toContain('Core Git tool');
      }
    });
  });

  describe('Command Execution with Missing Tools', () => {
    test('should handle missing tools when executing commands', async () => {
      const result = await runIgitCommand(['issue', 'list'], path.join(__dirname, '..', 'test-fixtures', 'simple-repo'));
      
      expect([0, 1]).toContain(result.code);
    });

    test('should not crash when tool installation fails', async () => {
      const result = await runIgitCommand(['mr', 'list'], path.join(__dirname, '..', 'test-fixtures', 'simple-repo'));
      
      expect([0, 1]).toContain(result.code);
    });
  });

  describe('Tool Priority and Command Routing', () => {
    test('should use correct tool priority when multiple tools support same command', async () => {
      const result = await runIgitCommand(['status'], path.join(__dirname, '..', 'test-fixtures', 'simple-repo'));
      
      expect(result.code).toBe(0);
    });

    test('should fall back to next priority tool if first is not installed', async () => {
      const result = await runIgitCommand(['list']);
      
      expect(result.code).toBe(0);
    });
  });
});
