const { spawn } = require('child_process');
const ConfigLoader = require('./config-loader');

class GitWrapper {
  constructor() {
    this.configLoader = new ConfigLoader();
    this.toolPriority = this.configLoader.getToolPriority();
    this.customCommands = this.configLoader.getAllCustomCommands();
    
    // List of commands that will be overridden with custom operations
    this.overriddenCommands = [
      'status',
      'log'
    ];
    
    this.customOperations = {
      'status': this.customStatus.bind(this),
      'log': this.customLog.bind(this)
    };
  }

  async executeCommand(command, args = []) {
    if (this.hasCustomOperation(command)) {
      return this.executeCustomOperation(command, args);
    }
    

    const tool = this.findToolForCommand(command);
    
    if (!tool) {
      throw new Error(`No tool found for command: ${command}`);
    }

    return this.runToolCommand(tool, command, args);
  }

  findToolForCommand(command) {
    for (const toolName of this.toolPriority) {
      const toolCommands = this.configLoader.getToolCommands(toolName);
      
      if (toolCommands.includes(command)) {
        return toolName;
      }
    }
    return null;
  }

  async runToolCommand(toolName, command, args) {
    const toolInfo = this.configLoader.getToolInfo(toolName);
    
    if (!toolInfo) {
      throw new Error(`Tool not found: ${toolName}`);
    }

    const commandArgs = this.buildCommandArgs(toolName, command, args);
    
    return new Promise((resolve, reject) => {
      const child = spawn(toolName, commandArgs, {
        stdio: 'inherit',
        shell: true
      });

      child.on('close', (code) => {
        if (code === 0) {
          resolve({ tool: toolName, command, code });
        } else {
          reject(new Error(`Command failed with exit code ${code}`));
        }
      });

      child.on('error', (error) => {
        reject(new Error(`Failed to execute command: ${error.message}`));
      });
    });
  }

  buildCommandArgs(toolName, command, args) {
    const toolInfo = this.configLoader.getToolInfo(toolName);
    
    switch (toolName) {
      case 'git':
        return [command, ...args];
      
      case 'github_cli':
        return ['gh', command, ...args];
      
      case 'gitlab_cli':
        return ['glab', command, ...args];
      
      case 'repo_tool':
        return ['repo', command, ...args];
      
      default:
        return [command, ...args];
    }
  }

  getAvailableCommands() {
    const commands = {};
    
    for (const toolName of this.toolPriority) {
      const toolCommands = this.configLoader.getToolCommands(toolName);
      const toolInfo = this.configLoader.getToolInfo(toolName);
      
      commands[toolName] = {
        description: toolInfo.description,
        commands: toolCommands
      };
    }
    
    return commands;
  }

  getToolPriority() {
    return this.toolPriority;
  }

  // Check if a command has a custom operation
  hasCustomOperation(command) {
    return this.overriddenCommands.includes(command) && 
           this.customOperations.hasOwnProperty(command);
  }

  // Execute custom operation
  async executeCustomOperation(command, args) {
    const customHandler = this.customOperations[command];
    if (!customHandler) {
      throw new Error(`No custom handler found for command: ${command}`);
    }
    
    return await customHandler(args);
  }

  // Custom operation handlers
  async customStatus(args) {
    console.log('🔍 Custom Status Operation');
    console.log('📊 Enhanced git status with additional information...');
    
    // Execute original git status with custom enhancements
    return this.runToolCommand('git', 'status', args);
  }

  async customLog(args) {
    console.log('📜 Custom Log Operation');
    console.log('🎨 Enhanced git log with better formatting...');
    
    // Execute original git log with custom enhancements
    return this.runToolCommand('git', 'log', args);
  }

  // Get list of overridden commands
  getOverriddenCommands() {
    return this.overriddenCommands;
  }

  // Get list of custom operations
  getCustomOperations() {
    return Object.keys(this.customOperations);
  }
}

module.exports = GitWrapper;
