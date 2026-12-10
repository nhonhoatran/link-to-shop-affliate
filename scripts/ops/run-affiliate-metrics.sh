#!/usr/bin/env bash
set -euo pipefail

root=/opt/under30ss-affiliate
container=under30ss-affiliate-run
if [[ $# -gt 1 || ($# -eq 1 && $1 != --apply) ]]; then
  echo 'Usage: run-affiliate-metrics.sh [--apply]' >&2
  exit 64
fi
exec 9>"$root/run.lock"
flock -n 9 || { echo 'Affiliate metrics already running.' >&2; exit 75; }
image=$(cat "$root/image")
[[ $image =~ ^under30ss-api:[a-zA-Z0-9._-]+$ ]] || { echo 'Invalid worker image tag.' >&2; exit 1; }
cleanup() { docker rm -f "$container" >/dev/null 2>&1 || true; }
trap cleanup EXIT
trap 'exit 143' TERM
trap 'exit 130' INT
# An orphan from a previously interrupted process can only have this dedicated name.
cleanup
docker run --rm --name "$container" --init \
  --user 1000:1000 --read-only --cap-drop ALL --security-opt no-new-privileges:true \
  --memory 384m --cpus 1 --pids-limit 128 \
  --tmpfs /tmp:rw,noexec,nosuid,size=64m,mode=1777 \
  --env-file "$root/worker.env" \
  --mount "type=bind,src=$root/service-account.json,dst=/run/secrets/google.json,readonly" \
  --mount "type=bind,src=$root/reports,dst=/reports" \
  --env GOOGLE_SERVICE_ACCOUNT_JSON_PATH=/run/secrets/google.json \
  --env AFFILIATE_METRICS_REPORT_DIR=/reports \
  --entrypoint node "$image" dist/scripts/sync-affiliate-metrics.js "$@"
