#!/usr/bin/env bash
# Outside check of the public names: each answers 200, still refuses indexing, and its certificate has more than 14 days left.
set -u
bad=0
for host in kiorly.com business.kiorly.com; do
  h="$(curl -fsS -D - -o /dev/null --max-time 20 "https://$host/")" || { echo "DOWN $host"; bad=1; continue; }
  grep -qi '^x-robots-tag: *noindex' <<<"$h" || { echo "INDEXABLE $host"; bad=1; }
  echo | openssl s_client -connect "$host:443" -servername "$host" 2>/dev/null | openssl x509 -noout -checkend $((14*86400)) >/dev/null || { echo "CERTIFICATE $host"; bad=1; }
done
exit $bad
