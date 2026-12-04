#!/usr/bin/env bash
# Kiorly Pay metrics -> CloudWatch (WS4; kx-test has no Prometheus). Runs every minute from kx-pay-metrics.timer on the jobs host.
# Reads the platform's token-scoped GET /api/v1/pay/metrics.prom (the token only opens that route) and publishes one number per metric into
# Kiorex/<env> (dimension Env), the namespace the host role may write. Alarms: infra/tofu/modules/payment_alarms.
# The token is key PAY_METRICS_TOKEN of the `platform` secret bag. It is passed to curl on stdin, never on a command line, in a file, or in a log.
# Logs carry the HTTP status and counts only. The metric list must match CLOUDWATCH_METRICS in platform/observability/payments/definitions.ts
# (platform/test/pay-observability.test.ts checks it).
. /usr/local/lib/kx/kx-lib.sh
[ "${KX_JOBS_HOST:-false}" = "true" ] || exit 0
STATE_DIR=/var/lib/kx; install -d -m 0700 "$STATE_DIR" /run/kx
LAST="$STATE_DIR/pay-metrics.last"; BODY="$(mktemp /run/kx/pay-metrics.XXXXXX)"; trap 'rm -f "$BODY"' EXIT
api="$(docker ps --filter "label=com.docker.compose.service=platform-api" --format '{{.Names}}' | head -1)"
ip="$( [ -n "$api" ] && docker inspect "$api" --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' || true)"
url="${KX_PAY_METRICS_URL:-http://${ip:-127.0.0.1}:4000/api/v1/pay/metrics.prom}"

code=000
if token="$(kx_secret_get platform | jq -r '.PAY_METRICS_TOKEN // empty')" && [ -n "$token" ]; then
  code="$(printf 'authorization: Bearer %s\n' "$token" | curl -s -m 10 -o "$BODY" -w '%{http_code}' -H @- "$url" || true)"
fi
unset token

# metric | source in the Prometheus text | reduction   (sum: add all series; max_abs: largest |value|; increase: rise since the last run, a reset counts from 0)
M="kiorly_pay_ledger_imbalance_minor|kiorly_pay_ledger_imbalance_minor|max_abs
kiorly_pay_unknown_attempts|kiorly_pay_unknown_attempts|sum
kiorly_pay_unknown_oldest_age_seconds|kiorly_pay_unknown_oldest_age_seconds|sum
kiorly_pay_webhook_invalid_signatures_increase|kiorly_pay_webhook_invalid_signatures_total|increase
kiorly_pay_payout_in_transit_oldest_age_seconds|kiorly_pay_payout_in_transit_oldest_age_seconds|sum
kiorly_pay_refunds_requested_over_24h|kiorly_pay_refunds_requested_over_24h|sum
kiorly_pay_disputes_evidence_due_soon|kiorly_pay_disputes_evidence_due_soon|sum
kiorly_pay_kill_switches_active|kiorly_pay_kill_switches_active|sum"

now="$(date -u +%FT%TZ)"; data='[]'
add() { data="$(jq -c --arg n "$1" --argjson v "$2" --arg u "$3" --arg t "$now" --arg e "$KX_ENV" '. + [{MetricName:$n, Value:$v, Unit:$u, Timestamp:$t, Dimensions:[{Name:"Env",Value:$e}]}]' <<<"$data")"; }
if [ "$code" = "200" ] && grep -q '^kiorly_pay_' "$BODY"; then
  add kiorly_pay_metrics_scrape_ok 1 Count
  while IFS='|' read -r name src red; do
    unit=Count; case "$name" in *_seconds) unit=Seconds;; *_minor) unit=None;; esac
    vals="$(awk -v m="$src" '$0 !~ /^#/ { n=$1; sub(/\{.*/, "", n); if (n==m) print $NF }' "$BODY")"
    case "$red" in
      sum)     v="$(awk '{s+=$1} END {printf "%.0f", s+0}' <<<"$vals")" ;;
      max_abs) v="$(awk '{a=$1<0?-$1:$1; if(a>m)m=a} END {printf "%.0f", m+0}' <<<"$vals")" ;;
      increase)
        cur="$(awk '{s+=$1} END {printf "%.0f", s+0}' <<<"$vals")"; prev="$(cat "$LAST" 2>/dev/null || echo "$cur")"
        v=$(( cur >= prev ? cur - prev : cur )); printf '%s' "$cur" > "$LAST" ;;
    esac
    add "$name" "$v" "$unit"
  done <<<"$M"
else
  add kiorly_pay_metrics_scrape_ok 0 Count
fi
case "$KX_PROVIDER" in
  aws) aws cloudwatch put-metric-data --namespace "Kiorex/${KX_ENV}" --metric-data "$data" ;;
  *) kx_log "pay metrics: provider $KX_PROVIDER has no publisher yet (Huawei AOM unverified)"; exit 0 ;;
esac
kx_log "pay metrics: http=$code published=$(jq length <<<"$data")"
