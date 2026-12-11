package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

func TestGetSubmodules(t *testing.T) {
	root := t.TempDir()
	gitmodules := "[submodule \"apps/a\"]\r\n\tpath = apps/a\r\n\turl = https://github.com/o/a.git\n[submodule \"apps/b\"]\n\tpath = apps/b\n\turl = git@github.com:o/b.git\n"
	must(t, os.WriteFile(filepath.Join(root, ".gitmodules"), []byte(gitmodules), 0o644))
	got := getSubmodules(root)
	if len(got) != 2 || got[0].Path != "apps/a" || got[1].URL != "git@github.com:o/b.git" {
		t.Fatalf("unexpected submodules: %+v", got)
	}
}

func TestAdjustArgsForSubmodule(t *testing.T) {
	got := adjustArgsForSubmodule("apps/web", []string{"apps/web/lib/x.ex", "-m", "msg"})
	if strings.Join(got, " ") != "lib/x.ex -m msg" {
		t.Fatalf("got %v", got)
	}
}

func TestFindToolForCommand(t *testing.T) {
	cases := map[string]string{"commit": "git", "remote": "git", "config": "git", "pr": "github_cli", "repo": "github_cli", "sync": "repo_tool"}
	for command, want := range cases {
		if got := findToolForCommand(command); got != want {
			t.Errorf("%s routed to %q, want %q", command, got, want)
		}
	}
}

func TestOwnerRepoAndWebURL(t *testing.T) {
	if got := ownerRepo("https://github.com/Macioa/x_lib.git"); got != "Macioa/x_lib" {
		t.Errorf("ownerRepo https: %s", got)
	}
	if got := ownerRepo("git@github.com:Macioa/x_lib.git"); got != "Macioa/x_lib" {
		t.Errorf("ownerRepo ssh: %s", got)
	}
	if got := webURL("git@github.com:Macioa/x_lib.git"); got != "https://github.com/Macioa/x_lib" {
		t.Errorf("webURL: %s", got)
	}
}

func TestWithLinksAppendsThenUpdatesInPlace(t *testing.T) {
	readme := "# App\n\nKeep this text.\n"
	first := withLinks(readme, linksStart+"\nold\n"+linksEnd)
	if !strings.HasPrefix(first, "# App\n\nKeep this text.\n\n"+linksStart) {
		t.Fatalf("block not appended after the existing README:\n%s", first)
	}
	edited := first + "\nText after the block.\n"
	second := withLinks(edited, linksStart+"\nnew\n"+linksEnd)
	if strings.Contains(second, "old") || !strings.Contains(second, "new") {
		t.Fatalf("block not replaced:\n%s", second)
	}
	if !strings.Contains(second, "Keep this text.") || !strings.Contains(second, "Text after the block.") || strings.Count(second, linksStart) != 1 {
		t.Fatalf("README text lost or block duplicated:\n%s", second)
	}
}

func TestWriteLineEndingsKeepsExistingFile(t *testing.T) {
	dir := t.TempDir()
	must(t, os.WriteFile(filepath.Join(dir, ".gitattributes"), []byte("custom\n"), 0o644))
	writeLineEndings(dir)
	if data, _ := os.ReadFile(filepath.Join(dir, ".gitattributes")); string(data) != "custom\n" {
		t.Fatalf(".gitattributes was overwritten: %q", data)
	}
	empty := t.TempDir()
	writeLineEndings(empty)
	if data, _ := os.ReadFile(filepath.Join(empty, ".gitattributes")); !strings.Contains(string(data), "* text=auto eol=lf") {
		t.Fatalf("default .gitattributes missing: %q", data)
	}
}

// TestUmbrellaFlow: commit from the umbrella reaches each app, a new app becomes a submodule,
// READMEs link every repo (existing README text and .gitignore kept), push sets upstreams.
func TestUmbrellaFlow(t *testing.T) {
	if _, err := exec.LookPath("git"); err != nil {
		t.Skip("git not installed")
	}
	base := t.TempDir()
	remotes := filepath.Join(base, "remotes")
	umbrella := filepath.Join(base, "proj_umbrella")
	remote := func(name string) string { return filepath.ToSlash(filepath.Join(remotes, name+".git")) }
	for _, name := range []string{"proj_umbrella", "proj_a", "proj_b"} {
		gitT(t, base, "init", "-q", "--bare", remote(name))
	}
	appA := filepath.Join(umbrella, "apps", "proj_a")
	must(t, os.MkdirAll(appA, 0o755))
	gitT(t, umbrella, "init", "-q", "-b", "main")
	identity(t, umbrella)
	gitT(t, umbrella, "remote", "add", "origin", remote("proj_umbrella"))
	must(t, os.WriteFile(filepath.Join(appA, "package.json"), []byte("{}\n"), 0o644))
	must(t, os.WriteFile(filepath.Join(appA, "README.md"), []byte("# A\n\nOwn text.\n"), 0o644))
	must(t, os.WriteFile(filepath.Join(appA, ".gitignore"), []byte("secret.txt\n"), 0o644))
	gitT(t, appA, "init", "-q", "-b", "main")
	identity(t, appA)
	gitT(t, appA, "add", "-A")
	gitT(t, appA, "commit", "-q", "-m", "init")
	gitT(t, appA, "remote", "add", "origin", remote("proj_a"))
	gitT(t, appA, "push", "-q", "-u", "origin", "main")
	must(t, os.WriteFile(filepath.Join(umbrella, "README.md"), []byte("# Umbrella\n\nUmbrella text.\n"), 0o644))
	gitT(t, umbrella, "-c", "protocol.file.allow=always", "submodule", "add", "-q", remote("proj_a"), "apps/proj_a")
	gitT(t, umbrella, "add", "-A")
	gitT(t, umbrella, "commit", "-q", "-m", "base")
	gitT(t, umbrella, "push", "-q", "-u", "origin", "main")

	// A new app with its own README and .gitignore
	appB := filepath.Join(umbrella, "apps", "proj_b")
	must(t, os.MkdirAll(appB, 0o755))
	must(t, os.WriteFile(filepath.Join(appB, "mix.exs"), []byte("x\n"), 0o644))
	must(t, os.WriteFile(filepath.Join(appB, "README.md"), []byte("# B\n\nB text.\n"), 0o644))
	must(t, os.WriteFile(filepath.Join(appB, ".gitignore"), []byte("deps/\n"), 0o644))
	must(t, os.WriteFile(filepath.Join(appA, "change.txt"), []byte("change\n"), 0o644))
	t.Setenv("GIT_CONFIG_COUNT", "1")
	t.Setenv("GIT_CONFIG_KEY_0", "protocol.file.allow")
	t.Setenv("GIT_CONFIG_VALUE_0", "always")
	t.Setenv("GIT_AUTHOR_NAME", "t")
	t.Setenv("GIT_AUTHOR_EMAIL", "t@t")
	t.Setenv("GIT_COMMITTER_NAME", "t")
	t.Setenv("GIT_COMMITTER_EMAIL", "t@t")

	must(t, executeCommand(umbrella, "add", []string{"."}))
	must(t, executeCommand(umbrella, "commit", []string{"-m", "routed"}))
	must(t, executeCommand(umbrella, "push", nil))

	if subs := getSubmodules(umbrella); len(subs) != 2 || subs[1].URL != remote("proj_b") {
		t.Fatalf("new app not a submodule: %+v", subs)
	}
	for app, own := range map[string]string{appA: "Own text.", appB: "B text."} {
		readme := read(t, filepath.Join(app, "README.md"))
		if !strings.Contains(readme, own) || strings.Count(readme, linksStart) != 1 {
			t.Errorf("README in %s lost its text or has no single links block:\n%s", app, readme)
		}
	}
	if !strings.Contains(read(t, filepath.Join(appA, "README.md")), "proj_b") || !strings.Contains(read(t, filepath.Join(appB, "README.md")), "proj_a") {
		t.Errorf("READMEs do not link each other")
	}
	umbrellaReadme := read(t, filepath.Join(umbrella, "README.md"))
	if !strings.HasPrefix(umbrellaReadme, "# Umbrella\n\nUmbrella text.\n\n"+linksStart) || strings.Count(umbrellaReadme, linksStart) != 1 ||
		!strings.Contains(umbrellaReadme, "proj_a") || !strings.Contains(umbrellaReadme, "proj_b") {
		t.Errorf("umbrella README lost its text or does not list both apps:\n%s", umbrellaReadme)
	}
	if gitT(t, umbrella, "status", "--porcelain", "README.md") != "" {
		t.Errorf("umbrella README links not committed")
	}
	if read(t, filepath.Join(appA, ".gitignore")) != "secret.txt\n" || read(t, filepath.Join(appB, ".gitignore")) != "deps/\n" {
		t.Errorf(".gitignore was changed")
	}
	if got := gitT(t, appA, "log", "-1", "--format=%s"); got != "routed" {
		t.Errorf("app A commit message: %q", got)
	}
	for _, app := range []struct{ dir, remote string }{{appA, "proj_a"}, {appB, "proj_b"}} {
		local := gitT(t, app.dir, "rev-parse", "HEAD")
		pushed := gitT(t, base, "--git-dir", remote(app.remote), "rev-parse", "main")
		pointer := strings.Fields(gitT(t, umbrella, "ls-tree", "HEAD", "apps/"+filepath.Base(app.dir)))[2]
		if local != pushed || local != pointer {
			t.Errorf("%s: local %s pushed %s umbrella pointer %s", app.remote, local, pushed, pointer)
		}
	}
	if gitT(t, umbrella, "rev-parse", "HEAD") != gitT(t, base, "--git-dir", remote("proj_umbrella"), "rev-parse", "main") {
		t.Errorf("umbrella not pushed")
	}
}

func identity(t *testing.T, dir string) {
	gitT(t, dir, "config", "user.email", "t@t")
	gitT(t, dir, "config", "user.name", "t")
}

func gitT(t *testing.T, dir string, args ...string) string {
	t.Helper()
	out, err := gitOutput(dir, args...)
	if err != nil {
		t.Fatalf("git %v in %s: %v", args, dir, err)
	}
	return out
}

func read(t *testing.T, file string) string {
	t.Helper()
	data, err := os.ReadFile(file)
	must(t, err)
	return string(data)
}

func must(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}
