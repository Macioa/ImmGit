#!/usr/bin/env node

const { Command } = require('commander');
const chalk = require('chalk');
const ora = require('ora');
const GitWrapper = require('./git-wrapper');

class ImmStGitCLI {
  constructor() {
    this.program = new Command();
    this.gitWrapper = new GitWrapper();
    this.setupProgram();
  }

  setupProgram() {
    this.program
      .name('immstgit')
      .description('Unified CLI wrapper for Git, GitHub CLI, GitLab CLI, and Google\'s Repo tool')
      .version('0.0.3')
      .allowUnknownOption(true);

    this.program
      .command('list')
      .description('List available commands for each tool')
      .action(() => this.listCommands());

    this.program
      .command('priority')
      .description('Show tool priority order')
      .action(() => this.showPriority());

    this.program
      .command('help-tool <tool>')
      .description('Show help for a specific tool')
      .action((tool) => this.showToolHelp(tool));

    this.program
      .command('custom')
      .description('Show overridden commands and custom operations')
      .action(() => this.showCustomOperations());

    this.program
      .command('tools-status')
      .description('Check installation status of all tools')
      .action(() => this.checkToolsStatus());


    this.program
      .command('version')
      .description('Show versions of all installed git tools')
      .action(() => this.showAllToolVersions());

    this.program
      .command('help')
      .description('Show help for all installed git tools')
      .action(() => this.showAllToolHelp());

    this.program
      .argument('[command]', 'Git command to execute')
      .argument('[args...]', 'Command arguments')
      .action((command, args) => {
        this.executeCommand(command, args);
      });
  }

  async listCommands() {
    console.log(chalk.bold.blue('\nAvailable Commands by Tool:\n'));
    
    const commands = this.gitWrapper.getAvailableCommands();
    
    Object.entries(commands).forEach(([toolName, toolData]) => {
      console.log(chalk.yellow.bold(`${toolName}:`));
      console.log(chalk.gray(`  ${toolData.description}`));
      
      if (Array.isArray(toolData.commands)) {
        console.log(chalk.white(`  Commands: ${toolData.commands.join(', ')}`));
      } else {
        console.log(chalk.white(`  Categories: ${Object.keys(toolData.commands).join(', ')}`));
      }
      console.log('');
    });
  }

  showPriority() {
    console.log(chalk.bold.blue('\nTool Priority Order:\n'));
    
    const priority = this.gitWrapper.getToolPriority();
    priority.forEach((tool, index) => {
      console.log(chalk.white(`${index + 1}. ${tool}`));
    });
    console.log('');
  }

  async showCustomOperations() {
    console.log(chalk.bold.blue('\nOverridden Commands:\n'));
    
    const overriddenCommands = this.gitWrapper.getOverriddenCommands();
    const customOps = this.gitWrapper.getCustomOperations();
    
    console.log(chalk.yellow.bold('Overridden Commands:'));
    console.log(chalk.white(overriddenCommands.join(', ')));
    console.log('');
    
    console.log(chalk.yellow.bold('Custom Operations (with handlers):'));
    customOps.forEach(op => {
      console.log(chalk.green(`  ✓ ${op}`));
    });
    
    const withoutHandlers = overriddenCommands.filter(cmd => !customOps.includes(cmd));
    if (withoutHandlers.length > 0) {
      console.log(chalk.yellow.bold('\nOverridden commands without custom handlers:'));
      withoutHandlers.forEach(op => {
        console.log(chalk.gray(`  ○ ${op}`));
      });
    }
    
    console.log('');
  }

  async checkToolsStatus() {
    const spinner = ora('Checking tool installation status...').start();
    
    try {
      const status = await this.gitWrapper.checkAllToolsStatus();
      spinner.succeed('Tool status check completed');
      
      console.log(chalk.bold.blue('\nTool Installation Status:\n'));
      
      Object.entries(status).forEach(([toolName, toolStatus]) => {
        const icon = toolStatus.installed ? '✓' : '✗';
        const color = toolStatus.installed ? chalk.green : chalk.red;
        const statusText = toolStatus.installed ? 'Installed' : 'Not Installed';
        
        console.log(color(`${icon} ${toolName} (${toolStatus.executable}): ${statusText}`));
      });
      
      console.log('');
    } catch (error) {
      spinner.fail(`Failed to check tool status: ${error.message}`);
    }
  }


  async showAllToolVersions() {
    const spinner = ora('Getting tool versions...').start();
    
    try {
      const versions = await this.gitWrapper.getAllToolVersions();
      spinner.succeed('Version check completed');
      
      console.log(chalk.bold.blue('\nGit Tools Versions:\n'));
      
      // Add immstgit version first
      console.log(chalk.green(`✓ immstgit:`));
      console.log(chalk.white(`  ${this.program.version()}`));
      console.log('');
      
      if (Object.keys(versions).length === 0) {
        console.log(chalk.yellow('No git tools are currently installed.'));
        return;
      }
      
      Object.entries(versions).forEach(([toolName, version]) => {
        console.log(chalk.green(`✓ ${toolName}:`));
        console.log(chalk.white(`  ${version}`));
        console.log('');
      });
    } catch (error) {
      spinner.fail(`Failed to get versions: ${error.message}`);
    }
  }

  async showAllToolHelp() {
    const spinner = ora('Getting help for all tools...').start();
    
    try {
      const status = await this.gitWrapper.getAllToolStatus();
      const installedTools = Object.entries(status).filter(([_, toolStatus]) => toolStatus.installed);
      
      spinner.succeed('Help information retrieved');
      
      console.log(chalk.bold.blue('\nGit Tools Help:\n'));
      console.log(chalk.gray('(supports all commands from the following utilities:)\n'));
      
      if (installedTools.length === 0) {
        console.log(chalk.yellow('No git tools are currently installed.'));
        return;
      }
      
      for (const [toolName, toolStatus] of installedTools) {
        const toolInfo = this.gitWrapper.configLoader.getToolInfo(toolName);
        
        console.log(chalk.green.bold(`${toolName}:`));
        console.log(chalk.white(toolStatus.description));
        
        if (toolInfo?.help_command) {
          console.log(chalk.gray(`Run: ${toolInfo.help_command}`));
        }
        
        if (toolInfo?.commands) {
          console.log(chalk.yellow('Available commands:'));
          console.log(chalk.white(toolInfo.commands.join(', ')));
        }
        
        if (toolInfo?.categories) {
          console.log(chalk.yellow('Available categories:'));
          Object.entries(toolInfo.categories).forEach(([category, commands]) => {
            console.log(chalk.white(`  ${category}: ${commands.join(', ')}`));
          });
        }
        
        console.log('');
      }
    } catch (error) {
      spinner.fail(`Failed to get help: ${error.message}`);
    }
  }

  async showToolHelp(tool) {
    const spinner = ora(`Getting help for ${tool}...`).start();
    
    try {
      const toolInfo = this.gitWrapper.configLoader.getToolInfo(tool);
      
      if (!toolInfo) {
        spinner.fail(`Tool '${tool}' not found`);
        return;
      }

      spinner.succeed(`Help for ${tool}`);
      
      console.log(chalk.bold.blue(`\n${tool} Help:\n`));
      console.log(chalk.white(toolInfo.description));
      
      if (toolInfo.help_command) {
        console.log(chalk.gray(`\nRun: ${toolInfo.help_command}`));
      }
      
      if (toolInfo.commands) {
        console.log(chalk.yellow('\nAvailable commands:'));
        console.log(chalk.white(toolInfo.commands.join(', ')));
      }
      
      if (toolInfo.categories) {
        console.log(chalk.yellow('\nAvailable categories:'));
        Object.entries(toolInfo.categories).forEach(([category, commands]) => {
          console.log(chalk.white(`  ${category}: ${commands.join(', ')}`));
        });
      }
      
      console.log('');
    } catch (error) {
      spinner.fail(`Failed to get help for ${tool}: ${error.message}`);
    }
  }

  async executeCommand(command, args) {
    if (!command) {
      this.program.help();
      return;
    }
    
    try {
      await this.gitWrapper.executeCommand(command, args);
    } catch (error) {
      console.error(`Command failed: ${error.message}`);
      process.exit(1);
    }
  }

  run() {
    this.program.parse();
  }
}

if (require.main === module) {
  const cli = new ImmStGitCLI();
  cli.run();
}

module.exports = ImmStGitCLI;
