#!/usr/bin/env bash
# Installs (or updates) the Kiorly Pay metrics publisher on a running kx host, from a laptop with the environment's AWS profile.
# Not part of cloud-init on purpose: host files are embedded in EC2 user data, which is limited to 16 KB and already close to it.
# Usage: infra/tofu/deploy/pay-metrics/install.sh <instance-id> [region]      Prints the SSM command id and the result; never a secret.
set -euo pipefail
id="$1"; region="${2:-eu-central-1}"; d="$(cd "$(dirname "$0")" && pwd)"
b64() { gzip -9c "$d/$1" | base64 | tr -d '\n'; }
cmd="set -e; install -d -m 0755 /usr/local/lib/kx
echo $(b64 kx-pay-metrics.sh) | base64 -d | gunzip > /usr/local/lib/kx/kx-pay-metrics.sh; chmod 0755 /usr/local/lib/kx/kx-pay-metrics.sh
echo $(b64 kx-pay-metrics.service) | base64 -d | gunzip > /etc/systemd/system/kx-pay-metrics.service
echo $(b64 kx-pay-metrics.timer) | base64 -d | gunzip > /etc/systemd/system/kx-pay-metrics.timer
systemctl daemon-reload; systemctl enable --now kx-pay-metrics.timer; systemctl start kx-pay-metrics.service || true
systemctl is-active kx-pay-metrics.timer; journalctl -u kx-pay-metrics -n 3 --no-pager -o cat"
cid="$(aws ssm send-command --region "$region" --instance-ids "$id" --document-name AWS-RunShellScript --comment kx-pay-metrics-install \
  --parameters "$(jq -n --arg c "$cmd" '{commands:[$c]}')" --query Command.CommandId --output text)"
echo "ssm command $cid"
aws ssm wait command-executed --region "$region" --command-id "$cid" --instance-id "$id" || true
aws ssm get-command-invocation --region "$region" --command-id "$cid" --instance-id "$id" --query '[Status,StandardOutputContent,StandardErrorContent]' --output text
