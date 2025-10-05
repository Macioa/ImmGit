const { spawn, execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const ConfigLoader = require('./config-loader');

class GitWrapper {
  constructor() {
    this.configLoader = new ConfigLoader();
    this.toolPriority = this.configLoader.getToolPriority();
    this.customCommands = this.configLoader.getAllCustomCommands();
    
    // List of commands that will be overridden with custom operations
    this.overriddenCommands = [
      'add',
      'commit',
      'branch',
      'push',
      'clone',
      'pull',
      'fetch',
      'checkout',
      'merge',
      'rebase',
      'status',
      'diff',
      'reset',
      'rm',
      'grep'
    ];
    
    this.customOperations = {
      'add': this.customAdd.bind(this),
      'commit': this.customCommit.bind(this),
      'branch': this.customBranch.bind(this),
      'push': this.customPush.bind(this),
      'clone': this.customClone.bind(this),
      'pull': this.customPull.bind(this),
      'fetch': this.customFetch.bind(this),
      'checkout': this.customCheckout.bind(this),
      'merge': this.customMerge.bind(this),
      'rebase': this.customRebase.bind(this),
      'status': this.customStatus.bind(this),
      'diff': this.customDiff.bind(this),
      'reset': this.customReset.bind(this),
      'rm': this.customRm.bind(this),
      'grep': this.customGrep.bind(this)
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

  // Submodule detection and management
  hasSubmodules() {
    try {
      const gitmodulesPath = path.join(process.cwd(), '.gitmodules');
      return fs.existsSync(gitmodulesPath);
    } catch (error) {
      return false;
    }
  }

  getSubmodules() {
    if (!this.hasSubmodules()) {
      return [];
    }

    try {
      const gitmodulesPath = path.join(process.cwd(), '.gitmodules');
      const content = fs.readFileSync(gitmodulesPath, 'utf8');
      const submodules = [];
      
      const lines = content.split('\n');
      let currentSubmodule = {};
      
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith('[submodule')) {
          if (Object.keys(currentSubmodule).length > 0 && currentSubmodule.path && currentSubmodule.url) {
            submodules.push(currentSubmodule);
          }
          currentSubmodule = {};
        } else if (trimmed.startsWith('path = ')) {
          currentSubmodule.path = trimmed.substring(7);
        } else if (trimmed.startsWith('url = ')) {
          currentSubmodule.url = trimmed.substring(6);
        }
      }
      
      if (Object.keys(currentSubmodule).length > 0 && currentSubmodule.path && currentSubmodule.url) {
        submodules.push(currentSubmodule);
      }
      
      return submodules;
    } catch (error) {
      return [];
    }
  }

  adjustArgsForSubmodule(submodulePath, args) {
    return args.map(arg => {
      if (arg.startsWith(submodulePath + '/')) {
        return arg.substring(submodulePath.length + 1);
      }
      return arg;
    });
  }

  async executeInSubmodule(submodulePath, command, args) {
    const adjustedArgs = this.adjustArgsForSubmodule(submodulePath, args);
    const originalCwd = process.cwd();
    
    try {
      process.chdir(path.join(originalCwd, submodulePath));
      return await this.runToolCommand('git', command, adjustedArgs);
    } finally {
      process.chdir(originalCwd);
    }
  }

  // Custom operation handlers
  async customAdd(args) {
    console.log('➕ Custom Add Operation');
    console.log('📁 Submodule-aware git add...');
    
    if (this.hasSubmodules()) {
      console.log('📁 Submodules detected, executing in submodules first...');
      const submodules = this.getSubmodules();
      
      for (const submodule of submodules) {
        console.log(`  📂 Processing submodule: ${submodule.path}`);
        try {
          await this.executeInSubmodule(submodule.path, 'add', args);
        } catch (error) {
          console.warn(`    ⚠️  Failed to execute in submodule ${submodule.path}: ${error.message}`);
        }
      }
      
      console.log('📁 Executing in main repository...');
    }
    
    return this.runToolCommand('git', 'add', args);
  }

  async customCommit(args) {
    console.log('💾 Custom Commit Operation');
    console.log('📁 Submodule-aware git commit...');
    
    if (this.hasSubmodules()) {
      console.log('📁 Submodules detected, executing in submodules first...');
      const submodules = this.getSubmodules();
      
      for (const submodule of submodules) {
        console.log(`  📂 Processing submodule: ${submodule.path}`);
        try {
          await this.executeInSubmodule(submodule.path, 'commit', args);
        } catch (error) {
          console.warn(`    ⚠️  Failed to execute in submodule ${submodule.path}: ${error.message}`);
        }
      }
      
      console.log('📁 Executing in main repository...');
    }
    
    return this.runToolCommand('git', 'commit', args);
  }

  async customBranch(args) {
    console.log('🌿 Custom Branch Operation');
    console.log('📁 Submodule-aware git branch...');
    
    if (this.hasSubmodules()) {
      console.log('📁 Submodules detected, executing in submodules first...');
      const submodules = this.getSubmodules();
      
      for (const submodule of submodules) {
        console.log(`  📂 Processing submodule: ${submodule.path}`);
        try {
          await this.executeInSubmodule(submodule.path, 'branch', args);
        } catch (error) {
          console.warn(`    ⚠️  Failed to execute in submodule ${submodule.path}: ${error.message}`);
        }
      }
      
      console.log('📁 Executing in main repository...');
    }
    
    return this.runToolCommand('git', 'branch', args);
  }

  async customPush(args) {
    console.log('⬆️  Custom Push Operation');
    console.log('📁 Submodule-aware git push...');
    
    if (this.hasSubmodules()) {
      console.log('📁 Submodules detected, executing in submodules first...');
      const submodules = this.getSubmodules();
      
      for (const submodule of submodules) {
        console.log(`  📂 Processing submodule: ${submodule.path}`);
        try {
          await this.executeInSubmodule(submodule.path, 'push', args);
        } catch (error) {
          console.warn(`    ⚠️  Failed to execute in submodule ${submodule.path}: ${error.message}`);
        }
      }
      
      console.log('📁 Executing in main repository...');
    }
    
    return this.runToolCommand('git', 'push', args);
  }

  async customClone(args) {
    console.log('📥 Custom Clone Operation');
    console.log('📁 Submodule-aware git clone...');
    
    // Clone operations typically don't need submodule processing
    return this.runToolCommand('git', 'clone', args);
  }

  async customPull(args) {
    console.log('⬇️  Custom Pull Operation');
    console.log('📁 Submodule-aware git pull...');
    
    if (this.hasSubmodules()) {
      console.log('📁 Submodules detected, executing in submodules first...');
      const submodules = this.getSubmodules();
      
      for (const submodule of submodules) {
        console.log(`  📂 Processing submodule: ${submodule.path}`);
        try {
          await this.executeInSubmodule(submodule.path, 'pull', args);
        } catch (error) {
          console.warn(`    ⚠️  Failed to execute in submodule ${submodule.path}: ${error.message}`);
        }
      }
      
      console.log('📁 Executing in main repository...');
    }
    
    return this.runToolCommand('git', 'pull', args);
  }

  async customFetch(args) {
    console.log('📡 Custom Fetch Operation');
    console.log('📁 Submodule-aware git fetch...');
    
    if (this.hasSubmodules()) {
      console.log('📁 Submodules detected, executing in submodules first...');
      const submodules = this.getSubmodules();
      
      for (const submodule of submodules) {
        console.log(`  📂 Processing submodule: ${submodule.path}`);
        try {
          await this.executeInSubmodule(submodule.path, 'fetch', args);
        } catch (error) {
          console.warn(`    ⚠️  Failed to execute in submodule ${submodule.path}: ${error.message}`);
        }
      }
      
      console.log('📁 Executing in main repository...');
    }
    
    return this.runToolCommand('git', 'fetch', args);
  }

  async customCheckout(args) {
    console.log('🔄 Custom Checkout Operation');
    console.log('📁 Submodule-aware git checkout...');
    
    if (this.hasSubmodules()) {
      console.log('📁 Submodules detected, executing in submodules first...');
      const submodules = this.getSubmodules();
      
      for (const submodule of submodules) {
        console.log(`  📂 Processing submodule: ${submodule.path}`);
        try {
          await this.executeInSubmodule(submodule.path, 'checkout', args);
        } catch (error) {
          console.warn(`    ⚠️  Failed to execute in submodule ${submodule.path}: ${error.message}`);
        }
      }
      
      console.log('📁 Executing in main repository...');
    }
    
    return this.runToolCommand('git', 'checkout', args);
  }

  async customMerge(args) {
    console.log('🔀 Custom Merge Operation');
    console.log('📁 Submodule-aware git merge...');
    
    if (this.hasSubmodules()) {
      console.log('📁 Submodules detected, executing in submodules first...');
      const submodules = this.getSubmodules();
      
      for (const submodule of submodules) {
        console.log(`  📂 Processing submodule: ${submodule.path}`);
        try {
          await this.executeInSubmodule(submodule.path, 'merge', args);
        } catch (error) {
          console.warn(`    ⚠️  Failed to execute in submodule ${submodule.path}: ${error.message}`);
        }
      }
      
      console.log('📁 Executing in main repository...');
    }
    
    return this.runToolCommand('git', 'merge', args);
  }

  async customRebase(args) {
    console.log('🎯 Custom Rebase Operation');
    console.log('📁 Submodule-aware git rebase...');
    
    if (this.hasSubmodules()) {
      console.log('📁 Submodules detected, executing in submodules first...');
      const submodules = this.getSubmodules();
      
      for (const submodule of submodules) {
        console.log(`  📂 Processing submodule: ${submodule.path}`);
        try {
          await this.executeInSubmodule(submodule.path, 'rebase', args);
        } catch (error) {
          console.warn(`    ⚠️  Failed to execute in submodule ${submodule.path}: ${error.message}`);
        }
      }
      
      console.log('📁 Executing in main repository...');
    }
    
    return this.runToolCommand('git', 'rebase', args);
  }

  async customStatus(args) {
    console.log('🔍 Custom Status Operation');
    console.log('📁 Submodule-aware git status...');
    
    if (this.hasSubmodules()) {
      console.log('📁 Submodules detected, executing in submodules first...');
      const submodules = this.getSubmodules();
      
      for (const submodule of submodules) {
        console.log(`  📂 Processing submodule: ${submodule.path}`);
        try {
          await this.executeInSubmodule(submodule.path, 'status', args);
        } catch (error) {
          console.warn(`    ⚠️  Failed to execute in submodule ${submodule.path}: ${error.message}`);
        }
      }
      
      console.log('📁 Executing in main repository...');
    }
    
    return this.runToolCommand('git', 'status', args);
  }

  async customDiff(args) {
    console.log('📊 Custom Diff Operation');
    console.log('📁 Submodule-aware git diff...');
    
    if (this.hasSubmodules()) {
      console.log('📁 Submodules detected, executing in submodules first...');
      const submodules = this.getSubmodules();
      
      for (const submodule of submodules) {
        console.log(`  📂 Processing submodule: ${submodule.path}`);
        try {
          await this.executeInSubmodule(submodule.path, 'diff', args);
        } catch (error) {
          console.warn(`    ⚠️  Failed to execute in submodule ${submodule.path}: ${error.message}`);
        }
      }
      
      console.log('📁 Executing in main repository...');
    }
    
    return this.runToolCommand('git', 'diff', args);
  }

  async customReset(args) {
    console.log('🔄 Custom Reset Operation');
    console.log('📁 Submodule-aware git reset...');
    
    if (this.hasSubmodules()) {
      console.log('📁 Submodules detected, executing in submodules first...');
      const submodules = this.getSubmodules();
      
      for (const submodule of submodules) {
        console.log(`  📂 Processing submodule: ${submodule.path}`);
        try {
          await this.executeInSubmodule(submodule.path, 'reset', args);
        } catch (error) {
          console.warn(`    ⚠️  Failed to execute in submodule ${submodule.path}: ${error.message}`);
        }
      }
      
      console.log('📁 Executing in main repository...');
    }
    
    return this.runToolCommand('git', 'reset', args);
  }

  async customRm(args) {
    console.log('🗑️  Custom Rm Operation');
    console.log('📁 Submodule-aware git rm...');
    
    if (this.hasSubmodules()) {
      console.log('📁 Submodules detected, executing in submodules first...');
      const submodules = this.getSubmodules();
      
      for (const submodule of submodules) {
        console.log(`  📂 Processing submodule: ${submodule.path}`);
        try {
          await this.executeInSubmodule(submodule.path, 'rm', args);
        } catch (error) {
          console.warn(`    ⚠️  Failed to execute in submodule ${submodule.path}: ${error.message}`);
        }
      }
      
      console.log('📁 Executing in main repository...');
    }
    
    return this.runToolCommand('git', 'rm', args);
  }

  async customGrep(args) {
    console.log('🔍 Custom Grep Operation');
    console.log('📁 Submodule-aware git grep...');
    
    if (this.hasSubmodules()) {
      console.log('📁 Submodules detected, executing in submodules first...');
      const submodules = this.getSubmodules();
      
      for (const submodule of submodules) {
        console.log(`  📂 Processing submodule: ${submodule.path}`);
        try {
          await this.executeInSubmodule(submodule.path, 'grep', args);
        } catch (error) {
          console.warn(`    ⚠️  Failed to execute in submodule ${submodule.path}: ${error.message}`);
        }
      }
      
      console.log('📁 Executing in main repository...');
    }
    
    return this.runToolCommand('git', 'grep', args);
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
