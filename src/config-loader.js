const fs = require('fs');
const path = require('path');

class ConfigLoader {
  constructor() {
    this.configPath = path.join(__dirname, '..', 'config.json');
    this.commandsPath = path.join(__dirname, '..', 'git-commands.json');
    this.config = null;
    this.commands = null;
  }

  loadConfig() {
    try {
      const configData = fs.readFileSync(this.configPath, 'utf8');
      this.config = JSON.parse(configData);
      return this.config;
    } catch (error) {
      throw new Error(`Failed to load config.json: ${error.message}`);
    }
  }

  loadCommands() {
    try {
      const commandsData = fs.readFileSync(this.commandsPath, 'utf8');
      this.commands = JSON.parse(commandsData);
      return this.commands;
    } catch (error) {
      throw new Error(`Failed to load git-commands.json: ${error.message}`);
    }
  }

  // Visibility of repos immstgit creates: private unless config.json says "public"
  getRepoVisibility() {
    if (!this.config) {
      this.loadConfig();
    }
    return this.config.repo_visibility === 'public' ? 'public' : 'private';
  }

  getToolPriority() {
    if (!this.config) {
      this.loadConfig();
    }
    return this.config.git_tools_order || [];
  }

  getToolCommands(toolName) {
    if (!this.commands) {
      this.loadCommands();
    }
    
    const tool = this.commands.git_tools[toolName];
    if (!tool) {
      return [];
    }

    if (tool.commands) {
      return tool.commands;
    }

    if (tool.categories) {
      return Object.keys(tool.categories);
    }

    return [];
  }

  getAllCustomCommands() {
    if (!this.commands) {
      this.loadCommands();
    }

    const customCommands = new Set();
    
    Object.values(this.commands.git_tools).forEach(tool => {
      if (tool.commands) {
        tool.commands.forEach(cmd => customCommands.add(cmd));
      }
      if (tool.categories) {
        Object.keys(tool.categories).forEach(cmd => customCommands.add(cmd));
      }
    });

    return Array.from(customCommands);
  }

  getToolInfo(toolName) {
    if (!this.commands) {
      this.loadCommands();
    }
    
    return this.commands.git_tools[toolName] || null;
  }
}

module.exports = ConfigLoader;
