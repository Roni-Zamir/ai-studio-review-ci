#!/usr/bin/env bash
set -euo pipefail
umask 077
root=$(realpath "$(dirname "$0")/..")
work="${RUNNER_TEMP:?}/studio-phase-01"
if [[ ${1:-} == setup ]]; then
  mkdir "$work"
  python3 -m venv "$work/venv"
  "$work/venv/bin/python3" -m pip install --disable-pip-version-check 'python-pptx==1.0.2' 'Pillow==13.0.0' > "$work/pip.log" 2>&1
  npm install --prefix "$work/pw" --ignore-scripts --omit=optional --no-audit --no-fund @playwright/test@1.64.1 > "$work/npm.log" 2>&1
  PLAYWRIGHT_BROWSERS_PATH="$work/browsers" node "$work/pw/node_modules/playwright/cli.js" install chromium --with-deps > "$work/chromium.log" 2>&1
  node "$work/pw/node_modules/playwright/cli.js" --version | grep -Fx 'Version 1.64.1'
  "$work/browsers/chromium-1248/chrome-linux64/chrome" --version | grep -F '156.0.8078.4'
  "$work/browsers/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell" --version | grep -F '156.0.8078.4'
  exit 0
fi
if [[ ${1:-} == summary ]]; then
  if [[ -s "$work/run.jsonl" ]]; then
    python3 "$root/ci/verify-phase01.py" summary "$work/run.jsonl" > "$work/summary.md"
    cat "$work/summary.md" >> "$GITHUB_STEP_SUMMARY"
  else printf '%s\n' 'Phase 1: no retained test-attempt receipt. Not qualified.' >> "$GITHUB_STEP_SUMMARY"; fi
  exit 0
fi
[[ ${1:-} == run && "$work" != /tmp/* && "$root" != /tmp/* ]]
[[ $(node --version) == v22.24.0 ]]
"$work/venv/bin/python3" -c 'import sys,importlib.metadata as m; assert sys.version_info[:3]==(3,12,16) and m.version("python-pptx")=="1.0.2" and m.version("Pillow")=="13.0.0"'
mkdir "$work/home" "$work/tmp"
python3 "$root/ci/verify-phase01.py" list-input > "$work/cases.list"
nodebin=$(dirname "$(realpath "$(command -v node)")")
unshare -Urnmp --fork --kill-child=SIGKILL bash -euo pipefail -c '
  mount --make-rprivate /
  mount --bind "$2/tmp" /tmp
  ip link set lo up
  [[ $(ip -o link show up | wc -l) -eq 1 && -z $(ip route) && -z $(ip -6 route) ]]
  cd "$1/apps/presentation-studio"
  clean=(env -i HOME="$2/home" PATH="$2/venv/bin:$3:/usr/bin:/bin" CI=1 NODE_PATH="$2/pw/node_modules" PLAYWRIGHT_BROWSERS_PATH="$2/browsers" AI_STUDIO_AI_PROXY=0 AI_STUDIO_AI_DIRECT=0)
  args=(node "$2/pw/node_modules/playwright/cli.js" test "(^|/)benchmarks\.spec\.cjs$" --config=playwright.config.cjs --test-list "$2/cases.list" --reporter="$1/ci/record-phase01.cjs")
  "${clean[@]}" PHASE01_RECEIPT="$2/list.jsonl" "${args[@]}" --list > "$2/list.log" 2>&1
  python3 "$1/ci/verify-phase01.py" list-verify "$2/list.jsonl"
  "${clean[@]}" PHASE01_RECEIPT="$2/run.jsonl" "${args[@]}" > "$2/run.log" 2>&1
' bash "$root" "$work" "$nodebin"
