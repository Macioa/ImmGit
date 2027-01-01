package main

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

// Submodule is one [submodule] entry of .gitmodules.
type Submodule struct {
	Path string
	URL  string
}

// overriddenCommands run in every submodule before the parent repository.
var overriddenCommands = []string{
	"add", "commit", "branch", "push", "clone", "pull", "fetch", "checkout",
	"merge", "rebase", "status", "diff", "reset", "rm", "grep", "worktree",
}

func hasSubmodules(root string) bool {
	_, err := os.Stat(filepath.Join(root, ".gitmodules"))
	return err == nil
}

// getSubmodules parses .gitmodules into path/url pairs, in file order.
func getSubmodules(root string) []Submodule {
	data, err := os.ReadFile(filepath.Join(root, ".gitmodules"))
	if err != nil {
		return nil
	}
	submodules := []Submodule{}
	current := Submodule{}
	flush := func() {
		if current.Path != "" && current.URL != "" {
			submodules = append(submodules, current)
		}
		current = Submodule{}
	}
	for _, raw := range strings.Split(strings.ReplaceAll(string(data), "\r\n", "\n"), "\n") {
		line := strings.TrimSpace(raw)
		switch {
		case strings.HasPrefix(line, "[submodule"):
			flush()
		case strings.HasPrefix(line, "path = "):
			current.Path = strings.TrimPrefix(line, "path = ")
		case strings.HasPrefix(line, "url = "):
			current.URL = strings.TrimPrefix(line, "url = ")
		}
	}
	flush()
	return submodules
}

// adjustArgsForSubmodule makes "apps/web/file.ex" into "file.ex" for the submodule at apps/web.
func adjustArgsForSubmodule(submodulePath string, args []string) []string {
	adjusted := make([]string, len(args))
	for i, arg := range args {
		adjusted[i] = strings.TrimPrefix(arg, submodulePath+"/")
	}
	return adjusted
}

// submoduleHasChanges is true for staged or unstaged changes or an unfinished merge (or when git cannot tell).
func submoduleHasChanges(root string, submodulePath string) bool {
	dir := filepath.Join(root, submodulePath)
	if !isCheckedOut(dir) {
		return false
	}
	staged, err1 := gitOutput(dir, "diff", "--cached", "--name-only")
	unstaged, err2 := gitOutput(dir, "diff", "--name-only")
	return err1 != nil || err2 != nil || staged != "" || unstaged != "" || isMerging(dir)
}

// executeInSubmodule runs a git command in the submodule; a failure is a warning, not a stop.
func executeInSubmodule(root string, submodulePath, command string, args []string) {
	fmt.Println(cyan("[" + submodulePath + "]"))
	if !isCheckedOut(filepath.Join(root, submodulePath)) {
		fmt.Println(yellow("Warning: not checked out, skipped"))
		return
	}
	if err := runTool("git", command, adjustArgsForSubmodule(submodulePath, args), filepath.Join(root, submodulePath)); err != nil {
		fmt.Println(yellow("Warning: " + err.Error()))
	}
}

func isGeneralAdd(arg string) bool {
	return arg == "." || arg == "-A" || arg == "--all"
}

func customAdd(root string, args []string) error {
	submodules := getSubmodules(root)
	for _, s := range submodules {
		touches := len(args) == 0
		for _, arg := range args {
			touches = touches || strings.HasPrefix(arg, s.Path+"/") || isGeneralAdd(arg)
		}
		if touches {
			executeInSubmodule(root, s.Path, "add", args)
		}
	}
	mainArgs := []string{}
	general := len(args) == 0
	for _, arg := range args {
		inSubmodule := false
		for _, s := range submodules {
			inSubmodule = inSubmodule || strings.HasPrefix(arg, s.Path+"/")
		}
		general = general || isGeneralAdd(arg)
		if isGeneralAdd(arg) || !inSubmodule {
			mainArgs = append(mainArgs, arg)
		}
	}
	if len(mainArgs) > 0 || general {
		return runTool("git", "add", mainArgs, root)
	}
	return nil
}

// customCommit adopts new modules, refreshes README links, commits each changed submodule
// and stages its new commit, then commits the parent.
func customCommit(root string, args []string) error {
	if hasSubmodules(root) {
		if err := initNewModules(root); err != nil {
			return err
		}
		syncReadmeLinks(root)
		for _, s := range getSubmodules(root) {
			if submoduleHasChanges(root, s.Path) {
				executeInSubmodule(root, s.Path, "commit", args)
				gitQuiet(root, "add", s.Path)
			}
		}
	}
	return runTool("git", "commit", args, root)
}

// namesPushTarget is true when push arguments already say what to push.
func namesPushTarget(args []string) bool {
	for i, arg := range args {
		switch arg {
		case "--all", "--branches", "--mirror", "--tags", "--delete", "-d":
			return true
		}
		isOptionValue := i > 0 && (args[i-1] == "-o" || args[i-1] == "--push-option")
		if !strings.HasPrefix(arg, "-") && !isOptionValue {
			return true
		}
	}
	return false
}

// withUpstream makes a plain push set the branch's upstream when it has none.
func withUpstream(dir string, args []string) []string {
	if namesPushTarget(args) || currentBranch(dir) == "" || !gitQuiet(dir, "remote", "get-url", "origin") ||
		gitQuiet(dir, "rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}") {
		return args
	}
	return append([]string{"-u", "origin", "HEAD"}, args...)
}

// customPush sets each submodule's origin, creates missing remotes and sets missing upstreams.
func customPush(root string, args []string) error {
	if !hasSubmodules(root) {
		return runTool("git", "push", args, root)
	}
	for _, s := range getSubmodules(root) {
		dir := filepath.Join(root, filepath.FromSlash(s.Path))
		if isCheckedOut(dir) {
			if err := ensureRemote(root, s); err != nil {
				fmt.Println(yellow("Warning: " + err.Error()))
				continue
			}
		}
		executeInSubmodule(root, s.Path, "push", withUpstream(dir, args))
	}
	return runTool("git", "push", withUpstream(root, args), root)
}

// customEach runs the command in every submodule, then the parent.
func customEach(root string, command string, args []string) error {
	for _, s := range getSubmodules(root) {
		executeInSubmodule(root, s.Path, command, args)
	}
	return runTool("git", command, args, root)
}

func isOverridden(command string) bool {
	for _, c := range overriddenCommands {
		if c == command {
			return true
		}
	}
	return false
}

// executeCommand routes a command: overridden git commands go through the submodules,
// everything else to the first tool (by priority) that knows it.
func executeCommand(root string, command string, args []string) error {
	if isOverridden(command) {
		switch command {
		case "add":
			return customAdd(root, args)
		case "commit":
			return customCommit(root, args)
		case "push":
			return customPush(root, args)
		case "worktree":
			return customWorktree(root, args)
		case "merge", "pull":
			return customMerge(root, command, args)
		case "checkout":
			known := getSubmodules(root)
			err := customEach(root, command, args)
			checkoutArrivals(root, known)
			return err
		case "clone":
			return runTool("git", "clone", args, root)
		default:
			return customEach(root, command, args)
		}
	}
	tool := findToolForCommand(command)
	if tool == "" {
		return fmt.Errorf("no tool found for command: %s", command)
	}
	return runTool(tool, command, args, root)
}
