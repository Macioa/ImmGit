package main

import (
	"fmt"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"regexp"
	"strings"
)

const (
	linksStart = "<!-- immgit:repos -->"
	linksEnd   = "<!-- /immgit:repos -->"
)

var manifests = []string{"mix.exs", "package.json", "go.mod", "Cargo.toml", "pyproject.toml"}

var binaryExtensions = []string{"png", "jpg", "jpeg", "gif", "ico", "webp", "br", "gz", "zip", "woff", "woff2", "ttf"}

func exists(p string) bool {
	_, err := os.Stat(p)
	return err == nil
}

// findNewModules are project folders beside the existing submodules that are not submodules yet.
func findNewModules(root string) []string {
	submodules := getSubmodules(root)
	known := map[string]bool{}
	parents := []string{}
	seen := map[string]bool{}
	for _, s := range submodules {
		known[s.Path] = true
		parent := path.Dir(s.Path)
		if !seen[parent] {
			seen[parent] = true
			parents = append(parents, parent)
		}
	}
	found := []string{}
	for _, parent := range parents {
		entries, _ := os.ReadDir(filepath.Join(root, parent))
		for _, entry := range entries {
			name := entry.Name()
			dir := path.Join(parent, name)
			if !entry.IsDir() || strings.HasPrefix(name, ".") || name == "node_modules" || known[dir] {
				continue
			}
			for _, manifest := range manifests {
				if exists(filepath.Join(root, dir, manifest)) {
					found = append(found, dir)
					break
				}
			}
		}
	}
	return found
}

var repoNameAtEnd = regexp.MustCompile(`[^/:]+?(\.git)?$`)

// siblingURL is a sibling submodule's url with its repo name swapped for the new folder's name.
func siblingURL(root string, dir string) string {
	for _, s := range getSubmodules(root) {
		if path.Dir(s.Path) == path.Dir(dir) {
			return repoNameAtEnd.ReplaceAllString(s.URL, path.Base(dir)+"${1}")
		}
	}
	return ""
}

func lineEndings() string {
	lines := []string{
		"# LF in the repo and in every checkout (Windows, Linux, Mac), whatever core.autocrlf says.",
		"* text=auto eol=lf",
		"",
		"# Windows scripts keep CRLF",
		"*.bat text eol=crlf",
		"*.cmd text eol=crlf",
		"*.ps1 text eol=crlf",
		"",
		"# Binary: never converted or diffed as text",
	}
	for _, ext := range binaryExtensions {
		lines = append(lines, "*."+ext+" binary")
	}
	return strings.Join(lines, "\n") + "\n"
}

// writeLineEndings gives a repo LF line endings on every OS; an existing .gitattributes is never touched.
func writeLineEndings(dir string) {
	file := filepath.Join(dir, ".gitattributes")
	if !exists(file) {
		_ = os.WriteFile(file, []byte(lineEndings()), 0o644)
	}
}

// initNewModules makes each new project folder its own repo on the parent's branch, then a submodule of the parent.
func initNewModules(root string) error {
	branch := currentBranch(root)
	if branch == "" {
		branch = "main"
	}
	for _, dir := range findNewModules(root) {
		cwd := filepath.Join(root, filepath.FromSlash(dir))
		url := siblingURL(root, dir)
		fmt.Println(cyan(fmt.Sprintf("[%s] new module -> %s", dir, url)))
		writeLineEndings(cwd)
		if !exists(filepath.Join(cwd, ".git")) {
			if !isLinkedWorktree(root) {
				gitQuiet(cwd, "init", "-b", branch)
			} else if err := shareNewRepo(root, dir, branch); err != nil {
				return err
			}
			gitQuiet(cwd, "config", "core.autocrlf", "false")
			gitQuiet(cwd, "add", "-A")
			gitQuiet(cwd, "commit", "-m", "Initial commit")
		}
		gitQuiet(root, "rm", "-r", "-q", "--cached", dir)
		if !gitQuiet(root, "submodule", "add", url, dir) {
			fmt.Println(yellow(fmt.Sprintf("Warning: could not add %s as a submodule", dir)))
		}
	}
	return nil
}

// webURL turns an https or ssh remote into its web page.
func webURL(url string) string {
	web := strings.TrimSuffix(url, ".git")
	if m := regexp.MustCompile(`^git@([^:]+):(.*)$`).FindStringSubmatch(web); m != nil {
		return "https://" + m[1] + "/" + m[2]
	}
	return web
}

// linksBlock lists the parent repo and every sibling submodule.
func linksBlock(parentName, parentURL string, siblings []Submodule) string {
	link := func(name, url string) string {
		if url == "" {
			return "`" + name + "`"
		}
		return "[" + name + "](" + webURL(url) + ")"
	}
	lines := []string{linksStart, "## Repositories", "", "Part of " + link(parentName, parentURL) + ". Other apps:", ""}
	for _, s := range siblings {
		lines = append(lines, fmt.Sprintf("- %s (`%s`)", link(path.Base(webURL(s.URL)), s.URL), s.Path))
	}
	return strings.Join(append(lines, linksEnd), "\n")
}

// umbrellaBlock lists every submodule repo, for the parent's README.
func umbrellaBlock(submodules []Submodule) string {
	lines := []string{linksStart, "## Repositories", "", "Apps in this project:", ""}
	for _, s := range submodules {
		lines = append(lines, fmt.Sprintf("- [%s](%s) (`%s`)", path.Base(webURL(s.URL)), webURL(s.URL), s.Path))
	}
	return strings.Join(append(lines, linksEnd), "\n")
}

// writeLinks puts the block in dir's README.md (in place, appended, or in a new README with a
// title when there is none) and stages it; the rest of the README is never changed.
func writeLinks(dir string, title string, block string) {
	readme := filepath.Join(dir, "README.md")
	current := "# " + title + "\n"
	data, err := os.ReadFile(readme)
	if err == nil {
		current = string(data)
	}
	next := withLinks(current, block)
	if next != current || err != nil {
		_ = os.WriteFile(readme, []byte(next), 0o644)
		gitQuiet(dir, "add", "README.md")
	}
}

// withLinks updates the links block when the README has one, otherwise appends it;
// the rest of the README is kept as it is.
func withLinks(current string, block string) string {
	from := strings.Index(current, linksStart)
	to := strings.Index(current, linksEnd)
	if from >= 0 && to > from {
		return current[:from] + block + current[to+len(linksEnd):]
	}
	return strings.TrimRight(current, " \t\r\n") + "\n\n" + block + "\n"
}

// syncReadmeLinks keeps the parent README listing every app, and each app's README linking to
// the parent and every sibling. Existing READMEs are edited only between the markers.
func syncReadmeLinks(root string) {
	submodules := getSubmodules(root)
	parentURL, _ := gitOutput(root, "remote", "get-url", "origin")
	parentName := filepath.Base(mainCheckout(root))
	if parentURL != "" {
		parentName = path.Base(webURL(parentURL))
	}
	for _, s := range submodules {
		if !isCheckedOut(filepath.Join(root, filepath.FromSlash(s.Path))) {
			continue
		}
		siblings := []Submodule{}
		for _, other := range submodules {
			if other.Path != s.Path {
				siblings = append(siblings, other)
			}
		}
		writeLinks(filepath.Join(root, filepath.FromSlash(s.Path)), path.Base(s.Path), linksBlock(parentName, parentURL, siblings))
	}
	writeLinks(root, parentName, umbrellaBlock(submodules))
}

// ownerRepo is "owner/repo" from an https or ssh url.
func ownerRepo(url string) string {
	parts := regexp.MustCompile(`[/:]`).Split(strings.TrimSuffix(url, ".git"), -1)
	if len(parts) < 2 {
		return url
	}
	return strings.Join(parts[len(parts)-2:], "/")
}

// ensureRemote sets origin and creates the remote repo when it cannot be reached (private unless
// configured public).
func ensureRemote(root string, s Submodule) error {
	dir := filepath.Join(root, filepath.FromSlash(s.Path))
	if !gitQuiet(dir, "remote", "get-url", "origin") {
		gitQuiet(dir, "remote", "add", "origin", s.URL)
	}
	if !gitQuiet(dir, "ls-remote", "origin") {
		repo := ownerRepo(s.URL)
		visibility := repoVisibility(root)
		fmt.Println(cyan(fmt.Sprintf("[%s] creating %s repo %s", s.Path, visibility, repo)))
		create := exec.Command(executable("github_cli"), "repo", "create", repo, "--"+visibility)
		create.Dir = dir
		if err := runInherit(create); err != nil {
			return fmt.Errorf("could not create %s: %v", repo, err)
		}
	}
	return nil
}
