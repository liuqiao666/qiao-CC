#!/bin/zsh

set -euo pipefail

source "$HOME/.zprofile" >/dev/null 2>&1 || true

export PATH="$HOME/.bun/bin:$PATH"

cd "$(dirname "$0")"
exec bun run web:client
