#!/bin/zsh

set -euo pipefail

export PATH="$HOME/.bun/bin:$PATH"

if [[ -f ".env" ]]; then
  set -a
  source ".env"
  set +a
fi

export CLAUDE_CODE_USE_OPENAI=1
export OPENAI_BASE_URL="${OPENAI_BASE_URL:-https://api.codexzh.com/v1}"
export ANTHROPIC_MODEL="${ANTHROPIC_MODEL:-gpt-5.4}"

if [[ -z "${OPENAI_API_KEY:-}" ]]; then
  echo "请先设置 OPENAI_API_KEY，再运行本脚本。" >&2
  echo "示例：" >&2
  echo "OPENAI_API_KEY='你的密钥' ./run-codexzh.sh" >&2
  exit 1
fi

exec ./cli-dev --dangerously-skip-permissions "$@"
