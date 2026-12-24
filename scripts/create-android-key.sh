#!/usr/bin/env bash
# Creates Pondo's permanent Android signing key. Run it yourself, once. See docs/android-signing-key.md.
# Usage: bash scripts/create-android-key.sh [folder]
set -euo pipefail
umask 077

folder="${1:-$HOME/pondo-signing-key}"
repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
mkdir -p "$folder"
cd "$folder"
case "$(pwd)/" in "$repo"/*) echo "Choose a folder outside the project, so the key can never be committed." >&2; exit 1 ;; esac
if [ -e pondo.p12 ]; then echo "There is already a key in $(pwd). Nothing was changed." >&2; exit 1; fi

read -rsp 'New password (at least 12 letters, numbers or - _ . characters): ' PONDO_KEY_PASSWORD; echo
if ! [[ "$PONDO_KEY_PASSWORD" =~ ^[A-Za-z0-9_.-]{12,}$ ]]; then echo "That password does not fit the rule. Nothing was created." >&2; exit 1; fi
read -rsp 'Type it again: ' again; echo
if [ "$again" != "$PONDO_KEY_PASSWORD" ]; then echo "The passwords are different. Nothing was created." >&2; exit 1; fi
export PONDO_KEY_PASSWORD

trap 'rm -f key.tmp cert.tmp config.tmp p12.tmp' EXIT
printf '[req]\nprompt = no\ndistinguished_name = dn\n[dn]\nCN = Pondo\n' > config.tmp
# About 30 years. Android needs the same key for as long as the app gets updates.
openssl req -x509 -newkey rsa:4096 -sha256 -days 10950 -config config.tmp -keyout key.tmp -out cert.tmp -passout env:PONDO_KEY_PASSWORD 2>/dev/null
openssl pkcs12 -export -name pondo -inkey key.tmp -in cert.tmp -out p12.tmp -passin env:PONDO_KEY_PASSWORD -passout env:PONDO_KEY_PASSWORD
fingerprint="$(openssl x509 -in cert.tmp -noout -fingerprint -sha256 | cut -d= -f2)"
mv p12.tmp pondo.p12

echo
echo "Key created: $(pwd)/pondo.p12"
echo "Fingerprint (not secret): $fingerprint"
