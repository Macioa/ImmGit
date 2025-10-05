const GitWrapper = require('../src/git-wrapper');
const ConfigLoader = require('../src/config-loader');

describe('Command Routing Tests', () => {
  let gitWrapper;
  let configLoader;

  beforeEach(() => {
    gitWrapper = new GitWrapper();
    configLoader = new ConfigLoader();
  });

  describe('Tool Priority Order', () => {
    test('should load correct tool priority from config', () => {
      const priority = gitWrapper.getToolPriority();
      expect(priority).toEqual(['git', 'github_cli', 'gitlab_cli', 'repo_tool']);
    });

    test('should have git as highest priority', () => {
      const priority = gitWrapper.getToolPriority();
      expect(priority[0]).toBe('git');
    });
  });

  describe('Command Routing Logic', () => {
    test('should route git commands to git tool', () => {
      const gitCommands = [
        'add', 'commit', 'push', 'pull', 'clone', 'branch', 'checkout',
        'merge', 'rebase', 'status', 'log', 'diff', 'stash', 'tag'
      ];

      gitCommands.forEach(command => {
        const tool = gitWrapper.findToolForCommand(command);
        expect(tool).toBe('git');
      });
    });

    test('should route GitHub CLI commands to github_cli tool', () => {
      const githubCommands = [
        'auth', 'gist', 'issue', 'pr', 'repo', 'release', 'workflow'
      ];

      githubCommands.forEach(command => {
        const tool = gitWrapper.findToolForCommand(command);
        expect(tool).toBe('github_cli');
      });
    });

    test('should route GitLab CLI commands to gitlab_cli tool', () => {
      const gitlabCommands = [
        'alias', 'api', 'ci', 'mr', 'schedule', 'securefile', 'snippet', 'ssh-key', 'stack', 'token', 'user', 'variable', 'version'
      ];

      gitlabCommands.forEach(command => {
        const tool = gitWrapper.findToolForCommand(command);
        expect(tool).toBe('gitlab_cli');
      });
    });

    test('should route conflicting commands based on priority', () => {
      // Commands that exist in multiple tools should go to higher priority tool
      expect(gitWrapper.findToolForCommand('auth')).toBe('github_cli'); // github_cli > gitlab_cli
      expect(gitWrapper.findToolForCommand('issue')).toBe('github_cli'); // github_cli > gitlab_cli
      expect(gitWrapper.findToolForCommand('repo')).toBe('github_cli'); // github_cli > gitlab_cli
      expect(gitWrapper.findToolForCommand('release')).toBe('github_cli'); // github_cli > gitlab_cli
    });

    test('should route Google Repo tool commands to repo_tool', () => {
      const repoCommands = [
        'sync', 'start', 'upload', 'forall', 'manifest', 'branches', 'download', 'list', 'prune', 'help'
      ];

      repoCommands.forEach(command => {
        const tool = gitWrapper.findToolForCommand(command);
        expect(tool).toBe('repo_tool');
      });
    });
  });

  describe('Command Conflicts and Priority', () => {
    test('should prioritize git over other tools for common commands', () => {
      // Commands that exist in multiple tools should go to git first
      const conflictingCommands = ['status', 'diff', 'init'];
      
      conflictingCommands.forEach(command => {
        const tool = gitWrapper.findToolForCommand(command);
        expect(tool).toBe('git');
      });
    });

    test('should handle commands that exist in multiple tools', () => {
      // Test that priority order is respected
      const statusTool = gitWrapper.findToolForCommand('status');
      expect(statusTool).toBe('git'); // Should be git, not repo_tool
    });
  });

  describe('Command Building', () => {
    test('should build correct command args for git', () => {
      const args = gitWrapper.buildCommandArgs('git', 'add', ['file.txt']);
      expect(args).toEqual(['git', 'add', 'file.txt']);
    });

    test('should build correct command args for GitHub CLI', () => {
      const args = gitWrapper.buildCommandArgs('github_cli', 'pr', ['create']);
      expect(args).toEqual(['gh', 'pr', 'create']);
    });

    test('should build correct command args for GitLab CLI', () => {
      const args = gitWrapper.buildCommandArgs('gitlab_cli', 'mr', ['create']);
      expect(args).toEqual(['glab', 'mr', 'create']);
    });

    test('should build correct command args for Repo tool', () => {
      const args = gitWrapper.buildCommandArgs('repo_tool', 'sync', []);
      expect(args).toEqual(['repo', 'sync']);
    });
  });

  describe('Configuration Loading', () => {
    test('should load all tool commands correctly', () => {
      const gitCommands = configLoader.getToolCommands('git');
      expect(gitCommands).toContain('add');
      expect(gitCommands).toContain('commit');
      expect(gitCommands).toContain('push');

      const githubCommands = configLoader.getToolCommands('github_cli');
      expect(githubCommands).toContain('auth');
      expect(githubCommands).toContain('pr');
      expect(githubCommands).toContain('issue');

      const gitlabCommands = configLoader.getToolCommands('gitlab_cli');
      expect(gitlabCommands).toContain('mr');
      expect(gitlabCommands).toContain('ci');
      expect(gitlabCommands).toContain('auth');

      const repoCommands = configLoader.getToolCommands('repo_tool');
      expect(repoCommands).toContain('sync');
      expect(repoCommands).toContain('upload');
      expect(repoCommands).toContain('init');
    });

    test('should get tool info correctly', () => {
      const gitInfo = configLoader.getToolInfo('git');
      expect(gitInfo.description).toBe('Core Git tool');
      expect(gitInfo.commands).toBeDefined();

      const githubInfo = configLoader.getToolInfo('github_cli');
      expect(githubInfo.description).toBe('GitHub CLI (gh)');
      expect(githubInfo.categories).toBeDefined();
    });
  });

  describe('Available Commands', () => {
    test('should return all available commands by tool', () => {
      const commands = gitWrapper.getAvailableCommands();
      
      expect(commands.git).toBeDefined();
      expect(commands.github_cli).toBeDefined();
      expect(commands.gitlab_cli).toBeDefined();
      expect(commands.repo_tool).toBeDefined();

      expect(commands.git.description).toBe('Core Git tool');
      expect(commands.github_cli.description).toBe('GitHub CLI (gh)');
    });
  });

  describe('Edge Cases', () => {
    test('should return null for unknown commands', () => {
      const tool = gitWrapper.findToolForCommand('unknown_command');
      expect(tool).toBeNull();
    });

    test('should handle empty command arrays', () => {
      const tool = gitWrapper.findToolForCommand('');
      expect(tool).toBeNull();
    });

    test('should handle undefined commands', () => {
      const tool = gitWrapper.findToolForCommand(undefined);
      expect(tool).toBeNull();
    });
  });
});
