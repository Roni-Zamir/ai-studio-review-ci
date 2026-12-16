#!/usr/bin/env bash
set -euo pipefail
umask 077
[[ $(id -u) -gt 0 && ! -e /var/run/docker.sock && ! -e /run/docker.sock && ! -e /src/.git ]]
[[ $(find /sys/class/net -mindepth 1 -maxdepth 1 -printf '%f\n') == lo ]]
[[ $(awk 'END{print NR}' /proc/net/route) -eq 1 ]]
awk '$1 ~ /^0+$/ && $2 == "00" && $NF != "lo" {fail=1} END {exit fail}' /proc/net/ipv6_route
if env | cut -d= -f1 | grep -Eiq 'TOKEN|PASSWORD|SECRET|CREDENTIAL|GITHUB|ACTIONS|SSH|VAULT|DOCKER_HOST'; then exit 66; fi
mkdir "$HOME"
[[ $(node -v) == v22.24.0 ]]
python3 -c 'import sys,importlib.metadata as m; assert sys.version_info[:3]==(3,12,16) and m.version("python-pptx")=="1.0.2" and m.version("Pillow")=="13.0.0"'
[[ $(node /runtime/pw/node_modules/playwright/cli.js --version) == 'Version 1.64.1' ]]
/ms-playwright/chromium-1248/chrome-linux64/chrome --version | grep -Fq '156.0.8078.4'
/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell --version | grep -Fq '156.0.8078.4'
( cd /src; sha256sum --quiet -c ci/phase01-source.sha256 )
printf '%s\n' 'isolated-stock-preflight=pass' > /receipt/preflight.txt
python3 /src/ci/verify-phase01.py list-input > /work/cases.list
cd /src/apps/presentation-studio
args=(node /runtime/pw/node_modules/playwright/cli.js test '(^|/)benchmarks\.spec\.cjs$' --config=playwright.config.cjs --test-list /work/cases.list --reporter=/src/ci/record-phase01.cjs)
PHASE01_RECEIPT=/receipt/list.jsonl "${args[@]}" --list > /work/list.log 2>&1
python3 /src/ci/verify-phase01.py list-verify /receipt/list.jsonl
PHASE01_RECEIPT=/receipt/run.jsonl "${args[@]}" > /work/run.log 2>&1
