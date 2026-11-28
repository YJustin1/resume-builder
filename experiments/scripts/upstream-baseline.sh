#!/bin/bash
# E8: behavioural baseline against the upstream app's local dev server (in-memory PGlite).
# Sign up a synthetic account, save a resume, make two variants (Security, Cloud) from it, correct the
# shared wording in one place, and observe what the other documents contain.
set -u
B=${B:-http://127.0.0.1:5199/api}
J=$(mktemp -d)/cookies
c() { curl -s -b "$J" -c "$J" -H 'content-type: application/json' -H "origin: ${B%/api}" "$@"; }
OLD='Reviewed alert patterns to identify suspicious requests.'
NEW='Investigated suspicious requests using alert telemetry.'
resume() { printf '{"basics":{"name":"Sample Candidate"},"work":[{"name":"Northwind Lab","position":"Research Intern","highlights":["%s"]}]}' "$1"; }

echo "signup:   $(c -o /dev/null -w '%{http_code}' -X POST $B/auth/signup -d '{"email":"sample@example.com","password":"synthetic-pass-123","username":"samplecandidate"}')"
echo "session:  $(c $B/auth/session | head -c 160)"
echo "save base:$(c -o /dev/null -w '%{http_code}' -X PUT $B/account/resume -d "{\"resume\":$(resume "$OLD")}")"
echo "variant security: $(c -X POST $B/resume/variants -d '{"name":"Security"}' | head -c 120)"
echo "variant cloud:    $(c -X POST $B/resume/variants -d '{"name":"Cloud"}' | head -c 120)"
echo "save security with corrected wording: $(c -o /dev/null -w '%{http_code}' -X PUT $B/resume/variants/security -d "{\"resume\":$(resume "$NEW")}")"
for s in security cloud; do
  echo "$s highlight now: $(c $B/resume/variants/$s | python3 -c 'import json,sys;print(json.load(sys.stdin)["resume"]["work"][0]["highlights"])')"
done
echo "base highlight now: $(c $B/editor/resume | python3 -c 'import json,sys;d=json.load(sys.stdin);print(d.get("resume",{}).get("work",[{}])[0].get("highlights"))' 2>&1 | head -c 200)"
echo "save base with corrected wording: $(c -o /dev/null -w '%{http_code}' -X PUT $B/account/resume -d "{\"resume\":$(resume "$NEW")}")"
echo "cloud after base corrected: $(c $B/resume/variants/cloud | python3 -c 'import json,sys;print(json.load(sys.stdin)["resume"]["work"][0]["highlights"])')"
echo "delete base work entry used by variants -> save base with work []: $(c -o /dev/null -w '%{http_code}' -X PUT $B/account/resume -d '{"resume":{"basics":{"name":"Sample Candidate"},"work":[]}}')"
echo "cloud still has: $(c $B/resume/variants/cloud | python3 -c 'import json,sys;print(json.load(sys.stdin)["resume"]["work"])')"
