# igit

A unified CLI wrapper for Git, GitHub CLI, GitLab CLI, and Google's Repo tool.

## Overview
A simple git utility designed for submodules. Git commands run at the top level directory in a project with submodules will be appropriately routed to their submodules. Commands run in a directory without submodules will function as normal. Supports all commands in git, github cli, gitlab cli and google repo tool with lazy installs for each and customizable prioritized routing.

## Install
```bash
npm install -g @macioa/igit
```

## Use
```bash
igit #GIT COMMAND
```

```bash
igit add .
igit commit -m 'demonstrate igit'
igit push
```