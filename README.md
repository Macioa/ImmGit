# ImmStGit

A unified CLI wrapper for Git, GitHub CLI, GitLab CLI, and Google's Repo tool.

## Overview
A simple git utility designed for submodules. Git commands run at the top level directory in a project with submodules will be appropriately routed to their submodules. Commands run in a directory without submodules will function as normal. Supports all commands in git, github cli, gitlab cli and google repo tool with lazy installs for each and customizable prioritized routing.

## Install
```bash
npm install -g @macioa/immstgit
```

## Use
```bash
immstgit #GIT COMMAND
```

```bash
immstgit add .
immstgit commit -m 'demonstrate immstgit'
immstgit push
```