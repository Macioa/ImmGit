package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

// project is an umbrella with apps a and b as submodules, every remote a local bare repo. App a
// keeps its repo in its own folder, as Immutable Stack makes it; app b is a normal submodule,
// with its repo in the umbrella's .git/modules.
type project struct {
	t              *testing.T
	base, umbrella string
}

func newProject(t *testing.T) project {
	t.Helper()
	for key, value := range map[string]string{
		"GIT_CONFIG_COUNT": "2", "GIT_CONFIG_KEY_0": "protocol.file.allow", "GIT_CONFIG_VALUE_0": "always",
		"GIT_CONFIG_KEY_1": "core.autocrlf", "GIT_CONFIG_VALUE_1": "false",
		"GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@t", "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@t",
	} {
		t.Setenv(key, value)
	}
	base := realPath(t.TempDir())
	p := project{t, base, filepath.Join(base, "proj_umbrella")}
	for _, name := range []string{"proj_umbrella", "a", "b", "c", "d"} {
		gitT(t, base, "init", "-q", "--bare", "-b", "main", p.remote(name))
	}
	gitT(t, base, "init", "-q", "-b", "main", p.umbrella)
	gitT(t, p.umbrella, "remote", "add", "origin", p.remote("proj_umbrella"))
	write(t, filepath.Join(p.umbrella, ".gitignore"), "/deps\n")
	seed := filepath.Join(base, "seed")
	for dir, name := range map[string]string{filepath.Join(p.umbrella, "apps", "a"): "a", seed: "b"} {
		write(t, filepath.Join(dir, "mix.exs"), name+"\n")
		gitT(t, dir, "init", "-q", "-b", "main")
		gitT(t, dir, "add", "-A")
		gitT(t, dir, "commit", "-q", "-m", "init")
		gitT(t, dir, "remote", "add", "origin", p.remote(name))
		gitT(t, dir, "push", "-q", "-u", "origin", "main")
	}
	for _, name := range []string{"a", "b"} {
		gitT(t, p.umbrella, "submodule", "add", "-q", p.remote(name), "apps/"+name)
	}
	p.run(p.umbrella, "add", ".")
	p.run(p.umbrella, "commit", "-m", "base")
	p.run(p.umbrella, "push")
	return p
}

func (p project) remote(name string) string {
	return filepath.ToSlash(filepath.Join(p.base, "remotes", name+".git"))
}

func (p project) path(name string) string { return filepath.Join(p.base, name) }

func (p project) run(dir string, command string, args ...string) {
	p.t.Helper()
	if err := executeCommand(dir, command, args); err != nil {
		p.t.Fatalf("immgit %s %v in %s: %v", command, args, dir, err)
	}
}

func (p project) fails(dir string, command string, args ...string) {
	p.t.Helper()
	if executeCommand(dir, command, args) == nil {
		p.t.Fatalf("immgit %s %v in %s should fail", command, args, dir)
	}
}

// change writes a file and commits it through immgit.
func (p project) change(dir string, file string, text string) {
	p.t.Helper()
	write(p.t, filepath.Join(dir, filepath.FromSlash(file)), text)
	p.run(dir, "add", ".")
	p.run(dir, "commit", "-m", "change "+file)
}

// onBranch checks the umbrella and the apps are their own checkouts on the branch and clean,
// with the umbrella recording each app's commit.
func (p project) onBranch(dir string, branch string, apps ...string) {
	p.t.Helper()
	folders := []string{dir}
	for _, app := range apps {
		folders = append(folders, filepath.Join(dir, "apps", app))
	}
	for _, folder := range folders {
		if top := realPath(gitT(p.t, folder, "rev-parse", "--show-toplevel")); top != realPath(folder) {
			p.t.Errorf("%s is not its own checkout, git runs in %s", folder, top)
		}
		if got := currentBranch(folder); got != branch {
			p.t.Errorf("%s is on %q, want %q", folder, got, branch)
		}
		if status := gitT(p.t, folder, "status", "--porcelain"); status != "" {
			p.t.Errorf("%s is not clean:\n%s", folder, status)
		}
	}
}

func (p project) pushed(dir string, name string, branch string) {
	p.t.Helper()
	if got := gitT(p.t, p.base, "--git-dir", p.remote(name), "rev-parse", branch); got != gitT(p.t, dir, "rev-parse", "HEAD") {
		p.t.Errorf("%s: %s is not pushed", name, branch)
	}
}

func write(t *testing.T, file string, text string) {
	t.Helper()
	must(t, os.MkdirAll(filepath.Dir(file), 0o755))
	must(t, os.WriteFile(file, []byte(text), 0o644))
}

func link(t *testing.T, target string, at string) {
	t.Helper()
	if runtime.GOOS == "windows" {
		must(t, exec.Command("cmd", "/C", "mklink", "/J", at, target).Run())
		return
	}
	must(t, os.Symlink(target, at))
}

func TestWorktreeFlow(t *testing.T) {
	p := newProject(t)
	wt := p.path("feat")
	before := gitT(t, p.umbrella, "rev-parse", "HEAD")
	p.run(p.umbrella, "worktree", "add", "../feat", "-b", "feat")
	p.onBranch(wt, "feat", "a", "b")

	write(t, filepath.Join(wt, "apps", "b", "b.txt"), "b\n")
	p.change(wt, "apps/a/a.txt", "a\n")
	p.onBranch(wt, "feat", "a", "b")
	p.onBranch(p.umbrella, "main", "a", "b")
	if gitT(t, p.umbrella, "rev-parse", "HEAD") != before || exists(filepath.Join(p.umbrella, "apps", "a", "a.txt")) {
		t.Errorf("the main checkout changed")
	}

	p.run(wt, "push")
	p.run(wt, "push")
	p.pushed(wt, "proj_umbrella", "feat")
	p.pushed(filepath.Join(wt, "apps", "a"), "a", "feat")
	p.pushed(filepath.Join(wt, "apps", "b"), "b", "feat")

	p.run(p.umbrella, "merge", "feat")
	p.onBranch(p.umbrella, "main", "a", "b")
	if !exists(filepath.Join(p.umbrella, "apps", "a", "a.txt")) || !exists(filepath.Join(p.umbrella, "apps", "b", "b.txt")) {
		t.Errorf("the merge did not reach both apps")
	}
	p.run(p.umbrella, "worktree", "list")
	p.run(p.umbrella, "worktree", "remove", "../feat")
	for _, dir := range []string{p.umbrella, filepath.Join(p.umbrella, "apps", "a"), filepath.Join(p.umbrella, "apps", "b")} {
		if list := gitT(t, dir, "worktree", "list", "--porcelain"); strings.Count(list, "worktree ") != 1 {
			t.Errorf("worktrees left in %s:\n%s", dir, list)
		}
	}
	if exists(wt) {
		t.Errorf("the worktree folder is still there")
	}
}

func TestMergeTwoWorktreesOfTheSameApp(t *testing.T) {
	p := newProject(t)
	for _, name := range []string{"one", "two"} {
		p.run(p.umbrella, "worktree", "add", "../"+name, "-b", name)
		p.change(p.path(name), "apps/a/"+name+".txt", name+"\n")
	}
	p.run(p.umbrella, "merge", "one")
	p.run(p.umbrella, "merge", "two")
	p.onBranch(p.umbrella, "main", "a", "b")
	for _, name := range []string{"one", "two"} {
		if !exists(filepath.Join(p.umbrella, "apps", "a", name+".txt")) {
			t.Errorf("%s is not merged", name)
		}
	}
}

func TestMergeLeavesRealConflicts(t *testing.T) {
	p := newProject(t)
	for _, name := range []string{"one", "two"} {
		p.run(p.umbrella, "worktree", "add", "../"+name, "-b", name)
		p.change(p.path(name), "apps/a/same.txt", name+"\n")
	}
	p.run(p.umbrella, "merge", "one")
	p.fails(p.umbrella, "merge", "two")
	if !isMerging(p.umbrella) || !isMerging(filepath.Join(p.umbrella, "apps", "a")) {
		t.Errorf("the conflict was not left for the user")
	}
	p.run(p.umbrella, "merge", "--abort")
	p.onBranch(p.umbrella, "main", "a")

	// Resolved to this side, so the app has nothing to stage but still has a merge to finish
	p.fails(p.umbrella, "merge", "two")
	gitT(t, filepath.Join(p.umbrella, "apps", "a"), "checkout", "--ours", "same.txt")
	p.run(p.umbrella, "add", ".")
	p.run(p.umbrella, "commit", "-m", "resolved")
	p.onBranch(p.umbrella, "main", "a", "b")
	if isMerging(filepath.Join(p.umbrella, "apps", "a")) {
		t.Errorf("the app's merge was not finished")
	}
}

func TestNewAppInWorktree(t *testing.T) {
	p := newProject(t)
	wt := p.path("feat")
	p.run(p.umbrella, "worktree", "add", "../feat", "-b", "feat")
	p.change(wt, "apps/c/mix.exs", "c\n")
	p.onBranch(wt, "feat", "a", "b", "c")
	commit := gitT(t, filepath.Join(wt, "apps", "c"), "rev-parse", "HEAD")

	// Removed before any push or merge, then added again
	p.run(p.umbrella, "worktree", "remove", "../feat")
	p.run(p.umbrella, "worktree", "add", "../feat", "feat")
	p.onBranch(wt, "feat", "a", "b", "c")
	p.run(p.umbrella, "worktree", "remove", "../feat")

	// A linked worktree receives the app by merge, then the main checkout does
	p.run(p.umbrella, "worktree", "add", "../other", "-b", "other")
	p.run(p.path("other"), "merge", "feat")
	p.onBranch(p.path("other"), "other", "a", "b", "c")
	p.run(p.umbrella, "merge", "feat")
	p.onBranch(p.umbrella, "main", "a", "b", "c")
	if gitT(t, filepath.Join(p.umbrella, "apps", "c"), "rev-parse", "HEAD") != commit {
		t.Errorf("the new app lost its commit")
	}
	p.run(p.umbrella, "push")
	p.pushed(filepath.Join(p.umbrella, "apps", "c"), "c", "main")
}

// A commit that went on would put the app's files in the umbrella's own repo.
func TestSameNewAppInTwoWorktreesStops(t *testing.T) {
	p := newProject(t)
	for _, name := range []string{"one", "two"} {
		p.run(p.umbrella, "worktree", "add", "../"+name, "-b", name)
	}
	p.change(p.path("one"), "apps/c/mix.exs", "one\n")
	write(t, filepath.Join(p.path("two"), "apps", "c", "mix.exs"), "two\n")
	p.run(p.path("two"), "add", ".")
	before := gitT(t, p.path("two"), "rev-parse", "HEAD")
	p.fails(p.path("two"), "commit", "-m", "second c")
	if gitT(t, p.path("two"), "rev-parse", "HEAD") != before {
		t.Errorf("the umbrella was committed")
	}
	p.onBranch(p.path("one"), "one", "a", "b", "c")
}

func TestTwoWorktreesEachAddAnApp(t *testing.T) {
	p := newProject(t)
	for name, app := range map[string]string{"one": "c", "two": "d"} {
		p.run(p.umbrella, "worktree", "add", "../"+name, "-b", name)
		p.change(p.path(name), "apps/"+app+"/mix.exs", app+"\n")
	}
	p.run(p.umbrella, "merge", "one")
	p.fails(p.umbrella, "merge", "two")
	if !isMerging(p.umbrella) || !strings.Contains(gitT(t, p.umbrella, "diff", "--name-only", "--diff-filter=U"), ".gitmodules") {
		t.Errorf("the .gitmodules conflict was not left for the user")
	}
}

func TestRemoveKeepsUncommittedWork(t *testing.T) {
	for _, file := range []string{"notes.txt", "apps/a/notes.txt"} {
		p := newProject(t)
		wt := p.path("feat")
		p.run(p.umbrella, "worktree", "add", "../feat", "-b", "feat")
		write(t, filepath.Join(wt, filepath.FromSlash(file)), "mine\n")
		p.fails(p.umbrella, "worktree", "remove", "../feat")
		if read(t, filepath.Join(wt, filepath.FromSlash(file))) != "mine\n" || !isCheckedOut(filepath.Join(wt, "apps", "b")) {
			t.Errorf("a refused remove changed the worktree")
		}
		p.run(p.umbrella, "worktree", "remove", "--force", "../feat")
		if exists(wt) {
			t.Errorf("--force did not remove the worktree")
		}
	}
}

func TestRemoveRefusesOtherFolders(t *testing.T) {
	p := newProject(t)
	p.run(p.umbrella, "worktree", "add", "../feat", "-b", "feat")
	p.fails(p.umbrella, "worktree", "remove", "--force", ".")
	p.fails(p.umbrella, "worktree", "remove", "--force", "../seed")
	p.fails(p.umbrella, "worktree", "remove", "--force", "../missing")
	p.fails(p.path("feat"), "worktree", "remove", "--force", ".")
	p.run(p.umbrella, "worktree", "lock", "../feat")
	p.fails(p.umbrella, "worktree", "remove", "--force", "../feat")
	p.onBranch(p.path("feat"), "feat", "a", "b")
	p.onBranch(p.umbrella, "main", "a", "b")
}

// A submodule initialised by git itself keeps its repo in the worktree's own git folder.
func TestRemoveRefusesRepoStoredInWorktree(t *testing.T) {
	p := newProject(t)
	gitT(t, p.umbrella, "worktree", "add", "-q", "-b", "plain", p.path("plain"))
	gitT(t, p.path("plain"), "submodule", "--quiet", "update", "--init")
	p.fails(p.umbrella, "worktree", "remove", "../plain")
	p.run(p.umbrella, "worktree", "remove", "--force", "../plain")
}

func TestRemoveKeepsLinkedFolders(t *testing.T) {
	p := newProject(t)
	cache := p.path("cache")
	write(t, filepath.Join(cache, "dep", "file"), "cached\n")
	p.run(p.umbrella, "worktree", "add", "../feat", "-b", "feat")
	link(t, cache, filepath.Join(p.path("feat"), "deps"))
	p.run(p.umbrella, "worktree", "remove", "../feat")
	if read(t, filepath.Join(cache, "dep", "file")) != "cached\n" {
		t.Errorf("the linked folder was emptied")
	}
}

func TestFailedAddLeavesNothing(t *testing.T) {
	p := newProject(t)
	appB := filepath.Join(p.umbrella, "apps", "b")
	check := func() {
		t.Helper()
		if exists(p.path("feat")) || branchTip(p.umbrella, "feat") != "" || branchTip(filepath.Join(p.umbrella, "apps", "a"), "feat") != "" {
			t.Errorf("a failed add left something behind")
		}
	}
	gitT(t, appB, "branch", "feat")
	p.fails(p.umbrella, "worktree", "add", "../feat", "-b", "feat")
	check()

	// App b has the branch checked out elsewhere, so app a is added and then undone
	gitT(t, appB, "worktree", "add", "-q", p.path("busy"), "feat")
	p.fails(p.umbrella, "worktree", "add", "../feat", "-B", "feat")
	check()
	p.fails(p.umbrella, "worktree", "add", "--orphan", "../feat")
	check()
}

func TestAddExistingResetAndDetached(t *testing.T) {
	p := newProject(t)
	wt, appA := p.path("feat"), filepath.Join(p.umbrella, "apps", "a")
	old := gitT(t, appA, "rev-parse", "HEAD")
	gitT(t, appA, "branch", "feat")
	p.change(p.umbrella, "apps/a/new.txt", "new\n")
	current := gitT(t, appA, "rev-parse", "HEAD")

	p.run(p.umbrella, "worktree", "add", "../feat")
	p.onBranch(wt, "feat", "a", "b")
	if current == old || gitT(t, filepath.Join(wt, "apps", "a"), "rev-parse", "HEAD") != current {
		t.Errorf("an old app branch was not brought to the recorded commit")
	}
	p.change(wt, "apps/a/more.txt", "more\n")
	p.run(p.umbrella, "worktree", "remove", "../feat")

	p.run(p.umbrella, "worktree", "add", "-B", "feat", "../feat", "main")
	p.onBranch(wt, "feat", "a", "b")
	if gitT(t, filepath.Join(wt, "apps", "a"), "rev-parse", "HEAD") != current {
		t.Errorf("-B did not reset the app")
	}
	p.run(p.umbrella, "worktree", "add", "--detach", "../detached")
	p.onBranch(p.path("detached"), "", "a", "b")
}

// Folders left empty by plain git worktree add: nothing may run in the umbrella for an app.
func TestEmptyAppFoldersAreSkipped(t *testing.T) {
	p := newProject(t)
	wt := p.path("plain")
	gitT(t, p.umbrella, "worktree", "add", "-q", "-b", "plain", wt)
	count := gitT(t, wt, "rev-list", "--count", "HEAD")
	p.run(wt, "checkout", "-b", "next")
	p.change(wt, "umbrella.txt", "x\n")
	p.run(wt, "push")
	if entries, _ := os.ReadDir(filepath.Join(wt, "apps", "a")); len(entries) != 0 {
		t.Errorf("files were written into an empty app folder")
	}
	if got := gitT(t, wt, "rev-list", "--count", "HEAD~1"); got != count {
		t.Errorf("more than one umbrella commit was made")
	}
}

func TestWorktreeWithoutSubmodules(t *testing.T) {
	p := newProject(t)
	seed := p.path("seed")
	p.run(seed, "worktree", "add", "../plain", "-b", "feat")
	p.run(seed, "worktree", "remove", "../plain")
	if exists(p.path("plain")) {
		t.Errorf("not removed")
	}
}

func TestPushNamedBranchReachesEveryApp(t *testing.T) {
	p := newProject(t)
	p.run(p.umbrella, "checkout", "-b", "feat")
	p.change(p.umbrella, "apps/a/a.txt", "a\n")
	p.run(p.umbrella, "push", "-u", "origin", "feat")
	p.pushed(p.umbrella, "proj_umbrella", "feat")
	p.pushed(filepath.Join(p.umbrella, "apps", "a"), "a", "feat")
	p.pushed(filepath.Join(p.umbrella, "apps", "b"), "b", "feat")
}

// The branch came from someone else and its new app is in no local repository.
func TestAddClonesAnAppOnlyOnTheRemote(t *testing.T) {
	p := newProject(t)
	p.run(p.umbrella, "checkout", "-b", "feat")
	p.change(p.umbrella, "apps/c/mix.exs", "c\n")
	p.run(p.umbrella, "push")
	clone := p.path("clone")
	gitT(t, p.base, "clone", "-q", "--recurse-submodules", p.remote("proj_umbrella"), clone)
	p.run(clone, "worktree", "add", "../feat", "feat")
	p.onBranch(p.path("feat"), "feat", "a", "b", "c")
}
