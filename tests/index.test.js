const ImmStGitCLI = require('../src/index');

describe('ImmStGitCLI', () => {
  let cli;

  beforeEach(() => {
    cli = new ImmStGitCLI();
  });

  describe('Initialization', () => {
    test('should initialize with commander program', () => {
      expect(cli.program).toBeDefined();
      expect(cli.program.name()).toBe('immstgit');
    });

    test('should initialize with git wrapper', () => {
      expect(cli.gitWrapper).toBeDefined();
    });

    test('should have correct program description', () => {
      expect(cli.program.description()).toContain('Unified CLI wrapper');
    });

    test('should have correct version', () => {
      expect(cli.program.version()).toBe('0.0.3');
    });
  });

  describe('Command Setup', () => {
    test('should have list command', () => {
      const commands = cli.program.commands;
      const listCommand = commands.find(cmd => cmd.name() === 'list');
      
      expect(listCommand).toBeDefined();
      expect(listCommand.description()).toBe('List available commands for each tool');
    });

    test('should have priority command', () => {
      const commands = cli.program.commands;
      const priorityCommand = commands.find(cmd => cmd.name() === 'priority');
      
      expect(priorityCommand).toBeDefined();
      expect(priorityCommand.description()).toBe('Show tool priority order');
    });

    test('should have help-tool command', () => {
      const commands = cli.program.commands;
      const helpToolCommand = commands.find(cmd => cmd.name() === 'help-tool');
      
      expect(helpToolCommand).toBeDefined();
      expect(helpToolCommand.description()).toBe('Show help for a specific tool');
    });

    test('should have custom command', () => {
      const commands = cli.program.commands;
      const customCommand = commands.find(cmd => cmd.name() === 'custom');
      
      expect(customCommand).toBeDefined();
      expect(customCommand.description()).toBe('Show overridden commands and custom operations');
    });

    test('should have tools-status command', () => {
      const commands = cli.program.commands;
      const toolsStatusCommand = commands.find(cmd => cmd.name() === 'tools-status');
      
      expect(toolsStatusCommand).toBeDefined();
      expect(toolsStatusCommand.description()).toBe('Check installation status of all tools');
    });

    test('should have version command', () => {
      const commands = cli.program.commands;
      const versionCommand = commands.find(cmd => cmd.name() === 'version');
      
      expect(versionCommand).toBeDefined();
      expect(versionCommand.description()).toBe('Show versions of all installed git tools');
    });

    test('should have help command', () => {
      const commands = cli.program.commands;
      const helpCommand = commands.find(cmd => cmd.name() === 'help');
      
      expect(helpCommand).toBeDefined();
      expect(helpCommand.description()).toBe('Show help for all installed git tools');
    });
  });

  describe('Method Existence', () => {
    test('should have listCommands method', () => {
      expect(typeof cli.listCommands).toBe('function');
    });

    test('should have showPriority method', () => {
      expect(typeof cli.showPriority).toBe('function');
    });

    test('should have showCustomOperations method', () => {
      expect(typeof cli.showCustomOperations).toBe('function');
    });

    test('should have checkToolsStatus method', () => {
      expect(typeof cli.checkToolsStatus).toBe('function');
    });

    test('should have showAllToolVersions method', () => {
      expect(typeof cli.showAllToolVersions).toBe('function');
    });

    test('should have showAllToolHelp method', () => {
      expect(typeof cli.showAllToolHelp).toBe('function');
    });

    test('should have showToolHelp method', () => {
      expect(typeof cli.showToolHelp).toBe('function');
    });

    test('should have executeCommand method', () => {
      expect(typeof cli.executeCommand).toBe('function');
    });

    test('should have run method', () => {
      expect(typeof cli.run).toBe('function');
    });
  });

  describe('Program Configuration', () => {
    test('should allow unknown options', () => {
      expect(cli.program._allowUnknownOption).toBe(true);
    });

    test('should have registered arguments', () => {
      expect(cli.program.registeredArguments).toBeDefined();
      expect(Array.isArray(cli.program.registeredArguments)).toBe(true);
      expect(cli.program.registeredArguments.length).toBeGreaterThan(0);
    });
  });

  describe('Git Wrapper Integration', () => {
    test('should use git wrapper for command execution', () => {
      expect(cli.gitWrapper).toBeDefined();
      expect(typeof cli.gitWrapper.executeCommand).toBe('function');
    });

    test('should use git wrapper for available commands', () => {
      expect(typeof cli.gitWrapper.getAvailableCommands).toBe('function');
    });

    test('should use git wrapper for tool priority', () => {
      expect(typeof cli.gitWrapper.getToolPriority).toBe('function');
    });

    test('should use git wrapper for overridden commands', () => {
      expect(typeof cli.gitWrapper.getOverriddenCommands).toBe('function');
    });

    test('should use git wrapper for custom operations', () => {
      expect(typeof cli.gitWrapper.getCustomOperations).toBe('function');
    });

    test('should use git wrapper for tool status', () => {
      expect(typeof cli.gitWrapper.checkAllToolsStatus).toBe('function');
    });

    test('should use git wrapper for tool versions', () => {
      expect(typeof cli.gitWrapper.getAllToolVersions).toBe('function');
    });

    test('should use git wrapper for tool status', () => {
      expect(typeof cli.gitWrapper.getAllToolStatus).toBe('function');
    });

    test('should use git wrapper for tool info', () => {
      expect(typeof cli.gitWrapper.configLoader.getToolInfo).toBe('function');
    });
  });

  describe('Module Export', () => {
    test('should export ImmStGitCLI class', () => {
      expect(ImmStGitCLI).toBeDefined();
      expect(typeof ImmStGitCLI).toBe('function');
    });

    test('should be instantiable', () => {
      const instance = new ImmStGitCLI();
      expect(instance).toBeInstanceOf(ImmStGitCLI);
    });
  });

  describe('Error Handling', () => {
    test('should handle command execution errors', async () => {
      const originalExecuteCommand = cli.gitWrapper.executeCommand;
      cli.gitWrapper.executeCommand = jest.fn().mockRejectedValue(new Error('Test error'));
      
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation();
      const processSpy = jest.spyOn(process, 'exit').mockImplementation();
      
      await cli.executeCommand('test', []);
      
      expect(consoleSpy).toHaveBeenCalledWith('Command failed: Test error');
      expect(processSpy).toHaveBeenCalledWith(1);
      
      cli.gitWrapper.executeCommand = originalExecuteCommand;
      consoleSpy.mockRestore();
      processSpy.mockRestore();
    });

    test('should show help when no command provided', async () => {
      const helpSpy = jest.spyOn(cli.program, 'help').mockImplementation();
      
      await cli.executeCommand();
      
      expect(helpSpy).toHaveBeenCalled();
      
      helpSpy.mockRestore();
    });
  });
});
