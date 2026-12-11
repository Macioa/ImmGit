package main

import (
	_ "embed"
	"encoding/json"
	"os/exec"
	"sort"
	"strings"
)

//go:embed config.json
var configJSON []byte

//go:embed git-commands.json
var commandsJSON []byte

// Config is config.json: tool priority and the visibility of repos immstgit creates.
type Config struct {
	GitToolsOrder  []string `json:"git_tools_order"`
	RepoVisibility string   `json:"repo_visibility"`
}

// Tool is one entry of git-commands.json.
type Tool struct {
	Description            string              `json:"description"`
	Executable             string              `json:"executable"`
	HelpCommand            string              `json:"help_command"`
	Commands               []string            `json:"commands"`
	Categories             map[string][]string `json:"categories"`
	InstallCommands        []string            `json:"install_commands"`
	InstallCommandsWindows []string            `json:"install_commands_windows"`
}

type commandsFile struct {
	GitTools map[string]Tool `json:"git_tools"`
}

func loadConfig() Config {
	cfg := Config{}
	_ = json.Unmarshal(configJSON, &cfg)
	return cfg
}

func loadTools() map[string]Tool {
	file := commandsFile{}
	_ = json.Unmarshal(commandsJSON, &file)
	return file.GitTools
}

// ToolCommands are a tool's commands, or its category names (gh repo, gh pr...).
func (t Tool) ToolCommands() []string {
	if len(t.Commands) > 0 {
		return t.Commands
	}
	keys := make([]string, 0, len(t.Categories))
	for k := range t.Categories {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	return keys
}

// repoVisibility is "private" (default) or "public": the project's `git config immstgit.visibility`, else config.json.
func repoVisibility(dir string) string {
	cmd := exec.Command("git", "config", "--get", "immstgit.visibility")
	cmd.Dir = dir
	out, err := cmd.Output()
	local := strings.TrimSpace(string(out))
	if err == nil && (local == "public" || local == "private") {
		return local
	}
	if loadConfig().RepoVisibility == "public" {
		return "public"
	}
	return "private"
}
