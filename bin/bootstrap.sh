#!/usr/bin/env bash
# One-line install for macOS, Linux and Android (Termux):
#
#   bash -c "$(curl -fsSL https://raw.githubusercontent.com/j2kenton/live-call-assistant/main/bin/bootstrap.sh)"
#
# Downloads Live Call Assistant to ~/live-call-assistant (or $LCA_DIR), or updates that copy if it's
# already there and has no local changes. Then runs a read-only check-up and, in a terminal, offers
# to run setup. It doesn't install an assistant, change your Claude Code settings or build anything:
# the check-up says what's missing and how to add it. In Termux only, it installs git and Node.js
# with pkg when they're missing. Safe to run again.
set -euo pipefail

REPO="${LCA_REPO:-https://github.com/j2kenton/live-call-assistant.git}"
DIR="${LCA_DIR:-$HOME/live-call-assistant}"
TERMUX=""
case "${PREFIX:-}" in *com.termux*) TERMUX=1 ;; esac

say() { printf '%s\n' "$*"; }
stop() { printf 'Live Call Assistant: %s\n' "$*" >&2; exit 1; }

if [ -n "$TERMUX" ]; then
  missing=""
  command -v git >/dev/null 2>&1 || missing="$missing git"
  command -v node >/dev/null 2>&1 || missing="$missing nodejs"
  if [ -n "$missing" ]; then
    say "== Installing$missing with pkg"
    # shellcheck disable=SC2086
    pkg install -y $missing
  fi
fi

command -v git >/dev/null 2>&1 || stop "git is needed. Install it (https://git-scm.com/downloads), then run this again."
command -v node >/dev/null 2>&1 || stop "Node.js 18 or later is needed. Install it (https://nodejs.org/), then run this again."
major="$(node -p 'process.versions.node.split(".")[0]')"
[ "$major" -ge 18 ] || stop "Node.js $(node -v) is too old. Install Node.js 18 or later, then run this again."

if [ -e "$DIR" ] && [ ! -d "$DIR/.git" ]; then
  stop "$DIR already exists and isn't a copy of Live Call Assistant. Move it, or set LCA_DIR to another folder."
fi

if [ -d "$DIR/.git" ]; then
  if [ -n "$(git -C "$DIR" status --porcelain)" ]; then
    say "== $DIR has local changes, so it wasn't updated."
  else
    say "== Updating $DIR"
    git -C "$DIR" pull --ff-only --quiet || say "Couldn't update it automatically. Your copy is unchanged."
  fi
else
  say "== Downloading to $DIR"
  git clone --depth 1 --quiet "$REPO" "$DIR"
fi

cd "$DIR"
say ""
status=0
node bin/doctor.mjs || status=$?

if [ -t 0 ] && [ -t 1 ] && [ "$status" -eq 0 ] && ! node -e '
  const fs = require("fs"), path = require("path"), os = require("os");
  const dir = process.env.LCA_DATA_DIR || path.join(os.homedir(), ".live-call-assistant");
  try { process.exit(JSON.parse(fs.readFileSync(path.join(dir, "config.json"), "utf8")).launcher ? 0 : 1); } catch { process.exit(1); }'; then
  say ""
  printf 'Run setup now? [Y/n] '
  read -r answer || answer="n"
  case "$answer" in [nN]*) ;; *) node bin/call.mjs setup ;; esac
fi

say ""
say "Live Call Assistant is in $DIR. Run commands from there, for example: cd \"$DIR\" && npm run call"
[ -n "$TERMUX" ] && say "For recorded phone calls, also run: bash bin/setup-phone.sh (see docs/phone.md)"
exit "$status"
