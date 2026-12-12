#!/bin/sh
# Installs immgit on macOS or Linux and adds it to PATH.
# Usage: curl -fsSL https://raw.githubusercontent.com/Macioa/ImmGit/go_port/install.sh | sh
#        sh install.sh [install_dir]          (default: ~/.immgit/bin, or $IMMGIT_INSTALL_DIR)
set -e

REPO="Macioa/ImmGit"
INSTALL_DIR="${1:-${IMMGIT_INSTALL_DIR:-$HOME/.immgit/bin}}"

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

URL="https://github.com/$REPO/releases/latest/download/immgit_${OS}_${ARCH}"
mkdir -p "$INSTALL_DIR"
echo "Downloading $URL"
if command -v curl >/dev/null 2>&1; then
  curl -fsSL "$URL" -o "$INSTALL_DIR/immgit"
else
  wget -qO "$INSTALL_DIR/immgit" "$URL"
fi
chmod +x "$INSTALL_DIR/immgit"

# PATH: add the install dir to each shell profile that does not have it yet
LINE="export PATH=\"$INSTALL_DIR:\$PATH\""
for PROFILE in "$HOME/.zshrc" "$HOME/.bashrc" "$HOME/.profile"; do
  if [ -f "$PROFILE" ] || [ "$PROFILE" = "$HOME/.profile" ]; then
    grep -qsF "$INSTALL_DIR" "$PROFILE" || printf '\n# immgit\n%s\n' "$LINE" >> "$PROFILE"
  fi
done

echo "Installed immgit to $INSTALL_DIR/immgit"
echo "Open a new terminal (or run: $LINE), then: immgit version"
