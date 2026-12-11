// ImmStGit: one CLI for git, GitHub CLI, GitLab CLI and Google's repo tool. In a project with
// submodules, git commands run from the top folder are routed into every submodule.
package main

import (
	"fmt"
	"os"
	"strings"
)

// Version is set at release time with -ldflags "-X main.Version=...".
var Version = "dev"

func color(code, text string) string {
	if os.Getenv("NO_COLOR") != "" {
		return text
	}
	return "\x1b[" + code + "m" + text + "\x1b[0m"
}

func cyan(text string) string   { return color("36", text) }
func yellow(text string) string { return color("33", text) }
func green(text string) string  { return color("32", text) }
func red(text string) string    { return color("31", text) }
func bold(text string) string   { return color("1", text) }

const usage = `immstgit - unified CLI wrapper for Git, GitHub CLI, GitLab CLI and Google's Repo tool

Usage:
  immstgit <command> [args...]   Run a git/gh/glab/repo command (git commands route into submodules)
  immstgit list                  List available commands for each tool
  immstgit priority              Show tool priority order
  immstgit help-tool <tool>      Show help for a specific tool
  immstgit custom                Show the commands that run in every submodule
  immstgit tools-status          Check installation status of all tools
  immstgit version               Show versions of immstgit and all installed tools
  immstgit help                  Show help for all installed tools
`

func listCommands() {
	tools := loadTools()
	fmt.Println(bold("\nAvailable Commands by Tool:\n"))
	for _, name := range loadConfig().GitToolsOrder {
		tool := tools[name]
		fmt.Println(yellow(name + ":"))
		fmt.Println("  " + tool.Description)
		fmt.Println("  Commands: " + strings.Join(tool.ToolCommands(), ", "))
		fmt.Println()
	}
}

func showPriority() {
	fmt.Println(bold("\nTool Priority Order:\n"))
	for i, name := range loadConfig().GitToolsOrder {
		fmt.Printf("%d. %s\n", i+1, name)
	}
	fmt.Println()
}

func showToolHelp(name string) error {
	tool, ok := loadTools()[name]
	if !ok {
		return fmt.Errorf("tool '%s' not found", name)
	}
	fmt.Println(bold("\n" + name + " Help:\n"))
	fmt.Println(tool.Description)
	if tool.HelpCommand != "" {
		fmt.Println("\nRun: " + tool.HelpCommand)
	}
	fmt.Println("\nAvailable commands:\n" + strings.Join(tool.ToolCommands(), ", "))
	fmt.Println()
	return nil
}

func showCustom() {
	fmt.Println(bold("\nCommands run in every submodule, then the parent:\n"))
	fmt.Println(strings.Join(overriddenCommands, ", "))
	fmt.Println()
}

func toolsStatus() {
	fmt.Println(bold("\nTool Installation Status:\n"))
	for _, name := range loadConfig().GitToolsOrder {
		if isToolInstalled(name) {
			fmt.Println(green(fmt.Sprintf("✓ %s (%s): Installed", name, executable(name))))
		} else {
			fmt.Println(red(fmt.Sprintf("✗ %s (%s): Not Installed", name, executable(name))))
		}
	}
	fmt.Println()
}

func showVersions() {
	fmt.Println(bold("\nGit Tools Versions:\n"))
	fmt.Println(green("✓ immstgit:"))
	fmt.Println("  " + Version + "\n")
	for _, name := range loadConfig().GitToolsOrder {
		if isToolInstalled(name) {
			fmt.Println(green("✓ " + name + ":"))
			fmt.Println("  " + toolVersion(name) + "\n")
		}
	}
}

func showAllHelp() {
	fmt.Print(usage)
	fmt.Println(bold("\nGit Tools Help:\n"))
	for _, name := range loadConfig().GitToolsOrder {
		if isToolInstalled(name) {
			_ = showToolHelp(name)
		}
	}
}

func run(args []string) error {
	root, err := os.Getwd()
	if err != nil {
		return err
	}
	if len(args) == 0 {
		fmt.Print(usage)
		return nil
	}
	command, rest := args[0], args[1:]
	switch command {
	case "list":
		listCommands()
	case "priority":
		showPriority()
	case "help-tool":
		if len(rest) == 0 {
			return fmt.Errorf("usage: immstgit help-tool <tool>")
		}
		return showToolHelp(rest[0])
	case "custom":
		showCustom()
	case "tools-status":
		toolsStatus()
	case "version", "--version", "-V":
		showVersions()
	case "help", "--help", "-h":
		showAllHelp()
	default:
		return executeCommand(root, command, rest)
	}
	return nil
}

func main() {
	if err := run(os.Args[1:]); err != nil {
		fmt.Fprintln(os.Stderr, "Command failed: "+err.Error())
		os.Exit(1)
	}
}
