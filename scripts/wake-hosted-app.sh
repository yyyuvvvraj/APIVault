#!/usr/bin/env bash
# Wait for the hosted app to answer its readiness check.
#
# The hosted beta runs on a free instance that sleeps when idle. While it is
# asleep, Render's edge can answer shared CI addresses with HTTP 429 instead of
# waiting for the instance to start, so 429 and 5xx are treated as "not awake
# yet" until the deadline. Any other HTTP error is a real fault and fails now.
#
# Exit codes: 0 ready, 1 fault or timeout, 75 when every answer said the
# instance is asleep and Render refused to wake it for this address.
set -Eeuo pipefail

base="${1:-${APIVAULT_BASE_URL:?Pass the hosted origin or set APIVAULT_BASE_URL}}"
base="${base%/}"
deadline_seconds="${WAKE_DEADLINE_SECONDS:-420}"
interval_seconds="${WAKE_INTERVAL_SECONDS:-30}"
url="$base/api/health/ready"

headers="$(mktemp)"
trap 'rm -f "$headers"' EXIT

header() {
  awk -v name="$1" 'BEGIN { FS = ": *" } tolower($1) == name { sub(/\r$/, "", $2); value = $2 } END { print value }' "$headers"
}

attempt=0
only_asleep=1
while :; do
  attempt=$((attempt + 1))
  : > "$headers"
  status="$(curl --silent --show-error --output /dev/null --dump-header "$headers" \
    --connect-timeout 10 --max-time 90 --write-out '%{http_code}' "$url")" || status="000"

  if [[ "$status" == "200" ]]; then
    echo "Hosted app is awake after ${SECONDS}s (attempt $attempt)."
    exit 0
  fi

  retry_after="$(header retry-after)"
  [[ "$status" == "429" && "$(header x-render-routing)" == "hibernate-rate-limited" ]] || only_asleep=0
  echo "Attempt $attempt: HTTP $status (retry-after='${retry_after}' x-render-routing='$(header x-render-routing)' cf-ray='$(header cf-ray)')." >&2

  case "$status" in
    000|408|425|429|5??) ;;
    *) echo "::error::$url returned HTTP $status, which waiting will not fix." >&2; exit 1 ;;
  esac

  delay="$interval_seconds"
  if [[ "$retry_after" =~ ^[0-9]{1,4}$ ]] && (( 10#$retry_after > delay )); then delay=$((10#$retry_after)); fi
  if (( SECONDS + delay > deadline_seconds )); then
    if (( only_asleep )); then
      echo "The app is asleep and Render would not wake it for this address within ${deadline_seconds}s." >&2
      exit 75
    fi
    echo "::error::Hosted app was not ready within ${deadline_seconds}s (last status: HTTP $status)." >&2
    exit 1
  fi
  sleep "$delay"
done
