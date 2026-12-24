#!/usr/bin/env bash
# Steps of the Android release build. Never prints the key or its password.
#   check-key                   stop unless the permanent key is there, opens, and is the right one
#   set-version <file> <n> <v>  put version code n and version name v in build.gradle
#   allow-documents <file>      let Android 8 to 10 save copies in Documents; newer ones need nothing
#   set-icon <res folder>      use Pondo's icon; Android draws the foreground on the background colour
#   sign <unsigned> <signed>    sign the APK and check the certificate in the result
# check-key and sign need ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD and ANDROID_CERT_SHA256.
set -euo pipefail

fail() { echo "::error::$1" >&2; exit 1; }
plain() { tr -d ': \r\n' | tr 'A-F' 'a-f'; }

open_key() {
  for name in ANDROID_KEYSTORE_BASE64 ANDROID_KEYSTORE_PASSWORD ANDROID_CERT_SHA256; do
    [ -n "${!name:-}" ] || fail "$name is missing. See docs/android-signing-key.md. Pondo is never signed with a throwaway key."
  done
  export ANDROID_KEYSTORE_PASSWORD
  expected="$(printf %s "$ANDROID_CERT_SHA256" | plain)"
  [[ "$expected" =~ ^[0-9a-f]{64}$ ]] || fail "ANDROID_CERT_SHA256 is not a SHA-256 fingerprint."
  work="$(mktemp -d)"
  trap 'rm -rf "$work"' EXIT
  printf %s "$ANDROID_KEYSTORE_BASE64" | base64 -d > "$work/key.p12" 2>/dev/null || fail "ANDROID_KEYSTORE_BASE64 is damaged."
  openssl pkcs12 -in "$work/key.p12" -nokeys -passin env:ANDROID_KEYSTORE_PASSWORD -out "$work/cert.pem" 2>/dev/null ||
    fail "The key does not open with ANDROID_KEYSTORE_PASSWORD."
  actual="$(openssl x509 -in "$work/cert.pem" -noout -fingerprint -sha256 | cut -d= -f2 | plain)"
  [ "$actual" = "$expected" ] || fail "This is not Pondo's permanent key. Phones would refuse the update."
}

case "${1:-}" in
  check-key)
    open_key
    echo "The permanent key is ready."
    ;;
  set-version)
    file="$2" code="$3" name="$4"
    [[ "$code" =~ ^[1-9][0-9]*$ ]] || fail "Bad version code."
    [[ "$name" =~ ^[0-9]+(\.[0-9]+)*$ ]] || fail "Bad version name."
    sed -i -E "s/^( *versionCode ).*/\1$code/; s/^( *versionName ).*/\1\"$name\"/" "$file"
    # A new Capacitor template could write these lines in another way. Then stop, not ship version 1 again.
    grep -qE "^ *versionCode $code\$" "$file" && grep -qF "versionName \"$name\"" "$file" || fail "Could not set the version in $file."
    echo "Version $name ($code)"
    ;;
  allow-documents)
    file="$2"
    for name in READ WRITE; do
      line="    <uses-permission android:name=\"android.permission.${name}_EXTERNAL_STORAGE\" android:maxSdkVersion=\"29\" />"
      sed -i "s|^</manifest>|$line\n</manifest>|" "$file"
    done
    sed -i 's|<application$|<application\n        android:requestLegacyExternalStorage="true"|' "$file"
    [ "$(grep -c '_EXTERNAL_STORAGE" android:maxSdkVersion="29"' "$file")" = 2 ] &&
      [ "$(grep -c 'requestLegacyExternalStorage="true"' "$file")" = 1 ] || fail "Could not change $file."
    echo "Android 8 to 10 can save copies."
    ;;
  set-icon)
    root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
    count=0
    for dir in "$2"/mipmap-*dpi; do
      [ -f "$dir/ic_launcher_foreground.png" ] || continue
      cp "$root/public/pondo-icon-192.png" "$dir/ic_launcher.png"
      cp "$root/public/pondo-icon-192.png" "$dir/ic_launcher_round.png"
      cp "$root/android-icon/foreground.png" "$dir/ic_launcher_foreground.png"
      count=$((count + 1))
    done
    colour="$2/values/ic_launcher_background.xml"
    [ -f "$colour" ] && sed -i -E 's/(name="ic_launcher_background">)#[0-9A-Fa-f]+/\1#0A5C36/' "$colour"
    [ "$count" -gt 0 ] && grep -q '#0A5C36' "$colour" || fail "Could not set the icon in $2."
    echo "Icon set in $count sizes."
    ;;
  sign)
    open_key
    tools="$(ls -d "$ANDROID_HOME"/build-tools/* | grep -E '/[0-9.]+$' | sort -V | tail -1)"
    "$tools/zipalign" -p -f 4 "$2" "$work/aligned.apk"
    "$tools/apksigner" sign --ks "$work/key.p12" --ks-type PKCS12 --ks-key-alias pondo \
      --ks-pass env:ANDROID_KEYSTORE_PASSWORD --out "$work/signed.apk" "$work/aligned.apk"
    signer="$("$tools/apksigner" verify --print-certs "$work/signed.apk" | sed -nE 's/.*certificate SHA-256 digest: *([0-9a-f]+).*/\1/p' | sort -u)"
    [ "$signer" = "$expected" ] || fail "The APK is not signed with Pondo's permanent key."
    mv "$work/signed.apk" "$3"
    echo "Signed and checked: $3"
    ;;
  *) fail "Unknown step." ;;
esac
