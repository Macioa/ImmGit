package main

import (
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

// customWorktree gives every submodule a worktree along with the parent's. The parent goes first
// on add, because the submodule folders live inside its worktree, and last on remove.
func customWorktree(root string, args []string) error {
	if !hasSubmodules(root) || len(args) == 0 {
		return runTool("git", "worktree", args, root)
	}
	switch args[0] {
	case "add":
		return worktreeAdd(root, args[1:])
	case "remove":
		return worktreeRemove(root, args[1:])
	case "list", "prune":
		return customEach(root, "worktree", args)
	default:
		return runTool("git", "worktree", args, root)
	}
}

// worktreeArgs are the parts of `git worktree add|remove` arguments that matter to submodules.
type worktreeArgs struct {
	Path        string
	NewBranch   string
	ResetBranch string
	Force       bool
	Unsupported string
}

func parseWorktreeArgs(root string, args []string) worktreeArgs {
	parsed := worktreeArgs{}
	for i := 0; i < len(args); i++ {
		value := ""
		if i+1 < len(args) {
			value = args[i+1]
		}
		switch arg := args[i]; {
		case arg == "-b":
			parsed.NewBranch = value
			i++
		case arg == "-B":
			parsed.ResetBranch = value
			i++
		case arg == "--reason":
			i++
		case arg == "-f" || arg == "--force":
			parsed.Force = true
		case arg == "--orphan" || arg == "--no-checkout":
			parsed.Unsupported = arg
		case parsed.Path == "" && !strings.HasPrefix(arg, "-"):
			parsed.Path = arg
		}
	}
	if parsed.Path != "" && !filepath.IsAbs(parsed.Path) {
		parsed.Path = filepath.Join(root, parsed.Path)
	}
	return parsed
}

// isCheckedOut is true when dir is its own repository or worktree. Without this, git would climb
// from an empty submodule folder to the parent and run there.
func isCheckedOut(dir string) bool {
	return exists(filepath.Join(dir, ".git"))
}

func gitDir(dir string) string {
	out, _ := gitOutput(dir, "rev-parse", "--path-format=absolute", "--git-dir")
	return out
}

// commonDir is the .git folder shared by a repository and all its worktrees.
func commonDir(dir string) string {
	out, _ := gitOutput(dir, "rev-parse", "--path-format=absolute", "--git-common-dir")
	return out
}

func isLinkedWorktree(root string) bool {
	return gitDir(root) != commonDir(root)
}

// mainCheckout is the folder of the first checkout, for a root that may be one of its worktrees.
func mainCheckout(root string) string {
	if common := commonDir(root); filepath.Base(common) == ".git" {
		return filepath.Dir(common)
	}
	return root
}

func currentBranch(dir string) string {
	branch, _ := gitOutput(dir, "branch", "--show-current")
	return branch
}

func branchTip(dir string, branch string) string {
	tip, _ := gitOutput(dir, "rev-parse", "--verify", "--quiet", "refs/heads/"+branch)
	return tip
}

// sharedRepo is where a submodule's repository outlives any one worktree; git looks there too.
func sharedRepo(root string, submodulePath string) string {
	return filepath.Join(commonDir(root), "modules", filepath.FromSlash(submodulePath))
}

// submoduleRepo finds the submodule's repository in this checkout, the main checkout or the
// shared folder, and clones it into the shared folder when it is in none of them.
func submoduleRepo(root string, s Submodule) (string, error) {
	for _, checkout := range []string{root, mainCheckout(root)} {
		if dir := filepath.Join(checkout, filepath.FromSlash(s.Path)); isCheckedOut(dir) {
			return dir, nil
		}
	}
	shared := sharedRepo(root, s.Path)
	if exists(shared) {
		return shared, nil
	}
	return shared, cloneShared(root, s, shared)
}

func cloneShared(root string, s Submodule, shared string) error {
	temp, err := os.MkdirTemp("", "immgit")
	if err != nil {
		return err
	}
	defer os.RemoveAll(temp)
	_ = os.MkdirAll(filepath.Dir(shared), 0o755)
	if err := runTool("git", "clone", []string{"--no-checkout", "--separate-git-dir", shared, s.URL, filepath.Join(temp, "clone")}, root); err != nil {
		return fmt.Errorf("could not clone %s: %v", s.URL, err)
	}
	return parkHead(shared)
}

// parkHead points a shared repository at an unused branch, so every real one is free for worktrees.
func parkHead(shared string) error {
	_, err := gitOutput(shared, "symbolic-ref", "HEAD", "refs/heads/immgit-shared")
	return err
}

// createdWorktree is what one step of `worktree add` changed, so a later failure can undo it.
type createdWorktree struct {
	Repo, Path, Branch, OldTip string
}

func undoWorktrees(created []createdWorktree) {
	for i := len(created) - 1; i >= 0; i-- {
		c := created[i]
		if c.Path != "" && unlinkAll(c.Path) == nil {
			gitQuiet(c.Repo, "worktree", "remove", "--force", c.Path)
		}
		switch {
		case c.Branch == "":
		case c.OldTip == "":
			gitQuiet(c.Repo, "branch", "-D", c.Branch)
		default:
			gitQuiet(c.Repo, "update-ref", "refs/heads/"+c.Branch, c.OldTip)
		}
	}
}

func worktreeAdd(root string, args []string) error {
	parsed := parseWorktreeArgs(root, args)
	if parsed.Unsupported != "" {
		return fmt.Errorf("worktree add %s is not supported in a project with submodules", parsed.Unsupported)
	}
	if err := requireNewBranch(root, parsed.NewBranch); err != nil {
		return err
	}
	tips := branchTips(root)
	if err := runTool("git", "worktree", append([]string{"add"}, args...), root); err != nil {
		return err
	}
	branch := currentBranch(parsed.Path)
	created := []createdWorktree{{Repo: root, Path: parsed.Path, Branch: branch, OldTip: tips[branch]}}
	for _, s := range getSubmodules(parsed.Path) {
		step, err := addSubmoduleWorktree(root, parsed.Path, s, parsed)
		if err != nil {
			undoWorktrees(created)
			return fmt.Errorf("%s: %v; nothing was added", s.Path, err)
		}
		created = append(created, step)
	}
	return nil
}

func branchTips(root string) map[string]string {
	tips := map[string]string{}
	out, _ := gitOutput(root, "for-each-ref", "--format=%(refname:lstrip=2) %(objectname)", "refs/heads")
	for _, line := range strings.Split(out, "\n") {
		if name, tip, ok := strings.Cut(strings.TrimSpace(line), " "); ok {
			tips[name] = tip
		}
	}
	return tips
}

// requireNewBranch keeps git's rule for -b, that the branch must not exist, in every submodule.
func requireNewBranch(root string, branch string) error {
	if branch == "" {
		return nil
	}
	for _, s := range getSubmodules(root) {
		dir := filepath.Join(root, filepath.FromSlash(s.Path))
		if isCheckedOut(dir) && branchTip(dir, branch) != "" {
			return fmt.Errorf("%s: a branch named '%s' already exists; use -B to reset it", s.Path, branch)
		}
	}
	return nil
}

// addSubmoduleWorktree checks a submodule out inside the parent's worktree, on the parent's
// branch, at the commit the parent records.
func addSubmoduleWorktree(root string, worktree string, s Submodule, parsed worktreeArgs) (createdWorktree, error) {
	repo, err := submoduleRepo(root, s)
	if err != nil {
		return createdWorktree{}, err
	}
	commit, err := recordedCommit(worktree, repo, s.Path)
	if err != nil {
		return createdWorktree{}, err
	}
	branch := currentBranch(worktree)
	created := createdWorktree{Repo: repo, Path: filepath.Join(worktree, filepath.FromSlash(s.Path)), Branch: branch}
	if branch != "" {
		created.OldTip = branchTip(repo, branch)
	}
	args := []string{"add"}
	if parsed.Force {
		args = append(args, "--force")
	}
	switch {
	case branch == "":
		args = append(args, "--detach", created.Path, commit)
	case parsed.ResetBranch != "":
		args = append(args, "-B", branch, created.Path, commit)
	case created.OldTip != "":
		args = append(args, created.Path, branch)
	default:
		args = append(args, "-b", branch, created.Path, commit)
	}
	fmt.Println(cyan("[" + s.Path + "]"))
	if err := runTool("git", "worktree", args, repo); err != nil {
		return createdWorktree{}, err
	}
	if branch != "" {
		gitQuiet(created.Path, "merge", "--ff-only", commit)
		gitQuiet(created.Path, "branch", "--set-upstream-to=origin/"+branch)
	}
	if head, _ := gitOutput(created.Path, "rev-parse", "HEAD"); head != commit {
		fmt.Println(yellow(fmt.Sprintf("Warning: its branch %s is not at the commit the parent records", branch)))
	}
	return created, nil
}

// recordedCommit is the submodule commit the parent's HEAD points to, fetched when missing.
func recordedCommit(parent string, repo string, submodulePath string) (string, error) {
	commit, err := gitOutput(parent, "rev-parse", "HEAD:"+submodulePath)
	if err != nil {
		return "", fmt.Errorf("the parent records no commit for it")
	}
	if gitQuiet(repo, "cat-file", "-e", commit+"^{commit}") {
		return commit, nil
	}
	gitQuiet(repo, "fetch", "origin")
	if !gitQuiet(repo, "cat-file", "-e", commit+"^{commit}") {
		return "", fmt.Errorf("commit %s is missing here and on origin", commit)
	}
	return commit, nil
}

func worktreeRemove(root string, args []string) error {
	parsed := parseWorktreeArgs(root, args)
	if err := checkRemovable(root, parsed); err != nil {
		return err
	}
	submodules := getSubmodules(parsed.Path)
	if err := unlinkAll(parsed.Path); err != nil {
		return err
	}
	for _, s := range submodules {
		target := filepath.Join(parsed.Path, filepath.FromSlash(s.Path))
		if !isCheckedOut(target) || !isLinkedWorktree(target) {
			continue
		}
		fmt.Println(cyan("[" + s.Path + "]"))
		if err := runTool("git", "worktree", []string{"remove", "--force", target}, commonDir(target)); err != nil {
			return err
		}
	}
	// Git only removes a worktree that has submodules when forced; checkRemovable did its checks
	return runTool("git", "worktree", []string{"remove", "--force", parsed.Path}, root)
}

// checkRemovable refuses anything that is not a worktree of this project or would lose work.
func checkRemovable(root string, parsed worktreeArgs) error {
	target := parsed.Path
	switch {
	case target == "" || !isCheckedOut(target) || !isLinkedWorktree(target) || commonDir(target) != commonDir(root):
		return fmt.Errorf("'%s' is not a worktree of this project", target)
	case isInside(root, target):
		return fmt.Errorf("run worktree remove from another checkout, not from inside '%s'", target)
	case exists(filepath.Join(gitDir(target), "locked")):
		return fmt.Errorf("'%s' is locked; run worktree unlock first", target)
	case parsed.Force:
		return nil
	case hasUncommittedWork(target, "--ignore-submodules=all"):
		return fmt.Errorf("the parent has uncommitted work; use --force to delete it")
	}
	for _, s := range getSubmodules(target) {
		dir := filepath.Join(target, filepath.FromSlash(s.Path))
		if !isCheckedOut(dir) {
			continue
		}
		if hasUncommittedWork(dir) {
			return fmt.Errorf("%s has uncommitted work; use --force to delete it", s.Path)
		}
		if common := commonDir(dir); isInside(common, target) || isInside(common, gitDir(target)) {
			return fmt.Errorf("%s keeps its repository in this worktree, so its commits would be lost; push them, then use --force", s.Path)
		}
	}
	return nil
}

// hasUncommittedWork counts untracked files too, and is true when git cannot tell.
func hasUncommittedWork(dir string, options ...string) bool {
	changes, err := gitOutput(dir, append([]string{"status", "--porcelain"}, options...)...)
	return err != nil || changes != ""
}

// isInside is true when p is dir or below it. Both are resolved, so short names and case match.
func isInside(p string, dir string) bool {
	rel, err := filepath.Rel(realPath(dir), realPath(p))
	return err == nil && rel != ".." && !strings.HasPrefix(rel, ".."+string(filepath.Separator))
}

func realPath(p string) string {
	if resolved, err := filepath.EvalSymlinks(p); err == nil {
		return resolved
	}
	return filepath.Clean(p)
}

// unlinkAll deletes every symlink and junction under dir, never what it points to: on Windows,
// git worktree remove follows junctions and would empty a linked folder such as a shared cache.
func unlinkAll(dir string) error {
	return filepath.WalkDir(dir, func(p string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if entry.Type()&(fs.ModeSymlink|fs.ModeIrregular) != 0 {
			return os.Remove(p)
		}
		return nil
	})
}

// shareNewRepo makes dir, a new module in a linked worktree, a worktree of a repository in the
// shared folder, so its commits outlive this worktree.
func shareNewRepo(root string, dir string, branch string) error {
	cwd := filepath.Join(root, filepath.FromSlash(dir))
	shared := sharedRepo(root, dir)
	if exists(shared) {
		return fmt.Errorf("another worktree already has a repository for %s", dir)
	}
	temp, err := os.MkdirTemp(root, ".immgit")
	if err != nil {
		return err
	}
	defer os.RemoveAll(temp)
	empty := filepath.Join(temp, "worktree")
	created := gitQuiet(root, "init", "-q", "--bare", shared) &&
		parkHead(shared) == nil &&
		gitQuiet(shared, "config", "core.bare", "false") &&
		gitQuiet(shared, "worktree", "add", "--orphan", "-b", branch, empty) &&
		os.Rename(filepath.Join(empty, ".git"), filepath.Join(cwd, ".git")) == nil &&
		gitQuiet(cwd, "worktree", "repair")
	if !created {
		_ = os.Remove(filepath.Join(cwd, ".git"))
		_ = os.RemoveAll(shared)
		return fmt.Errorf("could not create a repository for %s", dir)
	}
	return nil
}

// checkoutArrivals checks out the submodules a merge, pull or checkout brought in, on the
// parent's branch; known are the ones there before.
func checkoutArrivals(root string, known []Submodule) {
	before := map[string]bool{}
	for _, s := range known {
		before[s.Path] = true
	}
	for _, s := range getSubmodules(root) {
		if before[s.Path] || isCheckedOut(filepath.Join(root, filepath.FromSlash(s.Path))) {
			continue
		}
		if err := checkoutArrival(root, s); err != nil {
			fmt.Println(yellow(fmt.Sprintf("Warning: %s: %v", s.Path, err)))
		}
	}
}

func checkoutArrival(root string, s Submodule) error {
	if isLinkedWorktree(root) {
		_, err := addSubmoduleWorktree(root, root, s, worktreeArgs{})
		return err
	}
	fmt.Println(cyan("[" + s.Path + "]"))
	if err := runTool("git", "submodule", []string{"update", "--init", s.Path}, root); err != nil {
		return err
	}
	dir := filepath.Join(root, filepath.FromSlash(s.Path))
	branch := currentBranch(root)
	if branch == "" {
		return nil
	}
	head, _ := gitOutput(dir, "rev-parse", "HEAD")
	tip := branchTip(dir, branch)
	if tip == "" && gitQuiet(dir, "checkout", "-b", branch) || tip == head && gitQuiet(dir, "checkout", branch) {
		return nil
	}
	return fmt.Errorf("left on a detached HEAD, its branch %s is at another commit or in another worktree", branch)
}

func isMerging(dir string) bool {
	return gitQuiet(dir, "rev-parse", "--verify", "--quiet", "MERGE_HEAD")
}

// stopsBeforeCommit is true for merge options that control a merge or ask for no commit.
func stopsBeforeCommit(args []string) bool {
	for _, arg := range args {
		switch arg {
		case "--abort", "--continue", "--quit", "--squash", "--no-commit":
			return true
		}
	}
	return false
}

// customMerge merges (or pulls) every submodule, then the parent. When both sides moved the same
// submodule, the parent conflicts on its commit although the submodule itself merged: that
// commit is staged and the merge finished. Any other conflict is left as git leaves it.
func customMerge(root string, command string, args []string) error {
	known := getSubmodules(root)
	canFinish := len(known) > 0 && !stopsBeforeCommit(args) && !isMerging(root)
	err := customEach(root, command, args)
	if err != nil && canFinish && isMerging(root) && stageMergedSubmodules(root, known) {
		err = runTool("git", "commit", []string{"--no-edit"}, root)
	}
	checkoutArrivals(root, known)
	return err
}

// stageMergedSubmodules stages the conflicting submodules when they are the only conflicts and
// each one now contains the commits of both sides.
func stageMergedSubmodules(root string, submodules []Submodule) bool {
	out, err := gitOutput(root, "diff", "--name-only", "--diff-filter=U")
	if err != nil || out == "" {
		return false
	}
	known := map[string]bool{}
	for _, s := range submodules {
		known[s.Path] = true
	}
	conflicts := strings.Split(strings.ReplaceAll(out, "\r\n", "\n"), "\n")
	for _, p := range conflicts {
		if !known[p] || !containsBothSides(root, p) {
			return false
		}
	}
	return gitQuiet(root, append([]string{"add", "--"}, conflicts...)...)
}

func containsBothSides(root string, submodulePath string) bool {
	dir := filepath.Join(root, filepath.FromSlash(submodulePath))
	if !isCheckedOut(dir) || isMerging(dir) {
		return false
	}
	for _, side := range []string{"HEAD", "MERGE_HEAD"} {
		commit, err := gitOutput(root, "rev-parse", side+":"+submodulePath)
		if err != nil || !gitQuiet(dir, "merge-base", "--is-ancestor", commit, "HEAD") {
			return false
		}
	}
	return true
}
