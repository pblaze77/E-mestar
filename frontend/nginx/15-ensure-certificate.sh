#!/bin/sh
# Ako certifikat nije postavljen (razvoj), stvara samopotpisani certifikat za localhost
# i adrese iz varijable CERT_HOSTS (npr. IP računala za pristup s mobitela).
set -eu

CERT_DIR=/etc/nginx/certs
if [ -f "$CERT_DIR/fullchain.pem" ] && [ -f "$CERT_DIR/privkey.pem" ]; then
    echo "ERez: koristi se postojeći TLS certifikat iz $CERT_DIR"
    exit 0
fi

if [ "${HTTP_MODE:-serve}" = "redirect" ]; then
    echo "ERez: u produkciji (HTTP_MODE=redirect) certifikat mora biti postavljen u $CERT_DIR (fullchain.pem, privkey.pem)" >&2
    exit 1
fi

SAN="DNS:localhost,IP:127.0.0.1"
for h in $(echo "${CERT_HOSTS:-}" | tr ',' ' '); do
    case "$h" in
        *[!0-9.]*) SAN="$SAN,DNS:$h" ;;
        *) SAN="$SAN,IP:$h" ;;
    esac
done

mkdir -p "$CERT_DIR"
openssl req -x509 -nodes -newkey rsa:2048 -days 365 \
    -keyout "$CERT_DIR/privkey.pem" -out "$CERT_DIR/fullchain.pem" \
    -subj "/CN=localhost/O=ERez razvoj" -addext "subjectAltName=$SAN" 2>/dev/null
echo "ERez: stvoren samopotpisani certifikat ($SAN)"
