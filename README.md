# ImmGit

A unified CLI wrapper for Git, GitHub CLI, GitLab CLI, and Google's Repo tool.

## Overview
A simple git utility designed for submodules. Git commands run at the top level directory in a project with submodules will be appropriately routed to their submodules. Commands run in a directory without submodules will function as normal. Supports all commands in git, github cli, gitlab cli and google repo tool with lazy installs for each and customizable prioritized routing.

Built for [Immutable Stack](https://github.com/Macioa/ImmutableStack) umbrella projects, where the umbrella and every app are their own repositories.

## Install

The installers download the release binary for your OS and CPU and add its folder to your PATH. Open a new terminal afterwards.

### macOS / Linux
```bash
curl -fsSL https://raw.githubusercontent.com/Macioa/ImmGit/main/install.sh | sh
```
Installs to `~/.immgit/bin` and adds it to `~/.zshrc`, `~/.bashrc` and `~/.profile`. Choose another folder with `sh install.sh <dir>` or `IMMGIT_INSTALL_DIR`.

### Windows (PowerShell)
```powershell
irm https://raw.githubusercontent.com/Macioa/ImmGit/main/install.ps1 | iex
```
Installs to `%LOCALAPPDATA%\ImmGit\bin` and adds it to your user PATH. Choose another folder with `.\install.ps1 -InstallDir <dir>` or `IMMGIT_INSTALL_DIR`.

### From source
```bash
go install github.com/Macioa/ImmGit@main
```

## Use
```bash
immgit #GIT COMMAND
```

```bash
immgit add .
immgit commit -m 'demonstrate immgit'
immgit push
```

Other commands: `immgit list`, `priority`, `help-tool <tool>`, `custom`, `tools-status`, `version`, `help`.

## Umbrella projects

Run from the top folder (the one with `.gitmodules`):

| Command | What happens |
|---|---|
| `immgit add .` | Stages in every submodule, then the parent |
| `immgit commit -m "msg"` | The parent README gets a list of every app repo. A new app folder (beside the submodules, with a `mix.exs`, `package.json`, `go.mod`, `Cargo.toml` or `pyproject.toml`) becomes its own repo on the parent's branch and a submodule. Every app README gets links to the parent and every other app. Each changed app is committed with the same message, then the parent records the new commits |
| `immgit push` | Each app's origin is set; a missing remote repo is created with `gh` (private by default) and the upstream is set; then the parent is pushed the same way |
| `immgit merge <branch>` | Merges in every app, then the parent. When both sides changed the same app and it merged cleanly, the parent's conflict on that app's commit is resolved for you. Apps the branch added are checked out |
| `immgit worktree add` / `remove` | Every app gets a worktree too: see below |

### Worktrees
```bash
immgit worktree add ../proj_feat -b feat   # the parent and every app, all on branch feat
cd ../proj_feat                            # add, commit and push here as usual
cd ../proj_umbrella
immgit merge feat                          # no push needed
immgit worktree remove ../proj_feat
```
- A new worktree has no installed dependencies. Install them there.
- `remove` refuses when the parent or any app has uncommitted work; `--force` deletes it. Links (symlinks, junctions) inside the worktree are deleted, never what they point to.
- An app created in a worktree keeps its repo in the parent's `.git/modules`, so its commits survive `remove`.
- `add` fails as a whole: if one app cannot be added, nothing is.
- Two worktrees that each add a new app conflict in `.gitmodules` and the README links when merged. Resolve them, then `immgit add .` and `immgit commit`.
- Needs git 2.42 or later to create a new app in a worktree.

Files are never overwritten:
- **README.md:** the links sit between `<!-- immgit:repos -->` markers. An existing block is updated in place, otherwise it is appended; the rest of the README is kept. A README is only created when the app has none.
- **.gitignore:** never written.
- **.gitattributes:** a default (LF on every OS) is written only when the app has none.

### Public repos
New repos are private. For public ones, set `immgit config immgit.visibility public` in the parent repo, or `"repo_visibility": "public"` in `config.json` before building.

## Develop
```bash
go test ./...
go build -o immgit .
```
