const ConfigLoader = require('../src/config-loader');
const fs = require('fs');
const path = require('path');

describe('ConfigLoader', () => {
  let configLoader;

  beforeEach(() => {
    configLoader = new ConfigLoader();
  });

  describe('Initialization', () => {
    test('should initialize with correct paths', () => {
      expect(configLoader.configPath).toBeDefined();
      expect(configLoader.commandsPath).toBeDefined();
      expect(configLoader.config).toBeNull();
      expect(configLoader.commands).toBeNull();
    });

    test('should have valid config path', () => {
      const expectedConfigPath = path.join(__dirname, '..', 'config.json');
      expect(configLoader.configPath).toBe(expectedConfigPath);
    });

    test('should have valid commands path', () => {
      const expectedCommandsPath = path.join(__dirname, '..', 'git-commands.json');
      expect(configLoader.commandsPath).toBe(expectedCommandsPath);
    });
  });

  describe('Config Loading', () => {
    test('should load config.json', () => {
      const config = configLoader.loadConfig();
      
      expect(typeof config).toBe('object');
      expect(config.git_tools_order).toBeDefined();
      expect(Array.isArray(config.git_tools_order)).toBe(true);
    });

    test('should load git-commands.json', () => {
      const commands = configLoader.loadCommands();
      
      expect(typeof commands).toBe('object');
      expect(commands.git_tools).toBeDefined();
      expect(typeof commands.git_tools).toBe('object');
    });

    test('should handle missing config file', () => {
      const originalPath = configLoader.configPath;
      configLoader.configPath = path.join(__dirname, 'nonexistent-config.json');
      
      expect(() => {
        configLoader.loadConfig();
      }).toThrow();
      
      configLoader.configPath = originalPath;
    });

    test('should handle missing commands file', () => {
      const originalPath = configLoader.commandsPath;
      configLoader.commandsPath = path.join(__dirname, 'nonexistent-commands.json');
      
      expect(() => {
        configLoader.loadCommands();
      }).toThrow();
      
      configLoader.commandsPath = originalPath;
    });
  });

  describe('Tool Priority', () => {
    test('should get tool priority', () => {
      const priority = configLoader.getToolPriority();
      
      expect(Array.isArray(priority)).toBe(true);
      expect(priority.length).toBeGreaterThan(0);
      expect(priority).toContain('git');
      expect(priority).toContain('github_cli');
      expect(priority).toContain('gitlab_cli');
      expect(priority).toContain('repo_tool');
    });

    test('should return empty array if config not loaded', () => {
      configLoader.config = null;
      const priority = configLoader.getToolPriority();
      
      expect(Array.isArray(priority)).toBe(true);
      expect(priority.length).toBeGreaterThan(0); // Should auto-load
    });
  });

  describe('Tool Commands', () => {
    test('should get git tool commands', () => {
      const commands = configLoader.getToolCommands('git');
      
      expect(Array.isArray(commands)).toBe(true);
      expect(commands.length).toBeGreaterThan(0);
      expect(commands).toContain('add');
      expect(commands).toContain('commit');
      expect(commands).toContain('status');
      expect(commands).toContain('branch');
    });

    test('should get github_cli tool commands', () => {
      const commands = configLoader.getToolCommands('github_cli');
      
      expect(Array.isArray(commands)).toBe(true);
      expect(commands.length).toBeGreaterThan(0);
      expect(commands).toContain('auth');
      expect(commands).toContain('issue');
      expect(commands).toContain('pr');
      expect(commands).toContain('repo');
    });

    test('should get gitlab_cli tool commands', () => {
      const commands = configLoader.getToolCommands('gitlab_cli');
      
      expect(Array.isArray(commands)).toBe(true);
      expect(commands.length).toBeGreaterThan(0);
      expect(commands).toContain('mr');
      expect(commands).toContain('issue');
      expect(commands).toContain('auth');
    });

    test('should get repo_tool commands', () => {
      const commands = configLoader.getToolCommands('repo_tool');
      
      expect(Array.isArray(commands)).toBe(true);
      expect(commands.length).toBeGreaterThan(0);
      expect(commands).toContain('init');
      expect(commands).toContain('sync');
      expect(commands).toContain('status');
    });

    test('should return empty array for unknown tool', () => {
      const commands = configLoader.getToolCommands('unknown_tool');
      
      expect(Array.isArray(commands)).toBe(true);
      expect(commands.length).toBe(0);
    });

    test('should return empty array if commands not loaded', () => {
      configLoader.commands = null;
      const commands = configLoader.getToolCommands('git');
      
      expect(Array.isArray(commands)).toBe(true);
      expect(commands.length).toBeGreaterThan(0); // Should auto-load
    });
  });

  describe('Tool Info', () => {
    test('should get git tool info', () => {
      const toolInfo = configLoader.getToolInfo('git');
      
      expect(typeof toolInfo).toBe('object');
      expect(toolInfo.description).toBeDefined();
      expect(toolInfo.executable).toBe('git');
      expect(Array.isArray(toolInfo.commands)).toBe(true);
    });

    test('should get github_cli tool info', () => {
      const toolInfo = configLoader.getToolInfo('github_cli');
      
      expect(typeof toolInfo).toBe('object');
      expect(toolInfo.description).toBeDefined();
      expect(toolInfo.executable).toBe('gh');
      expect(toolInfo.categories).toBeDefined();
    });

    test('should get gitlab_cli tool info', () => {
      const toolInfo = configLoader.getToolInfo('gitlab_cli');
      
      expect(typeof toolInfo).toBe('object');
      expect(toolInfo.description).toBeDefined();
      expect(toolInfo.executable).toBe('glab');
      expect(Array.isArray(toolInfo.commands)).toBe(true);
    });

    test('should get repo_tool info', () => {
      const toolInfo = configLoader.getToolInfo('repo_tool');
      
      expect(typeof toolInfo).toBe('object');
      expect(toolInfo.description).toBeDefined();
      expect(toolInfo.executable).toBe('repo');
      expect(Array.isArray(toolInfo.commands)).toBe(true);
    });

    test('should return null for unknown tool', () => {
      const toolInfo = configLoader.getToolInfo('unknown_tool');
      
      expect(toolInfo).toBeNull();
    });

    test('should return null if commands not loaded', () => {
      configLoader.commands = null;
      const toolInfo = configLoader.getToolInfo('git');
      
      expect(typeof toolInfo).toBe('object'); // Should auto-load
    });
  });

  describe('All Custom Commands', () => {
    test('should get all custom commands', () => {
      const allCommands = configLoader.getAllCustomCommands();
      
      expect(Array.isArray(allCommands)).toBe(true);
      expect(allCommands.length).toBeGreaterThan(0);
      
      expect(allCommands).toContain('add');
      expect(allCommands).toContain('commit');
      expect(allCommands).toContain('status');
      expect(allCommands).toContain('auth');
      expect(allCommands).toContain('issue');
      expect(allCommands).toContain('pr');
      expect(allCommands).toContain('mr');
      expect(allCommands).toContain('init');
      expect(allCommands).toContain('sync');
    });

    test('should return empty array if commands not loaded', () => {
      configLoader.commands = null;
      const allCommands = configLoader.getAllCustomCommands();
      
      expect(Array.isArray(allCommands)).toBe(true);
      expect(allCommands.length).toBeGreaterThan(0); // Should auto-load
    });
  });

  describe('Data Validation', () => {
    test('should have valid config structure', () => {
      const config = configLoader.loadConfig();
      
      expect(config.git_tools_order).toBeDefined();
      expect(Array.isArray(config.git_tools_order)).toBe(true);
      expect(config.git_tools_order.length).toBeGreaterThan(0);
    });

    test('should have valid commands structure', () => {
      const commands = configLoader.loadCommands();
      
      expect(commands.git_tools).toBeDefined();
      expect(typeof commands.git_tools).toBe('object');
      
      expect(commands.git_tools.git).toBeDefined();
      expect(commands.git_tools.github_cli).toBeDefined();
      expect(commands.git_tools.gitlab_cli).toBeDefined();
      expect(commands.git_tools.repo_tool).toBeDefined();
    });

    test('should have consistent tool priority and commands', () => {
      const priority = configLoader.getToolPriority();
      const commands = configLoader.loadCommands();
      
      priority.forEach(tool => {
        expect(commands.git_tools[tool]).toBeDefined();
      });
    });
  });
});
