#!/usr/bin/env bash
# Tests for the Android key and release scripts, with a throwaway key and stand-ins for the Android tools.
set -uo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
dir="$(mktemp -d)"; trap 'rm -rf "$dir"' EXIT
bad=0
expect() { # name, wanted exit code (0 or 1), wanted text, command...
  local name="$1" code="$2" text="$3" out got; shift 3
  out="$("$@" 2>&1)"; got=$?; [ $got -ne 0 ] && got=1
  if [ $got = "$code" ] && [[ "$out" == *"$text"* ]] && [[ "$out" != *"$pass"* ]]; then echo "ok   $name"; else echo "FAIL $name: $out"; bad=1; fi
}
run() { bash "$here/android-release.sh" "$@"; }
create() { printf '%s\n%s\n' "$1" "$2" | bash "$here/create-android-key.sh" "$3"; }

pass='throwaway-test-1'
expect 'refuses a short password' 1 'does not fit' create short short "$dir/a"
expect 'refuses different passwords' 1 'different' create "$pass" "${pass}2" "$dir/a"
expect 'refuses the project folder' 1 'outside the project' create "$pass" "$pass" "$here/key-test"
rmdir "$here/key-test" 2>/dev/null
expect 'creates a key' 0 'Fingerprint' create "$pass" "$pass" "$dir/a"
expect 'never overwrites a key' 1 'already a key' create "$pass" "$pass" "$dir/a"
[ "$(ls "$dir/a")" = pondo.p12 ] && echo 'ok   leaves only the key' || { echo 'FAIL leftovers'; bad=1; }
other="$(create "$pass" "$pass" "$dir/b" | sed -n 's/^Fingerprint.*: //p')"

expect 'stops without a key' 1 'ANDROID_KEYSTORE_BASE64 is missing' run check-key
export ANDROID_KEYSTORE_BASE64="$(base64 "$dir/a/pondo.p12")" ANDROID_KEYSTORE_PASSWORD="$pass"
expect 'stops without a fingerprint' 1 'ANDROID_CERT_SHA256 is missing' run check-key
export ANDROID_CERT_SHA256="$other"
expect 'stops for another key' 1 "not Pondo's permanent key" run check-key
export ANDROID_CERT_SHA256="$(openssl pkcs12 -in "$dir/a/pondo.p12" -nokeys -passin "pass:$pass" 2>/dev/null | openssl x509 -noout -fingerprint -sha256 | cut -d= -f2)"
expect 'accepts the right key' 0 'ready' run check-key
expect 'stops for a wrong password' 1 'does not open' env ANDROID_KEYSTORE_PASSWORD=wrong-password bash "$here/android-release.sh" check-key

printf 'android {\n        versionCode 1\n        versionName "1.0"\n}\n' > "$dir/build.gradle"
expect 'sets the version' 0 'Version 1.0.1 (142)' run set-version "$dir/build.gradle" 142 1.0.1
grep -q 'versionCode 142$' "$dir/build.gradle" || { echo 'FAIL version not written'; bad=1; }
echo 'versionCode = 1' > "$dir/build.gradle"
expect 'stops when the template changed' 1 'Could not set' run set-version "$dir/build.gradle" 142 1.0.1

printf '<manifest>\n\n    <application\n        android:label="x">\n    </application>\n</manifest>\n' > "$dir/manifest.xml"
expect 'lets older phones save copies' 0 'can save copies' run allow-documents "$dir/manifest.xml"
echo '<manifest><application></application></manifest>' > "$dir/manifest.xml"
expect 'stops when the manifest changed' 1 'Could not change' run allow-documents "$dir/manifest.xml"

mkdir -p "$dir/res/mipmap-hdpi" "$dir/res/values"; touch "$dir/res/mipmap-hdpi/ic_launcher_foreground.png"
echo '<color name="ic_launcher_background">#FFFFFF</color>' > "$dir/res/values/ic_launcher_background.xml"
expect 'sets the icon' 0 'Icon set in 1' run set-icon "$dir/res"
rm "$dir/res/values/ic_launcher_background.xml"
expect 'stops when the icon files changed' 1 'Could not set the icon' run set-icon "$dir/res"

export ANDROID_HOME="$dir/sdk"; tools="$ANDROID_HOME/build-tools/36.0.0"; mkdir -p "$tools"
printf '#!/usr/bin/env bash\ncp "$4" "$5"\n' > "$tools/zipalign"
cat > "$tools/apksigner" <<'TOOL'
#!/usr/bin/env bash
if [ "$1" = sign ]; then while [ "$1" != --out ]; do shift; done; cp "$3" "$2"; else echo "Signer #1 certificate SHA-256 digest: $FAKE_SIGNER"; fi
TOOL
chmod +x "$tools"/*; echo apk > "$dir/in.apk"
export FAKE_SIGNER="$(echo "$ANDROID_CERT_SHA256" | tr -d : | tr A-F a-f)"
expect 'signs' 0 'Signed and checked' run sign "$dir/in.apk" "$dir/out.apk"
FAKE_SIGNER=abc123 expect 'gives no APK when the certificate is wrong' 1 'not signed with' run sign "$dir/in.apk" "$dir/wrong.apk"
[ -f "$dir/out.apk" ] && [ ! -f "$dir/wrong.apk" ] || { echo 'FAIL wrong files'; bad=1; }
exit $bad
