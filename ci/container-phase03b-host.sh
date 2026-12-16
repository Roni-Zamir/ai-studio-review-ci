#!/usr/bin/env bash
set -euo pipefail
umask 077
root=$(realpath "$(dirname "$0")/..")
w="${RUNNER_TEMP:?}/studio-container-phase03b"
image=mcr.microsoft.com/playwright@sha256:ee15712262f017b8157421b212b12099146645f44b1bc5c0514cbbe6a229b1d0
if [[ ${1:-} == summary ]]; then
  if python3 "$root/ci/container-phase03b-receipt.py" summary "$w/receipt" > "$w-summary.md"; then
    cat "$w-summary.md" >> "$GITHUB_STEP_SUMMARY"
  else
    printf '%s\n' 'No valid retained test-attempt receipt. Phase not qualified.' >> "$GITHUB_STEP_SUMMARY"
  fi
  exit 0
fi
[[ ${1:-} == run && $(id -u) -gt 0 && ${RUNNER_OS:-} == Linux && ${RUNNER_ARCH:-} == X64 ]]
[[ "$REVIEW_SHA" =~ ^[a-f0-9]{40}$ && $(git -C "$root" rev-parse HEAD) == "$REVIEW_SHA" && $(node -v) == v22.24.0 ]]
python3 -c 'import sys; assert sys.version_info[:3]==(3,12,16)'
mkdir "$w"; mkdir "$w/"{src,receipt,pylibs,pw}
python3 "$root/ci/container-phase03b-preflight.py" stage "$root" "$w/src"
# Public dependencies only; no user credentials or network-enabled test process.
if ! docker pull --platform linux/amd64 "$image" > "$w/image.log" 2>&1; then echo 'Pinned browser image staging failed; zero cases ran.' >&2; exit 65; fi
if ! python3 -m pip --isolated install --index-url https://pypi.org/simple --disable-pip-version-check --only-binary=:all: --target "$w/pylibs" 'python-pptx==1.0.2' 'Pillow==13.0.0' > "$w/pip.log" 2>&1; then echo 'Pinned Python package staging failed; zero cases ran.' >&2; exit 65; fi
if ! env -u NODE_AUTH_TOKEN -u NPM_TOKEN npm install --userconfig=/dev/null --prefix "$w/pw" --registry=https://registry.npmjs.org --ignore-scripts --omit=optional --no-audit --no-fund @playwright/test@1.64.1 > "$w/npm.log" 2>&1; then echo 'Pinned Playwright package staging failed; zero cases ran.' >&2; exit 65; fi
nodehome=$(dirname "$(dirname "$(realpath "$(command -v node)")")")
pyhome=$(realpath "$(python3 -c 'import sys; print(sys.prefix)')")
[[ "$nodehome" == /opt/hostedtoolcache/node/* && "$pyhome" == /opt/hostedtoolcache/Python/* ]]
uid=$(id -u); gid=$(id -g)
cid=$(docker create --pull never --platform linux/amd64 --network none --ipc private \
  --read-only --cap-drop ALL --security-opt no-new-privileges=true --user "$uid:$gid" \
  --pids-limit 512 --shm-size 512m \
  --tmpfs "/tmp:rw,nosuid,nodev,exec,mode=1777,size=1073741824" \
  --tmpfs "/work:rw,nosuid,nodev,exec,mode=0700,uid=$uid,gid=$gid,size=1073741824" \
  --tmpfs "/src/apps/presentation-studio/test-results:rw,nosuid,nodev,noexec,mode=0700,uid=$uid,gid=$gid,size=536870912" \
  --mount "type=bind,source=$w/src,target=/src,readonly" \
  --mount "type=bind,source=$nodehome,target=/runtime/node,readonly" \
  --mount "type=bind,source=$pyhome,target=/runtime/python,readonly" \
  --mount "type=bind,source=$w/pylibs,target=/runtime/pylibs,readonly" \
  --mount "type=bind,source=$w/pw,target=/runtime/pw,readonly" \
  --mount "type=bind,source=$w/receipt,target=/receipt" \
  --env HOME=/work/home --env TMPDIR=/tmp \
  --env PATH=/runtime/node/bin:/runtime/python/bin:/usr/bin:/bin \
  --env PYTHONHOME=/runtime/python --env PYTHONPATH=/runtime/pylibs --env PYTHONNOUSERSITE=1 --env LD_LIBRARY_PATH=/runtime/python/lib \
  --env NODE_PATH=/runtime/pw/node_modules --env PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
  --env CI=1 --env AI_STUDIO_AI_PROXY=0 --env AI_STUDIO_AI_DIRECT=0 \
  --entrypoint /bin/bash "$image" /src/ci/container-phase03b-inner.sh)
trap 'docker rm -f "$cid" > "$w/container-cleanup.log" 2>&1 || true' EXIT
docker inspect "$cid" > "$w/container-config.json"
python3 "$root/ci/container-phase03b-preflight.py" inspect "$w/container-config.json" "$w" "$nodehome" "$pyhome" "$image" "$uid:$gid"
rc=0; docker start --attach "$cid" > "$w/container.log" 2>&1 || rc=$?
if ! [[ $(docker inspect --format '{{.State.Running}}' "$cid") == false ]]; then
  echo 'Container did not report stopped; no receipt trusted.' >&2; exit 66
fi
marker=0
python3 "$root/ci/container-phase03b-receipt.py" marker "$w/receipt" || marker=66
progress_status=66
if [[ $marker == 0 ]]; then
  progress_status=0
  python3 "$root/ci/container-phase03b-receipt.py" progress "$w/receipt" || progress_status=66
fi
if (( rc != 0 )); then echo 'Container phase stopped; see sanitized attempt receipt if valid.' >&2; exit "$rc"; fi
[[ $marker == 0 && $progress_status == 0 ]]
python3 "$root/ci/container-phase03b-receipt.py" complete "$w/receipt"
