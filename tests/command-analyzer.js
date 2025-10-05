const GitWrapper = require('../src/git-wrapper');

class CommandRoutingAnalyzer {
  constructor() {
    this.gitWrapper = new GitWrapper();
    this.routingResults = {};
  }

  analyzeAllCommands() {
    console.log('🔍 Analyzing Command Routing...\n');
    
    const allCommands = this.gitWrapper.configLoader.getAllCustomCommands();
    const toolPriority = this.gitWrapper.getToolPriority();
    
    console.log(`📊 Found ${allCommands.length} total commands across all tools\n`);
    console.log(`🔄 Tool Priority Order: ${toolPriority.join(' → ')}\n`);
    
    // Analyze each command
    allCommands.forEach(command => {
      const tool = this.gitWrapper.findToolForCommand(command);
      if (!this.routingResults[tool]) {
        this.routingResults[tool] = [];
      }
      this.routingResults[tool].push(command);
    });

    // Display results
    this.displayRoutingResults();
    this.displayConflicts();
    this.displayStatistics();
  }

  displayRoutingResults() {
    console.log('📋 Command Routing Results:\n');
    
    Object.entries(this.routingResults).forEach(([tool, commands]) => {
      const toolInfo = this.gitWrapper.configLoader.getToolInfo(tool);
      console.log(`🔧 ${tool.toUpperCase()}`);
      console.log(`   Description: ${toolInfo.description}`);
      console.log(`   Commands (${commands.length}): ${commands.join(', ')}`);
      console.log('');
    });
  }

  displayConflicts() {
    console.log('⚠️  Command Conflicts (same command in multiple tools):\n');
    
    const toolPriority = this.gitWrapper.getToolPriority();
    const conflicts = [];
    
    // Get all unique commands across all tools
    const allCommands = new Set();
    toolPriority.forEach(tool => {
      const toolCommands = this.gitWrapper.configLoader.getToolCommands(tool);
      toolCommands.forEach(cmd => allCommands.add(cmd));
    });
    
    // Check each command against all tools
    allCommands.forEach(command => {
      const toolsWithCommand = [];
      
      toolPriority.forEach(tool => {
        const toolCommands = this.gitWrapper.configLoader.getToolCommands(tool);
        if (toolCommands.includes(command)) {
          toolsWithCommand.push(tool);
        }
      });
      
      if (toolsWithCommand.length > 1) {
        const routedTo = this.gitWrapper.findToolForCommand(command);
        conflicts.push({
          command,
          tools: toolsWithCommand,
          routedTo
        });
      }
    });
    
    if (conflicts.length === 0) {
      console.log('✅ No command conflicts found!');
    } else {
      conflicts.forEach(({ command, tools, routedTo }) => {
        console.log(`   "${command}" exists in: ${tools.join(', ')} → routed to ${routedTo}`);
      });
    }
    console.log('');
  }

  displayStatistics() {
    console.log('📈 Routing Statistics:\n');
    
    const totalCommands = Object.values(this.routingResults)
      .reduce((sum, commands) => sum + commands.length, 0);
    
    Object.entries(this.routingResults).forEach(([tool, commands]) => {
      const percentage = ((commands.length / totalCommands) * 100).toFixed(1);
      console.log(`   ${tool}: ${commands.length} commands (${percentage}%)`);
    });
    
    console.log(`\n   Total: ${totalCommands} commands`);
    console.log('');
  }

  testSpecificCommands(testCommands) {
    console.log('🧪 Testing Specific Commands:\n');
    
    testCommands.forEach(command => {
      const tool = this.gitWrapper.findToolForCommand(command);
      const toolInfo = this.gitWrapper.configLoader.getToolInfo(tool);
      
      console.log(`   "${command}" → ${tool} (${toolInfo.description})`);
    });
    console.log('');
  }
}

// Run the analysis if this file is executed directly
if (require.main === module) {
  const analyzer = new CommandRoutingAnalyzer();
  
  // Analyze all commands
  analyzer.analyzeAllCommands();
  
  // Test some specific commands
  const testCommands = [
    'add', 'commit', 'push', 'status', 'diff',
    'pr', 'issue', 'auth',
    'mr', 'ci',
    'sync', 'upload', 'init'
  ];
  
  analyzer.testSpecificCommands(testCommands);
}

module.exports = CommandRoutingAnalyzer;
