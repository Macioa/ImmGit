#!/bin/sh
# Installs immstgit on macOS or Linux and adds it to PATH.
# Usage: curl -fsSL https://raw.githubusercontent.com/Macioa/ImmStGit/go_port/install.sh | sh
#        sh install.sh [install_dir]          (default: ~/.immstgit/bin, or $IMMSTGIT_INSTALL_DIR)
set -e

REPO="Macioa/ImmStGit"
INSTALL_DIR="${1:-${IMMSTGIT_INSTALL_DIR:-$HOME/.immstgit/bin}}"

case "$(uname -s)" in
  Darwin) OS=darwin ;;
  Linux) OS=linux ;;
  *) echo "Unsupported OS: $(uname -s). On Windows use install.ps1." >&2; exit 1 ;;
esac

case "$(uname -m)" in
  x86_64 | amd64) ARCH=amd64 ;;
  arm64 | aarch64) ARCH=arm64 ;;
  *) echo "Unsupported architecture: $(uname -m)" >&2; exit 1 ;;
esac

URL="https://github.com/$REPO/releases/latest/download/immstgit_${OS}_${ARCH}"
mkdir -p "$INSTALL_DIR"
echo "Downloading $URL"
if command -v curl >/dev/null 2>&1; then
  curl -fsSL "$URL" -o "$INSTALL_DIR/immstgit"
else
  wget -qO "$INSTALL_DIR/immstgit" "$URL"
fi
chmod +x "$INSTALL_DIR/immstgit"

# PATH: add the install dir to each shell profile that does not have it yet
LINE="export PATH=\"$INSTALL_DIR:\$PATH\""
for PROFILE in "$HOME/.zshrc" "$HOME/.bashrc" "$HOME/.profile"; do
  if [ -f "$PROFILE" ] || [ "$PROFILE" = "$HOME/.profile" ]; then
    grep -qsF "$INSTALL_DIR" "$PROFILE" || printf '\n# immstgit\n%s\n' "$LINE" >> "$PROFILE"
  fi
done

echo "Installed immstgit to $INSTALL_DIR/immstgit"
echo "Open a new terminal (or run: $LINE), then: immstgit version"
