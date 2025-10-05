const fs = require('fs');
const path = require('path');
const os = require('os');
const GitWrapper = require('../src/git-wrapper');

describe('Submodule Operations Tests', () => {
  let gitWrapper;
  let tempDir;
  let originalCwd;

  // Helper function to normalize paths for comparison
  const normalizePath = (p) => {
    return path.resolve(p).replace(/^\/private/, '');
  };

  beforeEach(() => {
    gitWrapper = new GitWrapper();
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'igit-test-'));
    originalCwd = process.cwd();
    process.chdir(tempDir);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe('Submodule Detection', () => {
    test('should detect no submodules when .gitmodules does not exist', () => {
      expect(gitWrapper.hasSubmodules()).toBe(false);
      expect(gitWrapper.getSubmodules()).toEqual([]);
    });

    test('should detect submodules when .gitmodules exists', () => {
      const gitmodulesContent = `[submodule "my-submodule"]
	path = submodules/my-submodule
	url = https://github.com/user/repo.git

[submodule "another-submodule"]
	path = libs/another-submodule
	url = https://gitlab.com/user/repo.git`;

      fs.writeFileSync('.gitmodules', gitmodulesContent);
      
      expect(gitWrapper.hasSubmodules()).toBe(true);
      
      const submodules = gitWrapper.getSubmodules();
      expect(submodules).toHaveLength(2);
      expect(submodules[0]).toEqual({
        path: 'submodules/my-submodule',
        url: 'https://github.com/user/repo.git'
      });
      expect(submodules[1]).toEqual({
        path: 'libs/another-submodule',
        url: 'https://gitlab.com/user/repo.git'
      });
    });

    test('should handle malformed .gitmodules gracefully', () => {
      fs.writeFileSync('.gitmodules', 'invalid content');
      
      expect(gitWrapper.hasSubmodules()).toBe(true);
      expect(gitWrapper.getSubmodules()).toEqual([]);
    });

    test('should handle empty .gitmodules', () => {
      fs.writeFileSync('.gitmodules', '');
      
      expect(gitWrapper.hasSubmodules()).toBe(true);
      expect(gitWrapper.getSubmodules()).toEqual([]);
    });

    test('should handle .gitmodules with incomplete submodule entries', () => {
      const gitmodulesContent = `[submodule "incomplete-submodule"]
	path = submodules/incomplete

[submodule "complete-submodule"]
	path = submodules/complete
	url = https://github.com/user/complete.git`;

      fs.writeFileSync('.gitmodules', gitmodulesContent);
      
      const submodules = gitWrapper.getSubmodules();
      expect(submodules).toHaveLength(1);
      expect(submodules[0]).toEqual({
        path: 'submodules/complete',
        url: 'https://github.com/user/complete.git'
      });
    });
  });

  describe('Path Adjustment for Submodules', () => {
    test('should adjust paths correctly for submodule commands', () => {
      const args = ['mysubmoduledir/myfile.sh', 'mysubmoduledir/another/file.txt'];
      const adjustedArgs = gitWrapper.adjustArgsForSubmodule('mysubmoduledir', args);
      
      expect(adjustedArgs).toEqual(['myfile.sh', 'another/file.txt']);
    });

    test('should not adjust paths that do not match submodule path', () => {
      const args = ['otherdir/myfile.sh', 'somefile.txt', 'mysubmoduledir/myfile.sh'];
      const adjustedArgs = gitWrapper.adjustArgsForSubmodule('mysubmoduledir', args);
      
      expect(adjustedArgs).toEqual(['otherdir/myfile.sh', 'somefile.txt', 'myfile.sh']);
    });

    test('should handle empty args array', () => {
      const adjustedArgs = gitWrapper.adjustArgsForSubmodule('mysubmoduledir', []);
      expect(adjustedArgs).toEqual([]);
    });

    test('should handle args without any submodule paths', () => {
      const args = ['--verbose', '--all', 'file.txt'];
      const adjustedArgs = gitWrapper.adjustArgsForSubmodule('mysubmoduledir', args);
      
      expect(adjustedArgs).toEqual(['--verbose', '--all', 'file.txt']);
    });

    test('should handle nested submodule paths', () => {
      const args = ['mysubmoduledir/deep/nested/path/file.sh'];
      const adjustedArgs = gitWrapper.adjustArgsForSubmodule('mysubmoduledir', args);
      
      expect(adjustedArgs).toEqual(['deep/nested/path/file.sh']);
    });
  });

  describe('Submodule Command Execution', () => {
    test('should execute commands in submodule directory', async () => {
      // Mock the runToolCommand method to avoid actual git execution
      const mockRunToolCommand = jest.spyOn(gitWrapper, 'runToolCommand');
      mockRunToolCommand.mockResolvedValue({ tool: 'git', command: 'status', code: 0 });

      // Create submodule directory structure
      const submodulePath = 'test-submodule';
      fs.mkdirSync(submodulePath, { recursive: true });

      const result = await gitWrapper.executeInSubmodule(submodulePath, 'status', ['--short']);

      expect(mockRunToolCommand).toHaveBeenCalledWith('git', 'status', ['--short']);
      expect(result).toEqual({ tool: 'git', command: 'status', code: 0 });

      // Verify we're back in the original directory
      expect(normalizePath(process.cwd())).toBe(normalizePath(tempDir));

      mockRunToolCommand.mockRestore();
    });

    test('should restore original directory even if submodule command fails', async () => {
      const mockRunToolCommand = jest.spyOn(gitWrapper, 'runToolCommand');
      mockRunToolCommand.mockRejectedValue(new Error('Git command failed'));

      const submodulePath = 'test-submodule';
      fs.mkdirSync(submodulePath, { recursive: true });

      await expect(gitWrapper.executeInSubmodule(submodulePath, 'status', []))
        .rejects.toThrow('Git command failed');

      // Verify we're still back in the original directory
      expect(normalizePath(process.cwd())).toBe(normalizePath(tempDir));

      mockRunToolCommand.mockRestore();
    });

    test('should adjust args when executing in submodule', async () => {
      const mockRunToolCommand = jest.spyOn(gitWrapper, 'runToolCommand');
      mockRunToolCommand.mockResolvedValue({ tool: 'git', command: 'add', code: 0 });

      const submodulePath = 'test-submodule';
      fs.mkdirSync(submodulePath, { recursive: true });

      const args = ['test-submodule/myfile.sh', 'test-submodule/another/file.txt'];
      await gitWrapper.executeInSubmodule(submodulePath, 'add', args);

      expect(mockRunToolCommand).toHaveBeenCalledWith('git', 'add', ['myfile.sh', 'another/file.txt']);

      mockRunToolCommand.mockRestore();
    });
  });

  describe('Custom Operations with Submodules', () => {
    test('should execute custom status in submodules first, then main repo', async () => {
      // Setup submodules
      const gitmodulesContent = `[submodule "sub1"]
	path = sub1
	url = https://github.com/user/sub1.git

[submodule "sub2"]
	path = sub2
	url = https://github.com/user/sub2.git`;

      fs.writeFileSync('.gitmodules', gitmodulesContent);
      fs.mkdirSync('sub1', { recursive: true });
      fs.mkdirSync('sub2', { recursive: true });

      // Mock the runToolCommand method
      const mockRunToolCommand = jest.spyOn(gitWrapper, 'runToolCommand');
      mockRunToolCommand.mockResolvedValue({ tool: 'git', command: 'status', code: 0 });

      // Mock console methods to capture output
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
      const consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation();

      const result = await gitWrapper.customStatus(['--short']);

      // Verify submodule status was called for each submodule
      expect(mockRunToolCommand).toHaveBeenCalledWith('git', 'status', ['--short']);
      expect(mockRunToolCommand).toHaveBeenCalledTimes(3); // 2 submodules + 1 main repo

      // Verify no custom console output (we removed all custom messages)
      expect(consoleSpy).not.toHaveBeenCalledWith('🔍 Custom Status Operation');
      expect(consoleSpy).not.toHaveBeenCalledWith('📁 Submodule-aware git status...');
      expect(consoleSpy).not.toHaveBeenCalledWith('📁 Submodules detected, executing in submodules first...');

      mockRunToolCommand.mockRestore();
      consoleSpy.mockRestore();
      consoleWarnSpy.mockRestore();
    });

    test('should execute custom add in submodules first, then main repo', async () => {
      // Setup submodules
      const gitmodulesContent = `[submodule "sub1"]
	path = sub1
	url = https://github.com/user/sub1.git`;

      fs.writeFileSync('.gitmodules', gitmodulesContent);
      fs.mkdirSync('sub1', { recursive: true });

      // Mock the runToolCommand method
      const mockRunToolCommand = jest.spyOn(gitWrapper, 'runToolCommand');
      mockRunToolCommand.mockResolvedValue({ tool: 'git', command: 'add', code: 0 });

      // Mock console methods to capture output
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();

      const result = await gitWrapper.customAdd(['file.txt']);

      // Verify submodule add was called
      expect(mockRunToolCommand).toHaveBeenCalledWith('git', 'add', ['file.txt']);
      expect(mockRunToolCommand).toHaveBeenCalledTimes(2); // 1 submodule + 1 main repo

      // Verify no custom console output (we removed all custom messages)
      expect(consoleSpy).not.toHaveBeenCalledWith('➕ Custom Add Operation');
      expect(consoleSpy).not.toHaveBeenCalledWith('📁 Submodule-aware git add...');

      mockRunToolCommand.mockRestore();
      consoleSpy.mockRestore();
    });

    test('should handle submodule command failures gracefully', async () => {
      // Setup submodules
      const gitmodulesContent = `[submodule "failing-sub"]
	path = failing-sub
	url = https://github.com/user/failing-sub.git`;

      fs.writeFileSync('.gitmodules', gitmodulesContent);
      fs.mkdirSync('failing-sub', { recursive: true });

      // Mock the runToolCommand method to fail for submodule but succeed for main
      const mockRunToolCommand = jest.spyOn(gitWrapper, 'runToolCommand');
      mockRunToolCommand
        .mockRejectedValueOnce(new Error('Submodule command failed')) // First call (submodule) fails
        .mockResolvedValueOnce({ tool: 'git', command: 'status', code: 0 }); // Second call (main) succeeds

      // Mock console methods to capture output
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
      const consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation();

      const result = await gitWrapper.customStatus([]);

      // Should still succeed because main repo command succeeds
      expect(result).toEqual({ tool: 'git', command: 'status', code: 0 });
      expect(consoleWarnSpy).toHaveBeenCalledWith('Failed to execute in submodule failing-sub: Submodule command failed');

      mockRunToolCommand.mockRestore();
      consoleSpy.mockRestore();
      consoleWarnSpy.mockRestore();
    });

    test('should execute standard operation when no submodules exist', async () => {
      // No .gitmodules file, so no submodules

      // Mock the runToolCommand method
      const mockRunToolCommand = jest.spyOn(gitWrapper, 'runToolCommand');
      mockRunToolCommand.mockResolvedValue({ tool: 'git', command: 'status', code: 0 });

      // Mock console methods to capture output
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();

      const result = await gitWrapper.customStatus(['--porcelain']);

      // Should only call once for main repo
      expect(mockRunToolCommand).toHaveBeenCalledTimes(1);
      expect(mockRunToolCommand).toHaveBeenCalledWith('git', 'status', ['--porcelain']);

      // Should not mention submodules
      expect(consoleSpy).not.toHaveBeenCalledWith('📁 Submodules detected, executing in submodules first...');

      mockRunToolCommand.mockRestore();
      consoleSpy.mockRestore();
    });
  });

  describe('Edge Cases', () => {
    test('should handle missing submodule directories', async () => {
      // Setup submodules but don't create the directories
      const gitmodulesContent = `[submodule "missing-sub"]
	path = missing-sub
	url = https://github.com/user/missing-sub.git`;

      fs.writeFileSync('.gitmodules', gitmodulesContent);

      // Mock the runToolCommand method
      const mockRunToolCommand = jest.spyOn(gitWrapper, 'runToolCommand');
      mockRunToolCommand.mockResolvedValue({ tool: 'git', command: 'status', code: 0 });

      // Mock console methods to capture output
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
      const consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation();

      const result = await gitWrapper.customStatus([]);

      // Should warn about missing directory but continue
      expect(consoleWarnSpy).toHaveBeenCalled();
      expect(result).toEqual({ tool: 'git', command: 'status', code: 0 });

      mockRunToolCommand.mockRestore();
      consoleSpy.mockRestore();
      consoleWarnSpy.mockRestore();
    });

    test('should handle filesystem errors gracefully', () => {
      // Mock fs.existsSync to throw an error
      const originalExistsSync = fs.existsSync;
      fs.existsSync = jest.fn(() => {
        throw new Error('Filesystem error');
      });

      expect(gitWrapper.hasSubmodules()).toBe(false);

      fs.existsSync = originalExistsSync;
    });

    test('should handle .gitmodules read errors gracefully', () => {
      fs.writeFileSync('.gitmodules', 'content');

      // Mock fs.readFileSync to throw an error
      const originalReadFileSync = fs.readFileSync;
      fs.readFileSync = jest.fn(() => {
        throw new Error('Read error');
      });

      expect(gitWrapper.hasSubmodules()).toBe(true);
      expect(gitWrapper.getSubmodules()).toEqual([]);

      fs.readFileSync = originalReadFileSync;
    });
  });
});
