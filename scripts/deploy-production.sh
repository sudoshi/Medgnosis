#!/usr/bin/env bash
# Medgnosis Production Deploy Script (GC-26 / E3 fail-loud hardened)
# Snapshots previous dist, rebuilds all artifacts, restarts production services,
# enforces local + public HTTP 200 health gates, restores previous dist on failure,
# and exits non-zero whenever any verification gate fails.
#
# Usage: ./scripts/deploy-production.sh

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BACKUP_DIR="/tmp/.medgnosis-deploy-prev-dist"
LOCAL_HEALTH_URL="http://127.0.0.1:3081/health"
PUBLIC_HEALTH_URL="${MEDGNOSIS_PUBLIC_HEALTH_URL:-https://medgnosis.app/health}"
AETHERIS_HEALTH_URL="http://127.0.0.1:8010/healthz"

cd "$REPO_ROOT"

notify_failure() {
    local msg="$1"
    echo "ERROR: $msg" >&2
    local webhook_url="${DEPLOY_ALERT_WEBHOOK_URL:-}"
    if [ -z "$webhook_url" ] && [ -f "$REPO_ROOT/.env.production" ]; then
        webhook_url="$(grep -E '^(DEPLOY_ALERT_WEBHOOK_URL|EHR_SYNC_ALERT_WEBHOOK_URL)=' "$REPO_ROOT/.env.production" | head -1 | cut -d= -f2- | tr -d '"' || true)"
    fi
    if [ -n "$webhook_url" ]; then
        curl -sS -X POST -H 'Content-Type: application/json' --max-time 5 \
            -d "{\"service\":\"deploy-production\",\"severity\":\"critical\",\"message\":$(printf '%s' "$msg" | node -e 'process.stdout.write(JSON.stringify(require("fs").readFileSync(0,"utf8")))')}" \
            "$webhook_url" >/dev/null 2>&1 || true
    fi
}

backup_dist() {
    rm -rf "$BACKUP_DIR"
    mkdir -p "$BACKUP_DIR"
    [ -d "$REPO_ROOT/apps/web/dist" ] && cp -a "$REPO_ROOT/apps/web/dist" "$BACKUP_DIR/web-dist" || true
    [ -d "$REPO_ROOT/apps/api/dist" ] && cp -a "$REPO_ROOT/apps/api/dist" "$BACKUP_DIR/api-dist" || true
}

restore_dist() {
    echo "Restoring previous dist artifacts..." >&2
    if [ -d "$BACKUP_DIR/web-dist" ]; then
        rm -rf "$REPO_ROOT/apps/web/dist"
        cp -a "$BACKUP_DIR/web-dist" "$REPO_ROOT/apps/web/dist"
        chmod -R o+rX "$REPO_ROOT/apps/web/dist" 2>/dev/null || true
    fi
    if [ -d "$BACKUP_DIR/api-dist" ]; then
        rm -rf "$REPO_ROOT/apps/api/dist"
        cp -a "$BACKUP_DIR/api-dist" "$REPO_ROOT/apps/api/dist"
    fi
}

echo "=== Medgnosis Production Deploy ==="
echo "Repository: $REPO_ROOT"
echo ""

echo "[1/4] Snapshotting previous dist and building all workspaces..."
backup_dist
if ! npm run build; then
    restore_dist
    notify_failure "Production build failed; previous dist restored."
    exit 1
fi
if [ -d apps/web/dist ]; then
    find apps/web/dist -type d -exec chmod 755 {} +
    find apps/web/dist -type f -exec chmod 644 {} +
fi
echo "    Build complete."
echo ""

echo "[2/4] Restarting production services..."
sudo systemctl restart medgnosis-api
WORKER_REQUIRED=false
if systemctl cat medgnosis-worker >/dev/null 2>&1 \
    && [ "$(systemctl is-enabled medgnosis-worker 2>/dev/null || true)" != "masked" ]; then
    WORKER_REQUIRED=true
    sudo systemctl restart medgnosis-worker
else
    echo "    medgnosis-worker is unavailable or masked; API restart continues."
fi
echo "    Services restart requested."
echo ""

echo "[3/4] Waiting for local & public HTTP health gates..."
LOCAL_OK=false
for _ in $(seq 1 15); do
    if [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 "$LOCAL_HEALTH_URL" 2>/dev/null || true)" = "200" ]; then
        LOCAL_OK=true
        break
    fi
    sleep 2
done

PUBLIC_CODE="$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "$PUBLIC_HEALTH_URL" 2>/dev/null || true)"
AETHERIS_CODE="$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 "$AETHERIS_HEALTH_URL" 2>/dev/null || true)"
API_STATUS="$(systemctl is-active medgnosis-api 2>/dev/null || true)"
WORKER_STATUS="$(systemctl is-active medgnosis-worker 2>/dev/null || true)"

echo "[4/4] Verification summary:"
echo "    medgnosis-api:    $API_STATUS"
echo "    medgnosis-worker: $WORKER_STATUS"
echo "    local /health:    $LOCAL_OK"
echo "    public /health:   HTTP ${PUBLIC_CODE:-err} ($PUBLIC_HEALTH_URL)"
echo "    aetheris :8010:   HTTP ${AETHERIS_CODE:-down}"
echo ""

if [ "$API_STATUS" = "active" ] \
    && [ "$LOCAL_OK" = "true" ] \
    && [ "$PUBLIC_CODE" = "200" ] \
    && { [ "$WORKER_REQUIRED" != "true" ] || [ "$WORKER_STATUS" = "active" ]; }; then
    rm -rf "$BACKUP_DIR"
    echo "Deploy successful! Site: https://medgnosis.app"
    exit 0
fi

notify_failure "Production deploy verification failed (api=$API_STATUS worker=$WORKER_STATUS local=$LOCAL_OK public=${PUBLIC_CODE:-err}). Rolling back dist..."
restore_dist
sudo systemctl restart medgnosis-api || true
[ "$WORKER_REQUIRED" = "true" ] && sudo systemctl restart medgnosis-worker || true
echo "Deploy FAILED — rolled back dist. Inspect: journalctl -u medgnosis-api -n 50" >&2
exit 1
