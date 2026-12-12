package main

import (
	"fmt"
	"os"
	"os/exec"
	"runtime"
	"strings"
)

// findToolForCommand is the first tool, by priority, that knows the command.
func findToolForCommand(command string) string {
	tools := loadTools()
	for _, name := range loadConfig().GitToolsOrder {
		for _, c := range tools[name].ToolCommands() {
			if c == command {
				return name
			}
		}
	}
	return ""
}

func executable(toolName string) string {
	if exe := loadTools()[toolName].Executable; exe != "" {
		return exe
	}
	return toolName
}

// isToolInstalled looks the executable up on PATH (works the same on Windows, macOS and Linux).
func isToolInstalled(toolName string) bool {
	_, err := exec.LookPath(executable(toolName))
	return err == nil
}

// shellCommand runs a command line in the platform shell.
func shellCommand(line string) *exec.Cmd {
	if runtime.GOOS == "windows" {
		return exec.Command("cmd", "/C", line)
	}
	return exec.Command("sh", "-c", line)
}

func installCommands(toolName string) []string {
	tool := loadTools()[toolName]
	if runtime.GOOS == "windows" {
		return tool.InstallCommandsWindows
	}
	if len(tool.InstallCommands) > 0 {
		return tool.InstallCommands
	}
	return []string{"brew install " + toolName, "apt-get install -y " + toolName}
}

func runInherit(cmd *exec.Cmd) error {
	cmd.Stdin, cmd.Stdout, cmd.Stderr = os.Stdin, os.Stdout, os.Stderr
	return cmd.Run()
}

// installTool tries each install command until one works; repo_tool's commands run in sequence.
func installTool(toolName string) error {
	commands := installCommands(toolName)
	if len(commands) == 0 {
		return fmt.Errorf("no install command for %s on %s; install it manually", toolName, runtime.GOOS)
	}
	if toolName == "repo_tool" {
		for _, line := range commands {
			fmt.Println("Running: " + line)
			if err := runInherit(shellCommand(line)); err != nil {
				return fmt.Errorf("failed to install %s: %v", toolName, err)
			}
		}
		return nil
	}
	for _, line := range commands {
		fmt.Printf("Installing %s using: %s\n", toolName, line)
		if runInherit(shellCommand(line)) == nil {
			return nil
		}
		fmt.Printf("Failed to install %s with: %s\n", toolName, line)
	}
	return fmt.Errorf("failed to install %s with any available method", toolName)
}

func verifyAndInstallTool(toolName string) error {
	if isToolInstalled(toolName) {
		return nil
	}
	fmt.Printf("Tool '%s' is not installed. Attempting to install...\n", toolName)
	if err := installTool(toolName); err != nil {
		return err
	}
	if !isToolInstalled(toolName) {
		return fmt.Errorf("failed to install %s. Please install manually", toolName)
	}
	fmt.Printf("Successfully installed %s\n", toolName)
	return nil
}

// runTool runs `<tool> <command> <args...>` in dir with the terminal attached.
func runTool(toolName, command string, args []string, dir string) error {
	if err := verifyAndInstallTool(toolName); err != nil {
		return err
	}
	cmd := exec.Command(executable(toolName), append([]string{command}, args...)...)
	cmd.Dir = dir
	if err := runInherit(cmd); err != nil {
		return fmt.Errorf("command failed with exit code %d", exitCode(err))
	}
	return nil
}

func exitCode(err error) int {
	if exitErr, ok := err.(*exec.ExitError); ok {
		return exitErr.ExitCode()
	}
	return 1
}

// gitQuiet runs git in dir with no output; it reports whether it succeeded.
func gitQuiet(dir string, args ...string) bool {
	cmd := exec.Command("git", args...)
	cmd.Dir = dir
	return cmd.Run() == nil
}

// gitOutput is git's trimmed stdout in dir.
func gitOutput(dir string, args ...string) (string, error) {
	cmd := exec.Command("git", args...)
	cmd.Dir = dir
	out, err := cmd.Output()
	return strings.TrimSpace(string(out)), err
}

func toolVersion(toolName string) string {
	out, err := exec.Command(executable(toolName), "--version").Output()
	if err != nil {
		return "Version unavailable"
	}
	return strings.TrimSpace(string(out))
}
