#!/bin/sh
# Creates a self-signed certificate on first start if none is mounted.
# For a trusted local certificate, generate one with mkcert into infra/nginx/certs/.
set -e
CERT_DIR=/etc/nginx/certs
mkdir -p "$CERT_DIR"
if [ ! -f "$CERT_DIR/cert.pem" ] || [ ! -f "$CERT_DIR/key.pem" ]; then
  echo "No certificate found, generating a self-signed one for ${SERVER_NAME:-localhost}"
  openssl req -x509 -nodes -newkey rsa:2048 -days 365 \
    -subj "/CN=${SERVER_NAME:-localhost}" \
    -addext "subjectAltName=DNS:${SERVER_NAME:-localhost},DNS:localhost,IP:127.0.0.1" \
    -keyout "$CERT_DIR/key.pem" -out "$CERT_DIR/cert.pem"
fi

# The HTTP to HTTPS redirect keeps the public HTTPS port (HTTPS_PORT in .env).
HTTPS_PORT="${HTTPS_PORT:-443}"
case "$HTTPS_PORT" in
  ''|*[!0-9]*) echo "HTTPS_PORT must be a number, got: $HTTPS_PORT" >&2; exit 1 ;;
esac
if [ "$HTTPS_PORT" = "443" ]; then PORT_SUFFIX=""; else PORT_SUFFIX=":$HTTPS_PORT"; fi
echo "set \$https_port_suffix \"$PORT_SUFFIX\";" > /etc/nginx/https-port.conf

exec nginx -g 'daemon off;'
