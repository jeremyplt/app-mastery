#!/usr/bin/env bash
# Lancé toutes les 15 minutes par Harness Maxxing : vues des posts des élèves,
# brouillons de leurs demandes de retour, analyses de leurs formats pour
# /admin/retours. Rien n'est envoyé. Les clés restent dans le coffre et ne sont
# données qu'à ce processus ; Claude ne reçoit que son propre accès.
set -euo pipefail
cd "$(dirname "$0")/../.."

exec 9>/run/lock/suivi-eleves.lock
flock -n 9 || exit 0

export PATH="/root/.local/bin:/usr/local/bin:$PATH"
for name in NEXT_PUBLIC_SUPABASE_URL SUPABASE_SERVICE_ROLE_KEY YOUTUBE_API_KEY; do
  value=$(maxxing keys get "$name")
  export "$name=$value"
done
CLAUDE_CODE_OAUTH_TOKEN=$(python3 -c 'import sys; sys.path.insert(0, "/opt/claude-maxxing/server"); from maxxing import config; print(config.get_secret("claude_oauth_token") or "")')
export CLAUDE_CODE_OAUTH_TOKEN

exec node_modules/.bin/tsx scripts/suivi/cli.ts "${1:-run}" "${@:2}"
