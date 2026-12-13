#!/bin/sh
set -eu
cd /usr/share/nginx/html
enabled=false
provider=
id=
if [ "${APP_ENV:-dev}" = production ] && [ "${ANALYTICS_ENABLED:-false}" = true ]; then
  echo "${GA4_MEASUREMENT_ID:-}" | grep -Eq '^G-[A-Z0-9]+$' || exit 1
  enabled=true
  id=$GA4_MEASUREMENT_ID
  provider=ga4
fi
# A policy change needs a matching client. Never silently switch to automatic consent.
[ "${ANALYTICS_CONSENT_MODE:-regional-basic}" = regional-basic ]
[ "${ANALYTICS_CONSENT_VERSION:-2}" = 2 ]
[ "${ANALYTICS_REGION_ENDPOINT:-/privacy/region}" = /privacy/region ]
[ "${ANALYTICS_REGION_POLICY_VERSION:-1}" = 1 ]
[ "${ANALYTICS_UNKNOWN_REGION:-require-consent}" = require-consent ]
[ "${ANALYTICS_OUTSIDE_PROTECTED:-auto-grant}" = auto-grant ]
case "${DEPLOYED_COMMIT:-local}$id" in *[!A-Za-z0-9-]*) exit 1 ;; esac
cat >runtime-config.json <<EOF
{"analytics":{"enabled":$enabled,"provider":"$provider","measurementId":"$id","consentMode":"regional-basic","consentVersion":2,"regionPolicy":{"policyVersion":1,"endpoint":"/privacy/region","unknownRegion":"require-consent","outsideProtectedRegions":"auto-grant"}}}
EOF
printf '{"status":"ok","commit":"%s"}\n' "${DEPLOYED_COMMIT:-local}" >health.json
