#!/usr/bin/env bash
# ==============================================================================
# Mulika Mwizi — One-Shot Production VPS Installer (Docker + Apache2 + SSL)
# Target Domain: mulika.kkdes.co.ke
# Developer: KK Dynamic Enterprise Solutions Ltd.
#
# Usage:
#   sudo bash install-vps.sh
# Optional flags:
#   sudo bash install-vps.sh --domain mulika.kkdes.co.ke --email admin@kkdes.co.ke \
#       --api-port 9891 --web-port 9892
# ==============================================================================

set -euo pipefail

DOMAIN="mulika.kkdes.co.ke"
ADMIN_EMAIL="mettoalex@gmail.com"
ADMIN_PASSWORD_DEFAULT="Digital@2026"
ADMIN_PHONE="+254700000000"
API_PORT="9891"
WEB_PORT="9892"
SKIP_SSL="false"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --domain) DOMAIN="$2"; shift 2 ;;
    --email) ADMIN_EMAIL="$2"; shift 2 ;;
    --password) ADMIN_PASSWORD_DEFAULT="$2"; shift 2 ;;
    --phone) ADMIN_PHONE="$2"; shift 2 ;;
    --api-port) API_PORT="$2"; shift 2 ;;
    --web-port) WEB_PORT="$2"; shift 2 ;;
    --skip-ssl) SKIP_SSL="true"; shift ;;
    -h|--help)
      echo "Usage: sudo bash install-vps.sh [--domain mulika.kkdes.co.ke] [--email mettoalex@gmail.com] [--password Digital@2026] [--api-port 9891] [--web-port 9892] [--skip-ssl]"
      exit 0
      ;;
    *)
      echo "Unknown option: $1"
      exit 1
      ;;
  esac
done

# 1. Require root
if [[ "$EUID" -ne 0 ]]; then
  echo "[ERROR] Please run this installer with sudo: sudo bash install-vps.sh"
  exit 1
fi

# 2. Validate TCP port range (Linux/Docker strictly require 1..65535)
validate_port() {
  local label="$1"
  local val="$2"
  if ! [[ "$val" =~ ^[0-9]+$ ]] || (( val < 1024 || val > 65535 )); then
    echo "[ERROR] Invalid ${label}: ${val}."
    echo "        Linux/Docker TCP ports MUST be between 1024 and 65535 (ports like 98991/98992 exceed 65535)."
    echo "        Use valid ports such as --api-port 9891 --web-port 9892 (the defaults)."
    exit 1
  fi
}
validate_port "API_PORT" "$API_PORT"
validate_port "WEB_PORT" "$WEB_PORT"
if [[ "$API_PORT" == "$WEB_PORT" ]]; then
  echo "[ERROR] API_PORT and WEB_PORT must be different."
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

if [[ ! -f "$SCRIPT_DIR/docker-compose.vps.yml" ]] || [[ ! -d "$SCRIPT_DIR/backend" ]] || [[ ! -d "$SCRIPT_DIR/recovery-portal" ]]; then
  echo "[ERROR] Run install-vps.sh from the Mulika Mwizi project directory containing docker-compose.vps.yml, backend/, and recovery-portal/."
  exit 1
fi

echo "=================================================================="
echo "  Mulika Mwizi — One-Shot VPS Deployment"
echo "  Domain   : https://${DOMAIN}"
echo "  API Port : 127.0.0.1:${API_PORT} (Docker -> Apache /api/)"
echo "  Web Port : 127.0.0.1:${WEB_PORT} (Docker -> Apache /)"
echo "=================================================================="

# 3. Install base packages, Apache2, Certbot & curl (tolerate unrelated third-party apt repos on shared VPS)
echo "[1/7] Checking base packages (Apache2, Certbot, curl, openssl)..."
export DEBIAN_FRONTEND=noninteractive
MISSING_PKGS=()
command -v curl >/dev/null 2>&1 || MISSING_PKGS+=(curl)
command -v openssl >/dev/null 2>&1 || MISSING_PKGS+=(openssl)
command -v apache2 >/dev/null 2>&1 || MISSING_PKGS+=(apache2)
command -v certbot >/dev/null 2>&1 || MISSING_PKGS+=(certbot python3-certbot-apache)
dpkg -s python3-certbot-apache >/dev/null 2>&1 || MISSING_PKGS+=(python3-certbot-apache)

if [[ ${#MISSING_PKGS[@]} -gt 0 ]]; then
  apt-get update -y --allow-releaseinfo-change || true
  apt-get install -y ca-certificates gnupg lsb-release "${MISSING_PKGS[@]}"
else
  echo "      Apache2, Certbot, curl & openssl already installed."
fi

# 4. Install Docker Engine & Docker Compose plugin if missing
if ! command -v docker >/dev/null 2>&1; then
  echo "[2/7] Installing Docker Engine & Docker Compose plugin..."
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/$(. /etc/os-release && echo "$ID")/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
  chmod a+r /etc/apt/keyrings/docker.gpg
  echo \
    "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/$(. /etc/os-release && echo "$ID") \
    $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | tee /etc/apt/sources.list.d/docker.list > /dev/null
  apt-get update -y --allow-releaseinfo-change || true
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  systemctl enable --now docker
else
  echo "[2/7] Docker already installed ($(docker --version))."
  if ! docker compose version >/dev/null 2>&1; then
    apt-get update -y --allow-releaseinfo-change || true
    apt-get install -y docker-compose-plugin
  fi
  systemctl enable --now docker
fi

# 5. Generate production .env (preserves existing .env if already generated)
ENV_FILE="$SCRIPT_DIR/.env"
if [[ ! -f "$ENV_FILE" ]]; then
  echo "[3/7] Generating secure production .env credentials..."
  POSTGRES_PASSWORD="$(openssl rand -hex 20)"
  ADMIN_PASSWORD="${ADMIN_PASSWORD_DEFAULT}"

  cat > "$ENV_FILE" <<EOF
APP_DOMAIN=${DOMAIN}
API_PORT=${API_PORT}
WEB_PORT=${WEB_PORT}

POSTGRES_USER=mulika_user
POSTGRES_DB=mulika_db
POSTGRES_PASSWORD=${POSTGRES_PASSWORD}

ADMIN_NAME="Mulika Mwizi Administrator"
ADMIN_EMAIL=${ADMIN_EMAIL}
ADMIN_PHONE=${ADMIN_PHONE}
ADMIN_PASSWORD=${ADMIN_PASSWORD}

CORS_ORIGINS=https://${DOMAIN},http://${DOMAIN}
ENABLE_SWAGGER=false

DEFAULT_FEE_KES=100
DEFAULT_FEE_USD=1
DEFAULT_TRIAL_DAYS=30

# Fill these in and run 'docker compose -f docker-compose.vps.yml up -d' when ready for live Daraja STK Push:
MPESA_ENV=production
MPESA_CONSUMER_KEY=
MPESA_CONSUMER_SECRET=
MPESA_SHORTCODE=
MPESA_PARTY_B=
MPESA_PASSKEY=
MPESA_TRANSACTION_TYPE=CustomerPayBillOnline
MPESA_CALLBACK_URL=https://${DOMAIN}/api/v1/billing/mpesa/callback
EOF
  chmod 600 "$ENV_FILE"
else
  echo "[3/7] Existing .env found — keeping existing database & admin credentials."
  # Ensure ports/domain stay aligned
  sed -i "s/^APP_DOMAIN=.*/APP_DOMAIN=${DOMAIN}/" "$ENV_FILE" || true
  sed -i "s/^API_PORT=.*/API_PORT=${API_PORT}/" "$ENV_FILE" || true
  sed -i "s/^WEB_PORT=.*/WEB_PORT=${WEB_PORT}/" "$ENV_FILE" || true
fi

# Load credentials for final summary
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

# 6. Build and launch Docker containers
echo "[4/7] Building and starting Mulika Mwizi Docker stack (Postgres + NestJS API + Admin/Recovery Portal)..."
docker compose -f "$SCRIPT_DIR/docker-compose.vps.yml" --env-file "$ENV_FILE" up -d --build

echo "      Waiting for backend health check on http://127.0.0.1:${API_PORT}/api/v1/health ..."
HEALTH_OK="false"
for i in $(seq 1 45); do
  if curl -fsS "http://127.0.0.1:${API_PORT}/api/v1/health" >/dev/null 2>&1; then
    HEALTH_OK="true"
    break
  fi
  sleep 2
done
if [[ "$HEALTH_OK" != "true" ]]; then
  echo "[WARN] Backend did not respond within 90s. Check logs with: docker logs mulika-backend"
else
  echo "      Backend is healthy!"
fi

# 7. Configure Apache2 VirtualHost
echo "[5/7] Configuring Apache2 reverse proxy for ${DOMAIN}..."
a2enmod proxy proxy_http headers rewrite ssl >/dev/null

VHOST_PATH="/etc/apache2/sites-available/${DOMAIN}.conf"
cat > "$VHOST_PATH" <<EOF
<VirtualHost *:80>
    ServerName ${DOMAIN}
    ServerAdmin ${ADMIN_EMAIL}

    ProxyPreserveHost On
    ProxyRequests Off

    Header always set X-Content-Type-Options "nosniff"
    Header always set X-Frame-Options "DENY"
    Header always set Referrer-Policy "strict-origin-when-cross-origin"

    ProxyPass /api/ http://127.0.0.1:${API_PORT}/api/ retry=0 timeout=60
    ProxyPassReverse /api/ http://127.0.0.1:${API_PORT}/api/

    ProxyPass / http://127.0.0.1:${WEB_PORT}/ retry=0 timeout=60
    ProxyPassReverse / http://127.0.0.1:${WEB_PORT}/

    ErrorLog \${APACHE_LOG_DIR}/${DOMAIN}-error.log
    CustomLog \${APACHE_LOG_DIR}/${DOMAIN}-access.log combined
</VirtualHost>
EOF

a2ensite "${DOMAIN}.conf" >/dev/null
apache2ctl configtest
systemctl enable --now apache2
systemctl reload apache2

# Open firewall HTTP/HTTPS if UFW is active
if command -v ufw >/dev/null 2>&1 && ufw status | grep -qi "Status: active"; then
  echo "[6/7] Allowing Apache Full (80/443) through UFW firewall..."
  ufw allow 'Apache Full' >/dev/null || ufw allow 80/tcp && ufw allow 443/tcp
else
  echo "[6/7] UFW not active; skipping firewall rule changes."
fi

# 8. Issue & install Let's Encrypt SSL certificate via Certbot
SSL_STATUS="SKIPPED"
if [[ "$SKIP_SSL" != "true" ]]; then
  echo "[7/7] Requesting Let's Encrypt SSL certificate for ${DOMAIN}..."
  if certbot --apache -d "${DOMAIN}" --non-interactive --agree-tos -m "${ADMIN_EMAIL}" --redirect; then
    SSL_STATUS="ENABLED (HTTPS Active + Auto-Renewal)"
    systemctl reload apache2
  else
    SSL_STATUS="PENDING_DNS (Point A-record of ${DOMAIN} to this VPS IP, then run: sudo certbot --apache -d ${DOMAIN})"
  fi
else
  echo "[7/7] SSL skipped (--skip-ssl)."
fi

# Save admin credentials summary cleanly
CRED_FILE="$SCRIPT_DIR/.mulika-admin-credentials.txt"
cat > "$CRED_FILE" <<EOF
Mulika Mwizi Server Deployment Summary
======================================
Admin Console URL : https://${DOMAIN}
API Health URL    : https://${DOMAIN}/api/v1/health
Admin Email       : ${ADMIN_EMAIL}
Admin Password    : ${ADMIN_PASSWORD}
Docker API Port   : 127.0.0.1:${API_PORT}
Docker Web Port   : 127.0.0.1:${WEB_PORT}
SSL Status        : ${SSL_STATUS}
EOF
chmod 600 "$CRED_FILE"

echo ""
echo "=================================================================="
echo "  MULIKA MWIZI INSTALLATION COMPLETE!"
echo "=================================================================="
echo "  Admin Dashboard : https://${DOMAIN}"
echo "  API Health      : https://${DOMAIN}/api/v1/health"
echo "  Admin Login     : ${ADMIN_EMAIL}"
echo "  Admin Password  : ${ADMIN_PASSWORD}"
echo "  SSL Status      : ${SSL_STATUS}"
echo "  Saved copy      : ${CRED_FILE}"
echo "=================================================================="
echo "  To configure live Safaricom M-Pesa Daraja STK Push later:"
echo "    nano ${ENV_FILE}"
echo "    docker compose -f ${SCRIPT_DIR}/docker-compose.vps.yml --env-file ${ENV_FILE} up -d"
echo "=================================================================="
