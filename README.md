# ImmStGit

A unified CLI wrapper for Git, GitHub CLI, GitLab CLI, and Google's Repo tool.

## Overview
A simple git utility designed for submodules. Git commands run at the top level directory in a project with submodules will be appropriately routed to their submodules. Commands run in a directory without submodules will function as normal. Supports all commands in git, github cli, gitlab cli and google repo tool with lazy installs for each and customizable prioritized routing.

Built for [Immutable Stack](https://github.com/Macioa/ImmutableStack) umbrella projects, where the umbrella and every app are their own repositories.

## Install

The installers download the release binary for your OS and CPU and add its folder to your PATH. Open a new terminal afterwards.

### macOS / Linux
```bash
curl -fsSL https://raw.githubusercontent.com/Macioa/ImmStGit/go_port/install.sh | sh
```
Installs to `~/.immstgit/bin` and adds it to `~/.zshrc`, `~/.bashrc` and `~/.profile`. Choose another folder with `sh install.sh <dir>` or `IMMSTGIT_INSTALL_DIR`.

### Windows (PowerShell)
```powershell
irm https://raw.githubusercontent.com/Macioa/ImmStGit/go_port/install.ps1 | iex
```
Installs to `%LOCALAPPDATA%\ImmStGit\bin` and adds it to your user PATH. Choose another folder with `.\install.ps1 -InstallDir <dir>` or `IMMSTGIT_INSTALL_DIR`.

### From source
```bash
go install github.com/Macioa/ImmStGit@go_port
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

Other commands: `immstgit list`, `priority`, `help-tool <tool>`, `custom`, `tools-status`, `version`, `help`.

## Umbrella projects

Run from the top folder (the one with `.gitmodules`):

| Command | What happens |
|---|---|
| `immstgit add .` | Stages in every submodule, then the parent |
| `immstgit commit -m "msg"` | The parent README gets a list of every app repo. A new app folder (beside the submodules, with a `mix.exs`, `package.json`, `go.mod`, `Cargo.toml` or `pyproject.toml`) becomes its own repo on `main` and a submodule. Every app README gets links to the parent and every other app. Each changed app is committed with the same message, then the parent records the new commits |
| `immstgit push` | Each app's origin is set; a missing remote repo is created with `gh` (private by default) and the upstream is set; then the parent is pushed |

Files are never overwritten:
- **README.md:** the links sit between `<!-- immstgit:repos -->` markers. An existing block is updated in place, otherwise it is appended; the rest of the README is kept. A README is only created when the app has none.
- **.gitignore:** never written.
- **.gitattributes:** a default (LF on every OS) is written only when the app has none.

### Public repos
New repos are private. For public ones, set `immstgit config immstgit.visibility public` in the parent repo, or `"repo_visibility": "public"` in `config.json` before building.

## Develop
```bash
go test ./...
go build -o immstgit .
```
