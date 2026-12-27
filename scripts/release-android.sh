#!/bin/bash
# Signs the Android app and puts it in the release 'android' on GitHub, where installed apps look. Run by GitHub Actions only.
set -euo pipefail
CERT=87ca6e45d0f11d7b38601497ca565c3c78f545b259eca4f18bd6c5af13cc590b # an installed app takes updates from this key only
if [ -z "${KEYSTORE:-}" ] || [ -z "${WAQFA_KEYPASS:-}" ]; then echo "::warning::Not published: the secrets WAQFA_KEYSTORE_B64 and WAQFA_KEYPASS are not set."; exit 0; fi
code=$(sed -nE "s/.*WAQFA_CODE'\) \?: '([0-9]+)'.*/\1/p" android/app/build.gradle)
version=$(sed -nE "s/.*WAQFA_NAME'\) \?: '([0-9.]+)'.*/\1/p" android/app/build.gradle)
[ -n "$code" ] && [ -n "$version" ]
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
old=0
if gh release view android >/dev/null 2>&1; then
  if gh release download android -p android.json -D "$tmp"; then old=$(node -p "require('$tmp/android.json').code"); fi
fi
if [ "$code" -le "$old" ]; then echo "Version code $code is already published"; exit 0; fi
base64 -d <<<"$KEYSTORE" > "$tmp/key.jks"
WAQFA_KEYSTORE="$tmp/key.jks" gradle -q -p android assembleRelease
apk="$tmp/Waqfa-$version.apk"; cp android/app/build/outputs/apk/release/app-release.apk "$apk"
signer=$(ls "$ANDROID_HOME"/build-tools/*/apksigner | sort -V | tail -1)
"$signer" verify --print-certs "$apk" | grep -q "SHA-256 digest: $CERT"
node -e 'const f=require("fs"),[,code,version,apk,out]=process.argv;f.writeFileSync(out,JSON.stringify({code:+code,version,file:`Waqfa-${version}.apk`,sha256:require("crypto").createHash("sha256").update(f.readFileSync(apk)).digest("hex")}))' "$code" "$version" "$apk" "$tmp/android.json"
notes="Waqfa for Android $version. Download Waqfa-$version.apk on your phone and open it. After that the app updates itself."
gh release view android >/dev/null 2>&1 || gh release create android --target "$GITHUB_SHA" --prerelease --latest=false --title "Waqfa for Android" --notes "$notes"
# The app first, then the file that names it, so nobody is sent to something that is not there yet.
gh release upload android "$apk" --clobber
gh release upload android "$tmp/android.json" --clobber
gh release edit android --prerelease --latest=false --notes "$notes"
gh release view android --json assets --jq '.assets[].name' | { grep '\.apk$' || true; } | sort -V | head -n -2 | while read -r x; do gh release delete-asset android "$x" --yes; done
