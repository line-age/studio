#!/usr/bin/env bash
# Gives Studio a token for the store running on this machine, as "Local developer".
#
#   frontend/scripts/local-token.sh [env file]     default: frontend/.env.local
#
# Saves it as STORE_TOKEN and never prints it. A token that still works is kept. Needs
# Docker, store started with its own Compose file, and curl. STORE_URL is store's address
# from this machine; STORE_CONTAINER names its container if Compose did not.
set -euo pipefail

ENV_FILE=${1:-$(cd "$(dirname "$0")/.." && pwd)/.env.local}
STORE_URL=${STORE_URL:-http://localhost:47110}

die() { printf '%s\n' "$*" >&2; exit 1; }

whoami_in_store() {
  printf 'Authorization: Bearer %s' "$1" | curl -fsS -H @- "$STORE_URL/me" 2>/dev/null
}

is_local_developer() {
  case "$1" in
    *'"kind":"person"'*'"name":"Local developer"'*) return 0 ;;
    *) return 1 ;;
  esac
}

curl -fsS "$STORE_URL/healthz" >/dev/null 2>&1 ||
  die "Store does not answer on $STORE_URL. Start it first."

saved=""
[ ! -f "$ENV_FILE" ] || saved=$(sed -n 's/^STORE_TOKEN=//p' "$ENV_FILE" | tail -1)
if [ -n "$saved" ] && who=$(whoami_in_store "$saved"); then
  if is_local_developer "$who"; then
    echo "STORE_TOKEN in $ENV_FILE still works as Local developer; kept."
    exit 0
  fi
  die "STORE_TOKEN in $ENV_FILE works, but as someone else. Remove that line and run this again."
fi

container=${STORE_CONTAINER:-$(docker ps -q \
  --filter label=com.docker.compose.project=store \
  --filter label=com.docker.compose.service=api | head -1)}
[ -n "$container" ] || die "No running store container found. Start store, or set STORE_CONTAINER."

token=$(docker exec -i "$container" python - <<'PY'
from lineage_store.auth import new_token
from lineage_store.cli import person
from lineage_store.config import Settings
from lineage_store.db import STORE_AGENT, Database

db = Database(Settings().database_url)
try:
    with db.write(STORE_AGENT) as conn:
        agent_id, _ = person(conn, "local_developer", "Local developer", None)
        token, digest = new_token()
        conn.execute(
            "INSERT INTO store.agent_token (agent_id, token_sha256) VALUES (%s, %s)",
            (agent_id, digest),
        )
    print(token)
finally:
    db.close()
PY
) || die "Store could not make the token. Its code may have changed; see above."

who=$(whoami_in_store "$token") || die "Store refused the token it just made."
is_local_developer "$who" || die "Store took the token, but not as Local developer."

(
  umask 077
  touch "$ENV_FILE"
  tmp=$(mktemp "$ENV_FILE.XXXXXX")
  grep -v '^STORE_TOKEN=' "$ENV_FILE" > "$tmp" || true
  [ -z "$(tail -c1 "$tmp")" ] || echo >> "$tmp"
  printf 'STORE_TOKEN=%s\n' "$token" >> "$tmp"
  mv "$tmp" "$ENV_FILE"
)
echo "A new Local developer token is in $ENV_FILE. Restart Studio to use it."
