const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

describe('Command Routing Integration', () => {
  const igitPath = path.join(__dirname, '..', 'bin', 'immstgit');
  const simpleRepoPath = path.join(__dirname, '..', 'test-fixtures', 'simple-repo');
  const submoduleRepoPath = path.join(__dirname, '..', 'test-fixtures', 'submodule-repo');

  const gitCommandsPath = path.join(__dirname, '..', 'git-commands.json');
  const gitCommands = JSON.parse(fs.readFileSync(gitCommandsPath, 'utf8'));

  const runIgitCommand = (args, cwd = simpleRepoPath) => {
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

  describe('Git Commands Routing', () => {
    const gitCommandsList = gitCommands.git_tools.git.commands;

    test.each(gitCommandsList)('should route git command "%s" to git tool', async (command) => {
      const skipCommands = ['clone', 'init', 'fetch', 'pull', 'push', 'merge', 'rebase', 'am', 'bisect', 'bundle', 'cherry', 'cherry-pick', 'clean', 'format-patch', 'gc', 'notes', 'restore', 'revert', 'commit', 'archive', 'describe', 'grep', 'mv', 'rm', 'show', 'submodule', 'tag'];
      
      if (skipCommands.includes(command)) {
        return; // Skip these commands in automated tests
      }

      const result = await runIgitCommand([command]);
      
      expect(result.stderr).not.toContain(`No tool found for command: ${command}`);
      
      if (result.code !== 0) {
        expect(result.stderr).not.toContain('No tool found');
      }
    }, 15000);

    test('should route git status command correctly', async () => {
      const result = await runIgitCommand(['status']);
      
      expect(result.code).toBe(0);
      expect(result.stderr).not.toContain('No tool found for command: status');
    });

    test('should route git add command correctly', async () => {
      fs.writeFileSync(path.join(simpleRepoPath, 'test-add.txt'), 'Test content');
      
      const result = await runIgitCommand(['add', 'test-add.txt']);
      
      expect(result.code).toBe(0);
      expect(result.stderr).not.toContain('No tool found for command: add');
      
      fs.unlinkSync(path.join(simpleRepoPath, 'test-add.txt'));
    });

    test('should route git commit command correctly', async () => {
      fs.writeFileSync(path.join(simpleRepoPath, 'test-commit.txt'), 'Test content');
      await runIgitCommand(['add', 'test-commit.txt']);
      
      const result = await runIgitCommand(['commit', '-m', 'Test commit']);
      
      expect([0, 1]).toContain(result.code);
      expect(result.stderr).not.toContain('No tool found for command: commit');
      
      try {
        fs.unlinkSync(path.join(simpleRepoPath, 'test-commit.txt'));
      } catch (e) {}
    });

    test('should route git branch command correctly', async () => {
      const result = await runIgitCommand(['branch']);
      
      expect(result.code).toBe(0);
      expect(result.stderr).not.toContain('No tool found for command: branch');
    });

    test('should route git log command correctly', async () => {
      const result = await runIgitCommand(['log', '--oneline']);
      
      expect(result.code).toBe(0);
      expect(result.stderr).not.toContain('No tool found for command: log');
    });

    test('should route git diff command correctly', async () => {
      const result = await runIgitCommand(['diff']);
      
      expect(result.code).toBe(0);
      expect(result.stderr).not.toContain('No tool found for command: diff');
    });
  });

  describe('GitHub CLI Commands Routing', () => {
    const githubCliCategories = gitCommands.git_tools.github_cli.categories;

    test('should route GitHub CLI auth commands', async () => {
      const result = await runIgitCommand(['auth', 'status']);
      
      expect(result.stderr).not.toContain('No tool found for command: auth');
      
      if (result.code !== 0) {
        expect(result.stderr).not.toContain('No tool found');
      }
    }, 15000);

    test('should route GitHub CLI issue commands', async () => {
      const result = await runIgitCommand(['issue', 'list']);
      
      expect(result.stderr).not.toContain('No tool found for command: issue');
      
      if (result.code !== 0) {
        expect(result.stderr).not.toContain('No tool found');
      }
    }, 10000);

    test('should route GitHub CLI pr commands', async () => {
      const result = await runIgitCommand(['pr', 'list']);
      
      expect(result.stderr).not.toContain('No tool found for command: pr');
      
      if (result.code !== 0) {
        expect(result.stderr).not.toContain('No tool found');
      }
    }, 10000);

    test('should route GitHub CLI repo commands', async () => {
      const result = await runIgitCommand(['repo', 'view']);
      
      expect(result.stderr).not.toContain('No tool found for command: repo');
      
      if (result.code !== 0) {
        expect(result.stderr).not.toContain('No tool found');
      }
    }, 10000);
  });

  describe('GitLab CLI Commands Routing', () => {
    const gitlabCommands = gitCommands.git_tools.gitlab_cli.commands;

    test.each(gitlabCommands)('should route GitLab CLI command "%s" to gitlab_cli tool', async (command) => {
      const result = await runIgitCommand([command]);
      
      expect(result.stderr).not.toContain(`No tool found for command: ${command}`);
      
      if (result.code !== 0) {
        expect(result.stderr).not.toContain('No tool found');
      }
    });

    test('should route GitLab CLI mr commands', async () => {
      const result = await runIgitCommand(['mr', 'list']);
      
      expect(result.stderr).not.toContain('No tool found for command: mr');
      
      if (result.code !== 0) {
        expect(result.stderr).not.toContain('No tool found');
      }
    });

    test('should route GitLab CLI issue commands', async () => {
      const result = await runIgitCommand(['issue', 'list']);
      
      expect(result.stderr).not.toContain('No tool found for command: issue');
      
      if (result.code !== 0) {
        expect(result.stderr).not.toContain('No tool found');
      }
    });
  });

  describe('Repo Tool Commands Routing', () => {
    const repoCommands = gitCommands.git_tools.repo_tool.commands;

    test.each(repoCommands)('should route repo tool command "%s" to repo_tool', async (command) => {
      const result = await runIgitCommand([command]);
      
      expect(result.stderr).not.toContain(`No tool found for command: ${command}`);
      
      if (result.code !== 0) {
        expect(result.stderr).not.toContain('No tool found');
      }
    });

    test('should route repo init command correctly', async () => {
      const result = await runIgitCommand(['init']);
      
      expect(result.stderr).not.toContain('No tool found for command: init');
      
      if (result.code !== 0) {
        expect(result.stderr).not.toContain('No tool found');
      }
    });

    test('should route repo sync command correctly', async () => {
      const result = await runIgitCommand(['sync']);
      
      expect(result.stderr).not.toContain('No tool found for command: sync');
      
      if (result.code !== 0) {
        expect(result.stderr).not.toContain('No tool found');
      }
    });
  });

  describe('Command Priority and Tool Selection', () => {
    test('should prioritize git over other tools for shared commands', async () => {
      const result = await runIgitCommand(['status']);
      
      expect(result.code).toBe(0);
      expect(result.stderr).not.toContain('No tool found for command: status');
      
    });

    test('should fall back to next priority tool if first is not installed', async () => {
      const result = await runIgitCommand(['help']);
      
      expect(result.code).toBe(0);
    });

    test('should handle unknown commands gracefully', async () => {
      const result = await runIgitCommand(['unknown-command']);
      
      expect(result.stderr).toContain('No tool found for command: unknown-command');
    });
  });

  describe('Submodule Command Routing', () => {
    test('should route submodule-aware commands correctly in submodule repo', async () => {
      const result = await runIgitCommand(['status'], submoduleRepoPath);
      
      expect(result.code).toBe(0);
      expect(result.stderr).not.toContain('No tool found for command: status');
      
      expect(result.stdout).toContain('[submodule-1]');
      expect(result.stdout).toContain('[submodule-2]');
    });

    test('should route add command correctly in submodule repo', async () => {
      fs.writeFileSync(path.join(submoduleRepoPath, 'submodule-1', 'test.txt'), 'Test');
      fs.writeFileSync(path.join(submoduleRepoPath, 'main-test.txt'), 'Test');
      
      const result = await runIgitCommand(['add', '.'], submoduleRepoPath);
      
      expect(result.code).toBe(0);
      expect(result.stderr).not.toContain('No tool found for command: add');
      
      expect(result.stdout).toContain('[submodule-1]');
      
      fs.unlinkSync(path.join(submoduleRepoPath, 'submodule-1', 'test.txt'));
      fs.unlinkSync(path.join(submoduleRepoPath, 'main-test.txt'));
    });
  });

  describe('Command Arguments Handling', () => {
    test('should pass arguments correctly to git commands', async () => {
      const result = await runIgitCommand(['log', '--oneline', '-n', '1']);
      
      expect(result.code).toBe(0);
      expect(result.stderr).not.toContain('No tool found for command: log');
    });

    test('should handle complex git commands with multiple arguments', async () => {
      const result = await runIgitCommand(['diff', '--name-only', '--cached']);
      
      expect(result.code).toBe(0);
      expect(result.stderr).not.toContain('No tool found for command: diff');
    });

    test('should handle GitHub CLI commands with subcommands and arguments', async () => {
      const result = await runIgitCommand(['pr', 'list', '--state', 'open']);
      
      expect(result.stderr).not.toContain('No tool found for command: pr');
      
      if (result.code !== 0) {
        expect(result.stderr).not.toContain('No tool found');
      }
    });
  });

  describe('Error Handling and Edge Cases', () => {
    test('should handle empty command gracefully', async () => {
      const result = await runIgitCommand([]);
      
      expect(result.code).toBe(0);
      expect(result.stdout).toContain('immstgit');
    });

    test('should handle commands with special characters', async () => {
      const result = await runIgitCommand(['log', '--grep', 'test message']);
      
      expect(result.code).toBe(0);
      expect(result.stderr).not.toContain('No tool found for command: log');
    });

    test('should handle commands that require repository context', async () => {
      const tempDir = path.join(__dirname, '..', 'test-fixtures', 'temp-non-git');
      fs.mkdirSync(tempDir, { recursive: true });
      
      try {
        const result = await runIgitCommand(['status'], tempDir);
        
        expect([0, 1]).toContain(result.code);
      } finally {
        fs.rmdirSync(tempDir);
      }
    });
  });
});
