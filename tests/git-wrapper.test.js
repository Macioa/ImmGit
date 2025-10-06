const GitWrapper = require('../src/git-wrapper');
const ConfigLoader = require('../src/config-loader');

describe('GitWrapper', () => {
  let gitWrapper;

  beforeEach(() => {
    gitWrapper = new GitWrapper();
  });

  describe('Initialization', () => {
    test('should initialize with config loader', () => {
      expect(gitWrapper.configLoader).toBeInstanceOf(ConfigLoader);
    });

    test('should have tool priority order', () => {
      const priority = gitWrapper.getToolPriority();
      expect(Array.isArray(priority)).toBe(true);
      expect(priority.length).toBeGreaterThan(0);
    });

    test('should have overridden commands', () => {
      const overriddenCommands = gitWrapper.getOverriddenCommands();
      expect(Array.isArray(overriddenCommands)).toBe(true);
      expect(overriddenCommands).toContain('add');
      expect(overriddenCommands).toContain('commit');
      expect(overriddenCommands).toContain('branch');
    });

    test('should have custom operations', () => {
      const customOps = gitWrapper.getCustomOperations();
      expect(Array.isArray(customOps)).toBe(true);
      expect(customOps).toContain('add');
      expect(customOps).toContain('commit');
      expect(customOps).toContain('branch');
    });
  });

  describe('Tool Detection', () => {
    test('should detect git installation', () => {
      const isInstalled = gitWrapper.isToolInstalled('git');
      expect(typeof isInstalled).toBe('boolean');
    });

    test('should get tool executable', () => {
      const executable = gitWrapper.getToolExecutable('git');
      expect(executable).toBe('git');
    });

    test('should check all tools status', async () => {
      const status = await gitWrapper.checkAllToolsStatus();
      
      expect(typeof status).toBe('object');
      expect(status.git).toBeDefined();
      expect(status.github_cli).toBeDefined();
      expect(status.gitlab_cli).toBeDefined();
      expect(status.repo_tool).toBeDefined();
      
      expect(typeof status.git.installed).toBe('boolean');
      expect(typeof status.git.executable).toBe('string');
    });
  });

  describe('Command Finding', () => {
    test('should find tool for git commands', () => {
      const tool = gitWrapper.findToolForCommand('status');
      expect(tool).toBe('git');
    });

    test('should find tool for add command', () => {
      const tool = gitWrapper.findToolForCommand('add');
      expect(tool).toBe('git');
    });

    test('should find tool for commit command', () => {
      const tool = gitWrapper.findToolForCommand('commit');
      expect(tool).toBe('git');
    });

    test('should return null for unknown command', () => {
      const tool = gitWrapper.findToolForCommand('unknown-command');
      expect(tool).toBeNull();
    });
  });

  describe('Custom Operations', () => {
    test('should detect custom operations', () => {
      expect(gitWrapper.hasCustomOperation('add')).toBe(true);
      expect(gitWrapper.hasCustomOperation('commit')).toBe(true);
      expect(gitWrapper.hasCustomOperation('branch')).toBe(true);
      expect(gitWrapper.hasCustomOperation('unknown')).toBe(false);
    });

    test('should execute custom operations', async () => {
      try {
        await gitWrapper.executeCustomOperation('add', []);
      } catch (error) {
        expect(error.message).not.toContain('No custom handler found');
      }
    });
  });

  describe('Submodule Detection', () => {
    test('should detect submodules', () => {
      const hasSubmodules = gitWrapper.hasSubmodules();
      expect(typeof hasSubmodules).toBe('boolean');
    });

    test('should get submodules', () => {
      const submodules = gitWrapper.getSubmodules();
      expect(Array.isArray(submodules)).toBe(true);
    });
  });

  describe('Available Commands', () => {
    test('should get available commands', () => {
      const commands = gitWrapper.getAvailableCommands();
      
      expect(typeof commands).toBe('object');
      expect(commands.git).toBeDefined();
      expect(commands.github_cli).toBeDefined();
      expect(commands.gitlab_cli).toBeDefined();
      expect(commands.repo_tool).toBeDefined();
    });
  });

  describe('Version Handling', () => {
    test('should get tool version', async () => {
      const version = await gitWrapper.getToolVersion('git');
      
      if (version) {
        expect(typeof version).toBe('string');
        expect(version).toMatch(/\d+\.\d+\.\d+/);
      }
    });

    test('should get all tool versions', async () => {
      const versions = await gitWrapper.getAllToolVersions();
      
      expect(typeof versions).toBe('object');
      
      if (versions.git) {
        expect(typeof versions.git).toBe('string');
      }
    });

    test('should get all tool status', async () => {
      const status = await gitWrapper.getAllToolStatus();
      
      expect(typeof status).toBe('object');
      expect(status.git).toBeDefined();
      expect(typeof status.git.installed).toBe('boolean');
      expect(typeof status.git.executable).toBe('string');
      expect(typeof status.git.description).toBe('string');
    });
  });

  describe('Command Building', () => {
    test('should build command args', () => {
      const args = gitWrapper.buildCommandArgs('git', 'status', ['--porcelain']);
      
      expect(Array.isArray(args)).toBe(true);
      expect(args[0]).toBe('git');
      expect(args[1]).toBe('status');
      expect(args[2]).toBe('--porcelain');
    });
  });
});
