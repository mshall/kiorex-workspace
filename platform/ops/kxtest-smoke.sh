#!/bin/bash
# read-only smoke for kx-test (never the live Clinic host)
f=0; c(){ code=$(curl -s -o /dev/null -m 15 -w '%{http_code}' "$1"); printf '%s %s\n' "$code" "$1"; [ "$code" = 200 ] || f=$((f+1)); }
for h in api.test.kiorex.com pharmacies.test.kiorly.com labs.test.kiorly.com; do c https://$h/api/v1/health/live; c https://$h/api/v1/health/ready; done
c https://passport.test.kiorex.com/.well-known/openid-configuration
for u in test.kiorex.com admin.test.kiorex.com admin.test.kiorly.com pharmacies.test.kiorly.com labs.test.kiorly.com; do c https://$u/; c https://$u/login; done
for u in test.kiorly.com/ar/ test.kiorly.com/en/; do c https://$u; done
echo "versions: $(curl -s -m 10 https://api.test.kiorex.com/api/v1/health/ready | head -c 300)"
echo "SMOKE_FAILS=$f"
