#!/usr/bin/env bash
# Build and publish the Ludo frontend to /var/www/ludo on the production VPS.
#
# Usage (from anywhere; paths are resolved from this script):
#   sudo ./deploy/deploy_web.sh              # npm ci + npm run build + publish
#   sudo ./deploy/deploy_web.sh --skip-build # publish existing dist/
#   sudo ./deploy/deploy_web.sh --skip-caddy # skip Caddy validate/reload
#
# The script:
#   - requires root so published files can be owned root:root (dirs 755/files 644);
#     if Node/npm is only available to your user, build as your user with
#     `npm ci && npm run build` and run `sudo ./deploy/deploy_web.sh --skip-build`.
#   - never edits /etc/caddy/Caddyfile and contains no secrets.
#   - validates Caddy when installed and the Caddyfile exists, and reloads it
#     only when the caddy service is active.
#
# Optional environment overrides: WEB_ROOT (default /var/www/ludo),
# CADDYFILE (default /etc/caddy/Caddyfile).

set -Eeuo pipefail
umask 022

SKIP_BUILD=0
SKIP_CADDY=0

usage() {
    cat <<'EOF'
Usage: sudo ./deploy/deploy_web.sh [OPTIONS]

Options:
  --skip-build   Publish the existing dist/ without running npm ci / npm run build
  --skip-caddy   Do not validate or reload Caddy
  -h, --help     Show this help

Environment:
  WEB_ROOT       Target directory (default: /var/www/ludo)
  CADDYFILE      Caddy config path (default: /etc/caddy/Caddyfile)
EOF
}

while [ "$#" -gt 0 ]; do
    case "$1" in
        --skip-build) SKIP_BUILD=1 ;;
        --skip-caddy) SKIP_CADDY=1 ;;
        -h|--help)
            usage
            exit 0
            ;;
        *)
            echo "error: unknown option: $1" >&2
            usage >&2
            exit 2
            ;;
    esac
    shift
done

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd -- "$SCRIPT_DIR/.." && pwd)"
WEB_ROOT="${WEB_ROOT:-/var/www/ludo}"
WEB_ROOT="${WEB_ROOT%/}"
CADDYFILE="${CADDYFILE:-/etc/caddy/Caddyfile}"

if [ -z "$WEB_ROOT" ] || [ "$WEB_ROOT" = "/" ]; then
    echo "error: refusing to use unsafe WEB_ROOT: '${WEB_ROOT:-}'" >&2
    exit 1
fi
case "$WEB_ROOT" in
    /*) ;;
    *)
        echo "error: WEB_ROOT must be an absolute path: $WEB_ROOT" >&2
        exit 1
        ;;
esac

if [ "$(id -u)" -ne 0 ]; then
    echo "error: run as root (e.g. sudo $0 ...) so $WEB_ROOT can be owned root:root." >&2
    echo "       To avoid building as root: npm ci && npm run build, then sudo $0 --skip-build" >&2
    exit 1
fi

require_cmd() {
    if ! command -v "$1" >/dev/null 2>&1; then
        echo "error: required command not found: $1" >&2
        if [ "$1" = "node" ] || [ "$1" = "npm" ]; then
            echo "       Install Node.js/npm or build as your user and run with --skip-build." >&2
        fi
        exit 1
    fi
}

cd "$APP_DIR"

if [ "$SKIP_BUILD" -eq 0 ]; then
    require_cmd node
    require_cmd npm
    if [ ! -f package-lock.json ]; then
        echo "error: package-lock.json not found in $APP_DIR" >&2
        exit 1
    fi
    echo "==> Installing dependencies (npm ci)"
    npm ci
    echo "==> Building frontend (npm run build)"
    npm run build
else
    echo "==> Skipping build (--skip-build); using existing dist/"
fi

if [ ! -f "$APP_DIR/dist/index.html" ]; then
    echo "error: build output missing: $APP_DIR/dist/index.html" >&2
    echo "       Run npm ci && npm run build (or omit --skip-build)." >&2
    exit 1
fi

# Validate Caddy before touching the live web root (without editing its config).
CADDY_CONFIG_READY=0
if [ "$SKIP_CADDY" -eq 0 ]; then
    if command -v caddy >/dev/null 2>&1 && [ -f "$CADDYFILE" ]; then
        echo "==> Validating Caddy config ($CADDYFILE)"
        caddy validate --config "$CADDYFILE" --adapter caddyfile
        CADDY_CONFIG_READY=1
    else
        echo "==> Caddy not installed or $CADDYFILE missing; skipping validation/reload"
    fi
else
    echo "==> Skipping Caddy validation/reload (--skip-caddy)"
fi

PARENT_DIR="$(dirname -- "$WEB_ROOT")"
mkdir -p -- "$PARENT_DIR"

STAGE=""
BACKUP=""
cleanup() {
    local status=$?
    if [ -n "$STAGE" ] && [ -e "$STAGE" ]; then
        rm -rf -- "$STAGE"
    fi
    if [ "$status" -ne 0 ] && [ -n "$BACKUP" ] && [ -e "$BACKUP" ] && [ ! -e "$WEB_ROOT" ]; then
        mv -- "$BACKUP" "$WEB_ROOT" 2>/dev/null || true
    fi
}
trap cleanup EXIT

echo "==> Staging files from $APP_DIR/dist"
STAGE="$(mktemp -d "$PARENT_DIR/.ludo-web.new.XXXXXX")"
cp -a "$APP_DIR/dist/." "$STAGE/"
chown -R root:root "$STAGE"
find "$STAGE" -type d -exec chmod 0755 {} +
find "$STAGE" -type f -exec chmod 0644 {} +

echo "==> Publishing to $WEB_ROOT"
if [ -e "$WEB_ROOT" ] || [ -L "$WEB_ROOT" ]; then
    BACKUP="${WEB_ROOT}.old.$$"
    rm -rf -- "$BACKUP"
    mv -- "$WEB_ROOT" "$BACKUP"
fi
if ! mv -- "$STAGE" "$WEB_ROOT"; then
    echo "error: failed to move staged build into $WEB_ROOT" >&2
    if [ -n "$BACKUP" ] && [ -e "$BACKUP" ]; then
        mv -- "$BACKUP" "$WEB_ROOT" || true
        BACKUP=""
    fi
    exit 1
fi
STAGE=""
if [ -n "$BACKUP" ]; then
    rm -rf -- "$BACKUP"
    BACKUP=""
fi
echo "==> Published $(find "$WEB_ROOT" -type f | wc -l) files to $WEB_ROOT"

if [ "$CADDY_CONFIG_READY" -eq 1 ]; then
    if command -v systemctl >/dev/null 2>&1 && systemctl is-active --quiet caddy; then
        echo "==> Reloading Caddy"
        systemctl reload caddy
        echo "==> Caddy reloaded"
    else
        echo "==> Caddy service is not active; skipping reload"
    fi
fi

echo "==> Done."
