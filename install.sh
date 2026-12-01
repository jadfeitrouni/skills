#!/bin/sh
# Links every skill in this repo into each harness's user-level skills folder, so every harness, repo and worktree on
# the machine runs this checkout. Claude Code reads ~/.claude/skills; OpenCode reads both; Codex reads ~/.agents/skills.
# Links global/AGENTS.md as the user-level instructions of each harness installed here.
#
#   install.sh          clone if missing, then link
#   install.sh --pull   fast-forward first, keeping the checkout as it is when it has local changes or the pull fails
#
# SKILLS_HOME overrides where the checkout lives (default ~/repos/skills).

set -eu

REPO_URL=https://github.com/jadfeitrouni/skills.git
SKILLS_HOME=${SKILLS_HOME:-$HOME/repos/skills}
TARGETS="$HOME/.claude/skills $HOME/.agents/skills $HOME/.gemini/config/skills"

say() { echo "skills: $*" >&2; }

if [ ! -d "$SKILLS_HOME/.git" ]; then
    git clone --quiet "$REPO_URL" "$SKILLS_HOME"
elif [ "${1:-}" = --pull ]; then
    if [ -n "$(git -C "$SKILLS_HOME" status --porcelain)" ]; then
        say "local changes in $SKILLS_HOME; not pulling"
    elif ! git -C "$SKILLS_HOME" pull --quiet --ff-only; then
        say "pull failed; keeping $(git -C "$SKILLS_HOME" rev-parse --short HEAD)"
    fi
fi

SOURCE="$SKILLS_HOME/skills"

# Links $2 to $1, refreshing a link into this checkout and leaving anything else at $2 alone.
link_into() {
    if [ -L "$2" ]; then
        case "$(readlink "$2")" in
        "$1") ;;
        "$SKILLS_HOME"/*) ln -sfn "$1" "$2" ;;
        *) say "$2 links elsewhere; leaving it" ;;
        esac
    elif [ -e "$2" ]; then
        say "$2 is not a link; leaving it"
    else
        ln -s "$1" "$2"
    fi
}

for target in $TARGETS; do
    mkdir -p "$target"

    # A link into this checkout whose skill was deleted or renamed upstream.
    for link in "$target"/*; do
        [ -L "$link" ] || continue
        case "$(readlink "$link")" in
        "$SOURCE"/*) [ -e "$link" ] || unlink "$link" ;;
        esac
    done

    for skill in "$SOURCE"/*/; do
        skill=${skill%/}
        link_into "$skill" "$target/$(basename "$skill")"
    done
done

# The instructions every session loads, linked into each installed harness's user-level instructions file.
for dest in "$HOME/.claude/CLAUDE.md" "$HOME/.codex/AGENTS.md" "$HOME/.config/opencode/AGENTS.md" \
    "$HOME/.gemini/GEMINI.md"; do
    if [ -d "$(dirname "$dest")" ]; then link_into "$SKILLS_HOME/global/AGENTS.md" "$dest"; fi
done
