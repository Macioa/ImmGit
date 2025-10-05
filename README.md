# igit

A unified CLI wrapper for Git, GitHub CLI, GitLab CLI, and Google's Repo tool.

## Overview

igit provides a single interface to work with multiple git-related tools by intelligently routing commands to the appropriate tool based on a configurable priority system.

## Features

- **Unified Interface**: Single command-line tool for all git operations
- **Tool Prioritization**: Configurable priority order for command routing
- **Command Override**: Custom operations can override default tool behavior
- **Automatic Fallback**: Commands not recognized by one tool are forwarded to the next
- **Help Integration**: Built-in help for all supported tools

## Installation

```bash
npm install
```

## Usage

### Basic Commands

```bash
# Execute git commands
igit add .
igit commit -m "Initial commit"
igit push origin main

# Execute GitHub CLI commands
igit pr create --title "New feature"
igit issue list

# Execute GitLab CLI commands
igit mr create --title "Bug fix"
igit ci list

# Execute Google Repo tool commands
igit sync
igit upload
```

### Management Commands

```bash
# List all available commands by tool
igit list

# Show tool priority order
igit priority

# Get help for a specific tool
igit help-tool git
igit help-tool github_cli
igit help-tool gitlab_cli
igit help-tool repo_tool
```

## Configuration

The tool uses two configuration files:

### config.json
Defines the priority order of tools:
```json
{
  "git_tools_order": [
    "git",
    "github_cli", 
    "gitlab_cli",
    "repo_tool"
  ]
}
```

### git-commands.json
Contains the complete list of commands for each tool, used for command routing and help generation.

## How It Works

1. When you run a command, igit checks which tool supports that command
2. Commands are checked in the order specified in `config.json`
3. The first tool that supports the command executes it
4. If no tool supports the command, an error is displayed

## Development

```bash
# Install dependencies
npm install

# Run in development mode
npm run dev

# Run tests
npm test

# Lint code
npm run lint
```

## License

MIT
