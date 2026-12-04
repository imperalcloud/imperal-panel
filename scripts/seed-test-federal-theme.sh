#!/usr/bin/env bash
# Seeds a `test-federal` agency in the Auth Gateway with a deliberately
# high-contrast palette. Used by tests/visual/ Playwright specs as the
# "federal canary" theme — a palette chosen to be hue- and luminance-
# distant from Imperal defaults so any residual hardcoded Tailwind colour
# class produces a visible diff.
#
# Idempotent: re-running replaces the theme in place.
#
# Required env:
#   SERVICE_TOKEN — admin-scope token for Auth GW
#   AUTH_GW_URL   — e.g. https://auth.imperal.io  (default)

set -euo pipefail

: "${SERVICE_TOKEN:?SERVICE_TOKEN not set}"
AUTH_GW_URL="${AUTH_GW_URL:-https://auth.imperal.io}"

# Step 1: create agency if missing.
curl -sf -X POST "$AUTH_GW_URL/v1/agencies" \
  -H "X-Service-Token: $SERVICE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"agency_id":"test-federal","display_name":"Test Federal (QA fixture)"}' \
  2>&1 || echo "(agency POST failed, likely already exists — continuing)"

echo ""

# Step 2: set the theme.
curl -sf -X PUT "$AUTH_GW_URL/v1/agencies/test-federal/theme" \
  -H "X-Service-Token: $SERVICE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "colors": {
      "primary":   {"light":"#1b4332","dark":"#52b788"},
      "accent":    {"light":"#fdd835","dark":"#fff59d"},
      "surface-0": {"light":"#fefefe","dark":"#0d0d0d"},
      "surface-1": {"light":"#f5f5f4","dark":"#1a1a1a"},
      "surface-2": {"light":"#e7e5e4","dark":"#262626"},
      "text":      {"light":"#0f172a","dark":"#f8fafc"},
      "danger":    {"light":"#c62828","dark":"#ef5350"}
    },
    "density": "default",
    "radius":  "default"
  }'

echo ""
echo "test-federal theme seeded at $AUTH_GW_URL/v1/agencies/test-federal/theme"
