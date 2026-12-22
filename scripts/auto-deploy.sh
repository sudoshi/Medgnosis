#!/usr/bin/env bash
# Medgnosis Auto-Deploy Daemon (GC-26 / E3 fail-loud hardened)
# Watches for source changes, backs up previous dist artifacts before building,
# rebuilds/restarts production services, verifies local + public HTTP 200 health,
# rolls back previous dist on health failure, and emits operator alerts on errors.
#
# Usage: runs as systemd service (medgnosis-auto-deploy.service)

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
HASH_FILE="/tmp/.medgnosis-last-deploy-hash"
LOCK_FILE="/tmp/.medgnosis-deploy.lock"
BACKUP_DIR="/tmp/.medgnosis-prev-dist"
INTERVAL=60
HEALTH_URL="http://127.0.0.1:3081/health"
PUBLIC_HEALTH_URL="${MEDGNOSIS_PUBLIC_HEALTH_URL:-https://medgnosis.app/health}"

cd "$REPO_ROOT"

log() { echo "[$(date '+%H:%M:%S')] $*"; }

notify_failure() {
    local msg="$1"
    log "ERROR: $msg"
    command -v logger >/dev/null 2>&1 && logger -t medgnosis-auto-deploy -p user.err "$msg" || true

    local webhook_url="${DEPLOY_ALERT_WEBHOOK_URL:-}"
    if [ -z "$webhook_url" ] && [ -f "$REPO_ROOT/.env.production" ]; then
        webhook_url="$(grep -E '^(DEPLOY_ALERT_WEBHOOK_URL|EHR_SYNC_ALERT_WEBHOOK_URL)=' "$REPO_ROOT/.env.production" | head -1 | cut -d= -f2- | tr -d '"' || true)"
    fi
    if [ -n "$webhook_url" ]; then
        curl -sS -X POST -H 'Content-Type: application/json' --max-time 5 \
            -d "{\"service\":\"medgnosis-auto-deploy\",\"severity\":\"critical\",\"message\":$(printf '%s' "$msg" | node -e 'process.stdout.write(JSON.stringify(require("fs").readFileSync(0,"utf8")))')}" \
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

compute_hash() {
    find apps/api/src apps/web/src packages/shared/src packages/db/src \
        -type f \( -name '*.ts' -o -name '*.tsx' -o -name '*.css' -o -name '*.html' \) \
        -newer "$HASH_FILE" 2>/dev/null | head -1
}

deploy() {
    log "Changes detected — backing up dist and rebuilding..."

    if [ -f "$LOCK_FILE" ]; then
        log "Deploy already in progress, skipping."
        return
    fi
    touch "$LOCK_FILE"
    trap 'rm -f "$LOCK_FILE"' RETURN

    backup_dist

    if sudo -u smudoshi npm run build --silent 2>&1; then
        log "Build succeeded. Restarting services..."
        chmod -R o+rX "$REPO_ROOT/apps/web/dist" 2>/dev/null || true
        /usr/bin/systemctl restart medgnosis-api
        WORKER_REQUIRED=""
        if systemctl cat medgnosis-worker >/dev/null 2>&1 \
            && [ "$(systemctl is-enabled medgnosis-worker 2>/dev/null || true)" != "masked" ]; then
            WORKER_REQUIRED=1
            if ! /usr/bin/systemctl restart medgnosis-worker; then
                notify_failure "medgnosis-worker restart failed during auto-deploy."
            fi
        fi

        LOCAL_OK=""
        for _ in $(seq 1 15); do
            if [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 "$HEALTH_URL" 2>/dev/null || true)" = "200" ]; then
                LOCAL_OK=1; break
            fi
            sleep 2
        done

        PUBLIC_CODE="$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "$PUBLIC_HEALTH_URL" 2>/dev/null || true)"
        API_STATUS="$(systemctl is-active medgnosis-api 2>/dev/null || true)"
        WORKER_STATUS="$(systemctl is-active medgnosis-worker 2>/dev/null || true)"

        if [ -n "$LOCAL_OK" ] && [ "$PUBLIC_CODE" = "200" ] && { [ -z "$WORKER_REQUIRED" ] || [ "$WORKER_STATUS" = "active" ]; }; then
            touch "$HASH_FILE"
            log "Deploy complete — local=200 public=$PUBLIC_CODE API=$API_STATUS Worker=$WORKER_STATUS"
        else
            notify_failure "Post-restart health gate failed (local=${LOCAL_OK:-fail} public=${PUBLIC_CODE:-err} API=$API_STATUS Worker=$WORKER_STATUS). Restoring previous dist..."
            restore_dist
            /usr/bin/systemctl restart medgnosis-api || true
            [ -n "$WORKER_REQUIRED" ] && /usr/bin/systemctl restart medgnosis-worker || true
        fi
    else
        restore_dist
        notify_failure "Build FAILED — previous dist preserved; services not restarted."
    fi
}

[ -f "$HASH_FILE" ] || touch "$HASH_FILE"

log "Auto-deploy daemon started (interval=${INTERVAL}s)"
log "Repository: $REPO_ROOT"
log "Watching: apps/api/src, apps/web/src, packages/shared/src, packages/db/src"

while true; do
    CHANGED=$(compute_hash)
    if [ -n "$CHANGED" ]; then
        deploy
    fi
    sleep "$INTERVAL"
done
