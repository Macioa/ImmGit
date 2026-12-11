const { spawn, execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const chalk = require('chalk');
const ConfigLoader = require('./config-loader');

class GitWrapper {
  constructor() {
    this.configLoader = new ConfigLoader();
    this.toolPriority = this.configLoader.getToolPriority();
    this.customCommands = this.configLoader.getAllCustomCommands();
    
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

    await this.verifyAndInstallTool(toolName);

    const commandArgs = this.buildCommandArgs(toolName, command, args);
    const executable = this.getToolExecutable(toolName);
    
    return new Promise((resolve, reject) => {
      const child = spawn(executable, commandArgs.slice(1), {
        stdio: 'inherit'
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

  hasCustomOperation(command) {
    return this.overriddenCommands.includes(command) && 
           Object.prototype.hasOwnProperty.call(this.customOperations, command);
  }

  async executeCustomOperation(command, args) {
    const customHandler = this.customOperations[command];
    if (!customHandler) {
      throw new Error(`No custom handler found for command: ${command}`);
    }
    
    return await customHandler(args);
  }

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

  async submoduleHasChanges(submodulePath) {
    const originalCwd = process.cwd();
    
    try {
      process.chdir(path.join(originalCwd, submodulePath));
      
      const { execSync } = require('child_process');
      
      try {
        const stagedOutput = execSync('git diff --cached --quiet', { encoding: 'utf8' });
        const hasStaged = execSync('git diff --cached --name-only', { encoding: 'utf8' }).trim() !== '';
        
        const unstagedOutput = execSync('git diff --quiet', { encoding: 'utf8' });
        const hasUnstaged = execSync('git diff --name-only', { encoding: 'utf8' }).trim() !== '';
        
        return hasStaged || hasUnstaged;
      } catch (error) {
        return true;
      }
    } finally {
      process.chdir(originalCwd);
    }
  }

  async executeInSubmodule(submodulePath, command, args) {
    const adjustedArgs = this.adjustArgsForSubmodule(submodulePath, args);
    const originalCwd = process.cwd();
    
    try {
      process.chdir(path.join(originalCwd, submodulePath));
      console.log(chalk.cyan(`[${submodulePath}]`));
      return await this.runToolCommand('git', command, adjustedArgs);
    } catch (error) {
      console.warn(chalk.yellow(`Warning: ${error.message}`));
      return { tool: 'git', command, code: 0 }; // Return success to continue processing
    } finally {
      process.chdir(originalCwd);
    }
  }

  async customAdd(args) {
    if (this.hasSubmodules()) {
      const submodules = this.getSubmodules();
      
      for (const submodule of submodules) {
        try {
          const hasSubmoduleFiles = args.length === 0 || args.some(arg => 
            arg.startsWith(submodule.path + '/') || arg === '.' || arg === '-A' || arg === '--all'
          );
          
          if (hasSubmoduleFiles) {
            await this.executeInSubmodule(submodule.path, 'add', args);
          }
        } catch (error) {
          console.warn(`Failed to execute in submodule ${submodule.path}: ${error.message}`);
        }
      }
    }
    
    // Filter out submodule paths from main repository arguments
    const mainRepoArgs = args.filter(arg => {
      if (arg === '.' || arg === '-A' || arg === '--all') {
        return true; // Keep these special arguments
      }
      return !this.getSubmodules().some(submodule => arg.startsWith(submodule.path + '/'));
    });
    
    // Only run main repository command if there are arguments left or if it's a general add
    if (mainRepoArgs.length > 0 || args.length === 0 || args.includes('.') || args.includes('-A') || args.includes('--all')) {
      return this.runToolCommand('git', 'add', mainRepoArgs);
    }
    
    return { tool: 'git', command: 'add', code: 0 };
  }

  // Project folders beside the existing submodules that are not submodules yet
  findNewModules() {
    const submodules = this.getSubmodules();
    const known = new Set(submodules.map(s => s.path));
    const parents = [...new Set(submodules.map(s => path.posix.dirname(s.path)))];
    const manifests = ['mix.exs', 'package.json', 'go.mod', 'Cargo.toml', 'pyproject.toml'];

    return parents.flatMap(parent =>
      fs.readdirSync(path.join(process.cwd(), parent), { withFileTypes: true })
        .filter(entry => entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules')
        .map(entry => path.posix.join(parent, entry.name))
        .filter(dir => !known.has(dir))
        .filter(dir => manifests.some(file => fs.existsSync(path.join(process.cwd(), dir, file))))
    );
  }

  // A sibling submodule's url with its repo name swapped for the new folder's name
  siblingUrl(dir) {
    const sibling = this.getSubmodules().find(s => path.posix.dirname(s.path) === path.posix.dirname(dir));
    return sibling.url.replace(/[^/:]+?(\.git)?$/, `${path.posix.basename(dir)}$1`);
  }

  // Every repo immstgit creates gets LF line endings on every OS, whatever core.autocrlf says
  writeLineEndings(cwd) {
    const file = path.join(cwd, '.gitattributes');
    const binary = ['png', 'jpg', 'jpeg', 'gif', 'ico', 'webp', 'br', 'gz', 'zip', 'woff', 'woff2', 'ttf'];
    const content = [
      '# LF in the repo and in every checkout (Windows, Linux, Mac), whatever core.autocrlf says.',
      '* text=auto eol=lf',
      '',
      '# Windows scripts keep CRLF',
      '*.bat text eol=crlf',
      '*.cmd text eol=crlf',
      '*.ps1 text eol=crlf',
      '',
      '# Binary: never converted or diffed as text',
      ...binary.map(ext => `*.${ext} binary`),
      ''
    ].join('\n');

    if (!fs.existsSync(file)) fs.writeFileSync(file, content);
  }

  // Each new project folder becomes its own repo on main, then a submodule of the parent
  initNewModules() {
    this.findNewModules().forEach(dir => {
      const cwd = path.join(process.cwd(), dir);
      const url = this.siblingUrl(dir);
      const run = (command, options = {}) => execSync(command, { stdio: 'ignore', ...options });

      console.log(chalk.cyan(`[${dir}] new module -> ${url}`));
      this.writeLineEndings(cwd);
      if (!fs.existsSync(path.join(cwd, '.git'))) {
        run('git init -b main', { cwd });
        run('git config core.autocrlf false', { cwd });
        run('git add -A', { cwd });
        run('git commit -m "Initial commit"', { cwd });
      }
      try { run(`git rm -r -q --cached "${dir}"`); } catch (error) { /* not tracked by the parent */ }
      run(`git submodule add "${url}" "${dir}"`);
    });
  }

  // "private" (default) or "public": the project's `git config immstgit.visibility`, else config.json
  repoVisibility() {
    try {
      const local = execSync('git config --get immstgit.visibility', { encoding: 'utf8' }).trim();
      if (local === 'public' || local === 'private') return local;
    } catch (error) { /* not set for this project */ }
    return this.configLoader.getRepoVisibility();
  }

  // A remote url (https or ssh) as its web page
  webUrl(url) {
    return url.replace(/\.git$/, '').replace(/^git@([^:]+):/, 'https://$1/');
  }

  // Each submodule's README links to the parent repo and every sibling, between immstgit markers
  syncReadmeLinks() {
    const start = '<!-- immstgit:repos -->';
    const end = '<!-- /immstgit:repos -->';
    const submodules = this.getSubmodules();
    let parentUrl = '';
    try { parentUrl = execSync('git remote get-url origin', { encoding: 'utf8' }).trim(); } catch (error) { /* no origin */ }
    const parentName = parentUrl ? path.posix.basename(this.webUrl(parentUrl)) : path.basename(process.cwd());
    const link = (name, url) => (url ? `[${name}](${this.webUrl(url)})` : `\`${name}\``);

    submodules.forEach(submodule => {
      const readme = path.join(process.cwd(), submodule.path, 'README.md');
      const siblings = submodules
        .filter(other => other.path !== submodule.path)
        .map(other => `- ${link(path.posix.basename(this.webUrl(other.url)), other.url)} (\`${other.path}\`)`);
      const block = [
        start,
        '## Repositories',
        '',
        `Part of ${link(parentName, parentUrl)}. Other apps:`,
        '',
        ...siblings,
        end
      ].join('\n');
      const current = fs.existsSync(readme) ? fs.readFileSync(readme, 'utf8') : `# ${path.posix.basename(submodule.path)}\n`;
      const from = current.indexOf(start);
      const to = current.indexOf(end);
      const next = from >= 0 && to > from
        ? current.slice(0, from) + block + current.slice(to + end.length)
        : `${current.replace(/\s*$/, '')}\n\n${block}\n`;

      if (next !== current) {
        fs.writeFileSync(readme, next);
        execSync('git add README.md', { cwd: path.join(process.cwd(), submodule.path), stdio: 'ignore' });
      }
    });
  }

  // Before pushing a submodule: set origin and create its remote repo (private by default) when missing
  ensureRemote(submodule) {
    const cwd = path.join(process.cwd(), submodule.path);
    const run = command => execSync(command, { cwd, stdio: 'ignore' });
    const succeeds = command => { try { run(command); return true; } catch (error) { return false; } };
    const repo = submodule.url.replace(/\.git$/, '').split(/[/:]/).slice(-2).join('/');

    if (!succeeds('git remote get-url origin')) run(`git remote add origin "${submodule.url}"`);
    // An unreachable remote does not exist yet: create it (an empty one is reachable)
    if (!succeeds('git ls-remote origin')) {
      const visibility = this.repoVisibility();
      console.log(chalk.cyan(`[${submodule.path}] creating ${visibility} repo ${repo}`));
      // gh's own message (rate limit, auth) is shown when the create fails
      execSync(`gh repo create ${repo} --${visibility}`, { cwd, stdio: 'inherit' });
    }
    // No upstream yet: the push sets it
    return !succeeds('git rev-parse --abbrev-ref --symbolic-full-name @{u}');
  }

  async customCommit(args) {
    if (this.hasSubmodules()) {
      this.initNewModules();
      this.syncReadmeLinks();
      const submodules = this.getSubmodules();
      
      for (const submodule of submodules) {
        try {
          const hasChanges = await this.submoduleHasChanges(submodule.path);
          if (hasChanges) {
            await this.executeInSubmodule(submodule.path, 'commit', args);
            // Stage the submodule's new commit so the parent commit points at it
            execSync(`git add "${submodule.path}"`, { stdio: 'ignore' });
          }
        } catch (error) {
          console.warn(`Failed to execute in submodule ${submodule.path}: ${error.message}`);
        }
      }
    }
    
    return this.runToolCommand('git', 'commit', args);
  }

  async customBranch(args) {
    if (this.hasSubmodules()) {
      const submodules = this.getSubmodules();
      
      for (const submodule of submodules) {
        try {
          await this.executeInSubmodule(submodule.path, 'branch', args);
        } catch (error) {
          console.warn(`Failed to execute in submodule ${submodule.path}: ${error.message}`);
        }
      }
    }
    
    return this.runToolCommand('git', 'branch', args);
  }

  async customPush(args) {
    if (this.hasSubmodules()) {
      const submodules = this.getSubmodules();
      
      for (const submodule of submodules) {
        try {
          // A new remote has no upstream yet: push the current branch and track it
          const pushArgs = this.ensureRemote(submodule) ? ['-u', 'origin', 'HEAD', ...args] : args;
          await this.executeInSubmodule(submodule.path, 'push', pushArgs);
        } catch (error) {
          console.warn(`Failed to execute in submodule ${submodule.path}: ${error.message}`);
        }
      }
    }
    
    return this.runToolCommand('git', 'push', args);
  }

  async customClone(args) {
    return this.runToolCommand('git', 'clone', args);
  }

  async customPull(args) {
    if (this.hasSubmodules()) {
      const submodules = this.getSubmodules();
      
      for (const submodule of submodules) {
        try {
          await this.executeInSubmodule(submodule.path, 'pull', args);
        } catch (error) {
          console.warn(`Failed to execute in submodule ${submodule.path}: ${error.message}`);
        }
      }
    }
    
    return this.runToolCommand('git', 'pull', args);
  }

  async customFetch(args) {
    if (this.hasSubmodules()) {
      const submodules = this.getSubmodules();
      
      for (const submodule of submodules) {
        try {
          await this.executeInSubmodule(submodule.path, 'fetch', args);
        } catch (error) {
          console.warn(`Failed to execute in submodule ${submodule.path}: ${error.message}`);
        }
      }
    }
    
    return this.runToolCommand('git', 'fetch', args);
  }

  async customCheckout(args) {
    if (this.hasSubmodules()) {
      const submodules = this.getSubmodules();
      
      for (const submodule of submodules) {
        try {
          await this.executeInSubmodule(submodule.path, 'checkout', args);
        } catch (error) {
          console.warn(`Failed to execute in submodule ${submodule.path}: ${error.message}`);
        }
      }
    }
    
    return this.runToolCommand('git', 'checkout', args);
  }

  async customMerge(args) {
    if (this.hasSubmodules()) {
      const submodules = this.getSubmodules();
      
      for (const submodule of submodules) {
        try {
          await this.executeInSubmodule(submodule.path, 'merge', args);
        } catch (error) {
          console.warn(`Failed to execute in submodule ${submodule.path}: ${error.message}`);
        }
      }
    }
    
    return this.runToolCommand('git', 'merge', args);
  }

  async customRebase(args) {
    if (this.hasSubmodules()) {
      const submodules = this.getSubmodules();
      
      for (const submodule of submodules) {
        try {
          await this.executeInSubmodule(submodule.path, 'rebase', args);
        } catch (error) {
          console.warn(`Failed to execute in submodule ${submodule.path}: ${error.message}`);
        }
      }
    }
    
    return this.runToolCommand('git', 'rebase', args);
  }

  async customStatus(args) {
    if (this.hasSubmodules()) {
      const submodules = this.getSubmodules();
      
      for (const submodule of submodules) {
        try {
          await this.executeInSubmodule(submodule.path, 'status', args);
        } catch (error) {
          console.warn(`Failed to execute in submodule ${submodule.path}: ${error.message}`);
        }
      }
    }
    
    return this.runToolCommand('git', 'status', args);
  }

  async customDiff(args) {
    if (this.hasSubmodules()) {
      const submodules = this.getSubmodules();
      
      for (const submodule of submodules) {
        try {
          await this.executeInSubmodule(submodule.path, 'diff', args);
        } catch (error) {
          console.warn(`Failed to execute in submodule ${submodule.path}: ${error.message}`);
        }
      }
    }
    
    return this.runToolCommand('git', 'diff', args);
  }

  async customReset(args) {
    if (this.hasSubmodules()) {
      const submodules = this.getSubmodules();
      
      for (const submodule of submodules) {
        try {
          await this.executeInSubmodule(submodule.path, 'reset', args);
        } catch (error) {
          console.warn(`Failed to execute in submodule ${submodule.path}: ${error.message}`);
        }
      }
    }
    
    return this.runToolCommand('git', 'reset', args);
  }

  async customRm(args) {
    if (this.hasSubmodules()) {
      const submodules = this.getSubmodules();
      
      for (const submodule of submodules) {
        try {
          await this.executeInSubmodule(submodule.path, 'rm', args);
        } catch (error) {
          console.warn(`Failed to execute in submodule ${submodule.path}: ${error.message}`);
        }
      }
    }
    
    return this.runToolCommand('git', 'rm', args);
  }

  async customGrep(args) {
    if (this.hasSubmodules()) {
      const submodules = this.getSubmodules();
      
      for (const submodule of submodules) {
        try {
          await this.executeInSubmodule(submodule.path, 'grep', args);
        } catch (error) {
          console.warn(`Failed to execute in submodule ${submodule.path}: ${error.message}`);
        }
      }
    }
    
    return this.runToolCommand('git', 'grep', args);
  }

  getOverriddenCommands() {
    return this.overriddenCommands;
  }

  getCustomOperations() {
    return Object.keys(this.customOperations);
  }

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

  isToolInstalled(toolName) {
    try {
      const executable = this.getToolExecutable(toolName);
      // `where` on Windows (cmd/PowerShell have no `which`), `command -v` on macOS and Linux
      const lookup = process.platform === 'win32' ? 'where' : 'command -v';
      execSync(`${lookup} ${executable}`, { stdio: 'ignore' });
      return true;
    } catch (error) {
      return false;
    }
  }

  getToolExecutable(toolName) {
    const toolInfo = this.configLoader.getToolInfo(toolName);
    return toolInfo?.executable || toolName;
  }

  async installTool(toolName) {
    const installCommands = this.getInstallCommands(toolName);
    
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

  getInstallCommands(toolName) {
    const toolInfo = this.configLoader.getToolInfo(toolName);
    
    if (toolInfo?.install_commands) {
      return toolInfo.install_commands;
    }
    
    return [`brew install ${toolName}`, `apt-get install -y ${toolName}`];
  }

  async verifyAndInstallTool(toolName) {
    if (!this.isToolInstalled(toolName)) {
      console.log(`Tool '${toolName}' is not installed. Attempting to install...`);
      await this.installTool(toolName);
      
      if (!this.isToolInstalled(toolName)) {
        throw new Error(`Failed to install ${toolName}. Please install manually.`);
      }
      
      console.log(`Successfully installed ${toolName}`);
    }
  }

  async getToolVersion(toolName) {
    if (!this.isToolInstalled(toolName)) {
      return null;
    }

    try {
      const executable = this.getToolExecutable(toolName);
      const versionCommand = this.getVersionCommand(toolName);
      const output = execSync(`${executable} ${versionCommand}`, { 
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'pipe']
      });
      return output.trim();
    } catch (error) {
      return 'Version unavailable';
    }
  }

  getVersionCommand(toolName) {
    const versionCommands = {
      'git': '--version',
      'github_cli': '--version',
      'gitlab_cli': '--version',
      'repo_tool': '--version'
    };
    return versionCommands[toolName] || '--version';
  }

  async getAllToolVersions() {
    const versions = {};
    
    for (const toolName of this.toolPriority) {
      if (this.isToolInstalled(toolName)) {
        versions[toolName] = await this.getToolVersion(toolName);
      }
    }
    
    return versions;
  }

  async getAllToolStatus() {
    const status = {};
    
    for (const toolName of this.toolPriority) {
      const toolInfo = this.configLoader.getToolInfo(toolName);
      const installed = this.isToolInstalled(toolName);
      
      status[toolName] = {
        installed,
        executable: this.getToolExecutable(toolName),
        description: toolInfo?.description || 'No description available',
        version: installed ? await this.getToolVersion(toolName) : null
      };
    }
    
    return status;
  }
}

module.exports = GitWrapper;
