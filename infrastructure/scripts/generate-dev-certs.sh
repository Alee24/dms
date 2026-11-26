#!/usr/bin/env bash
set -euo pipefail

# Generate local development self-signed TLS certificates for Nginx testing.
# In production, replace with Let's Encrypt / CA-issued certificates.
CERT_DIR="$(cd "$(dirname "$0")/.." && pwd)/certs"
mkdir -p "$CERT_DIR"

openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout "$CERT_DIR/privkey.pem" \
  -out "$CERT_DIR/fullchain.pem" \
  -subj "/CN=localhost/O=KK Dynamic Enterprise Solutions Ltd./OU=DMS"

echo "Generated self-signed dev TLS certificate in $CERT_DIR"
