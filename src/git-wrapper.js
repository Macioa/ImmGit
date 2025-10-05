const { spawn, execSync } = require('child_process');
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

    // Verify tool is installed before executing command
    await this.verifyAndInstallTool(toolName);

    const commandArgs = this.buildCommandArgs(toolName, command, args);
    const executable = this.getToolExecutable(toolName);
    
    return new Promise((resolve, reject) => {
      const child = spawn(executable, commandArgs.slice(1), {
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
    const executable = this.getToolExecutable(toolName);
    return [executable, command, ...args];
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

  // Check installation status of all tools
  async checkAllToolsStatus() {
    const status = {};
    
    for (const toolName of this.toolPriority) {
      status[toolName] = {
        installed: this.isToolInstalled(toolName),
        executable: this.getToolExecutable(toolName)
      };
    }
    
    return status;
  }

  // Verify if a tool is installed
  isToolInstalled(toolName) {
    try {
      const executable = this.getToolExecutable(toolName);
      execSync(`which ${executable}`, { stdio: 'ignore' });
      return true;
    } catch (error) {
      return false;
    }
  }

  // Get the executable name for a tool
  getToolExecutable(toolName) {
    const toolInfo = this.configLoader.getToolInfo(toolName);
    return toolInfo?.executable || toolName;
  }

  // Install a tool using the appropriate package manager
  async installTool(toolName) {
    const installCommands = this.getInstallCommands(toolName);
    
    // For repo_tool, we need to run commands sequentially
    if (toolName === 'repo_tool') {
      try {
        console.log(`Installing ${toolName} using sequential commands`);
        for (const command of installCommands) {
          console.log(`Running: ${command}`);
          execSync(command, { stdio: 'inherit' });
        }
        return true;
      } catch (error) {
        throw new Error(`Failed to install ${toolName}: ${error.message}`);
      }
    }
    
    // For other tools, try each installation method
    for (const command of installCommands) {
      try {
        console.log(`Installing ${toolName} using: ${command}`);
        execSync(command, { stdio: 'inherit' });
        return true;
      } catch (error) {
        console.warn(`Failed to install ${toolName} with: ${command}`);
        continue;
      }
    }
    
    throw new Error(`Failed to install ${toolName} with any available method`);
  }

  // Get installation commands for each tool
  getInstallCommands(toolName) {
    const toolInfo = this.configLoader.getToolInfo(toolName);
    
    if (toolInfo?.install_commands) {
      return toolInfo.install_commands;
    }
    
    // Fallback installation commands
    return [`brew install ${toolName}`, `apt-get install -y ${toolName}`];
  }

  // Verify tool is installed and install if missing
  async verifyAndInstallTool(toolName) {
    if (!this.isToolInstalled(toolName)) {
      console.log(`Tool '${toolName}' is not installed. Attempting to install...`);
      await this.installTool(toolName);
      
      // Verify installation was successful
      if (!this.isToolInstalled(toolName)) {
        throw new Error(`Failed to install ${toolName}. Please install manually.`);
      }
      
      console.log(`Successfully installed ${toolName}`);
    }
  }
}

module.exports = GitWrapper;
