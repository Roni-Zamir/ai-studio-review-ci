#!/usr/bin/env bash
set -euo pipefail
umask 077
# Fixed preflight enums only, never command stderr, path values, or exception text.
mark() {
  local t
  t=$(mktemp /receipt/.preflight.XXXXXXXX) || return
  printf 'isolated-stock-preflight=%s\n' "$1" > "$t" || return
  mv -T -- "$t" /receipt/preflight.txt
}
step() {
  local label=$1; shift
  mark "checking:$label"
  if ! "$@"; then mark "failed:$label"; exit 66; fi
}
identity() { [[ $(id -u) -gt 0 ]]; }
private_mounts() { [[ ! -e /var/run/docker.sock && ! -e /run/docker.sock && ! -e /src/.git ]]; }
loopback_only() { [[ $(find /sys/class/net -mindepth 1 -maxdepth 1 -printf '%f\n') == lo ]]; }
ipv4_empty() { [[ $(awk 'END{print NR}' /proc/net/route) -eq 1 ]]; }
ipv6_isolated() { awk '$1 ~ /^0+$/ && $2 == "00" && $NF != "lo" {fail=1} END {exit fail}' /proc/net/ipv6_route; }
no_credential_env() {
  local names
  names=$(env | cut -d= -f1) && ! grep -Eiq 'TOKEN|PASSWORD|SECRET|CREDENTIAL|GITHUB|ACTIONS|SSH|VAULT|DOCKER_HOST' <<< "$names"
}
node_exact() { [[ $(node -v) == v22.24.0 ]]; }
python_exact() { python3 -c 'import sys; assert sys.version_info[:3]==(3,12,16)'; }
python_deps_exact() { python3 -c 'import importlib.metadata as m; assert m.version("python-pptx")=="1.0.2" and m.version("Pillow")=="13.0.0"'; }
playwright_exact() { [[ $(node /runtime/pw/node_modules/playwright/cli.js --version) == 'Version 1.64.1' ]]; }
# The host pins the Linux AMD64 Noble image by digest. Its Chromium layer
# bundles revision 1248 at version 156.0.8078.80 (both binaries).
exact_image_browser() {
  local binary=$1 digest=$2 value
  printf '%s  %s\n' "$digest" "$binary" | sha256sum --quiet -c - || return 1
  value=$("$binary" --version) || return 1
  [[ "$value" =~ ^Google[[:space:]]Chrome[[:space:]]for[[:space:]]Testing[[:space:]]156[.]0[.]8078[.]80[[:blank:]]*$ ]]
}
chromium_exact() {
  exact_image_browser /ms-playwright/chromium-1248/chrome-linux64/chrome 1bcad71ad1bff85955db13c6d8dd9f32374934d5a5cb079b526c46fb51f9bd97
}
headless_exact() {
  exact_image_browser /ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell d34f5d1962280380a576c40cd50139f11d0ed0cfb17f69dad37e8cc8fd2b73fa
}
source_exact() { ( cd /src && sha256sum --quiet -c ci/phase04a-source.sha256 ); }
step identity identity
step mount-boundary private_mounts
step loopback loopback_only
step ipv4-routes ipv4_empty
step ipv6-routes ipv6_isolated
step credential-environment no_credential_env
step scratch-home mkdir "$HOME"
step node-version node_exact
step python-version python_exact
step python-packages python_deps_exact
step playwright-version playwright_exact
step chromium-path test -x /ms-playwright/chromium-1248/chrome-linux64/chrome
step chromium-version chromium_exact
step headless-path test -x /ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell
step headless-version headless_exact
step source-integrity source_exact
mark pass

# Post-preflight diagnostic state is separate from the accepted isolation marker.
# Only fixed labels cross the receipt mount; collection/run output stays ephemeral.
progress() {
  local t
  t=$(mktemp /receipt/.progress.XXXXXXXX) || return
  printf 'isolated-stock-progress=%s\n' "$1" > "$t" || return
  mv -T -- "$t" /receipt/progress.txt
}
post_step() {
  local label=$1 rc=0; shift
  progress "checking:$label"
  "$@" || rc=$?
  if (( rc != 0 )); then progress "failed:$label"; return "$rc"; fi
}
post_step selection-file python3 /src/ci/verify-phase04a.py list-input > /work/cases.list
post_step app-workdir cd /src/apps/presentation-studio
args=(node /runtime/pw/node_modules/playwright/cli.js test '(^|/)(canvas-a11y|repair-notice-layout|geometry-announce|ops-announce|ui-chrome-labels-locale)\.spec\.cjs$' --config=playwright.config.cjs --test-list /work/cases.list --output=/work/playwright-output --reporter=/src/ci/record-phase01.cjs)
post_step collection env PHASE01_RECEIPT=/receipt/list.jsonl "${args[@]}" --list > /work/list.log 2>&1
post_step collection-parity python3 /src/ci/verify-phase04a.py list-verify /receipt/list.jsonl
# The startup checks are isolated controls, not editor test attempts. The exact
# stock runner below still starts and checks its own webServer and browser.
post_step reporter-probe node /src/ci/container-phase01-startup.cjs reporter
post_step webserver-readiness python3 /src/ci/container-phase01-server-ready.py
post_step browser-launch timeout --kill-after=2s 20s node /src/ci/container-phase01-startup.cjs browser
post_step execution env PHASE01_RECEIPT=/receipt/run.jsonl PHASE01_ACTUAL_REPORTER=1 "${args[@]}" > /work/run.log 2>&1
progress pass
