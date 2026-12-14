#!/bin/bash
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then
  echo 'Node.js 22.12 이상이 필요합니다. https://nodejs.org/ 에서 LTS를 설치하세요.'
  read -r -p "엔터를 누르면 닫힙니다."
  exit 1
fi
node scripts/launch.mjs
