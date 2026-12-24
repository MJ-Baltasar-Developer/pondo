# Pondo's Android signing key

Android installs an update only if it is signed with the same key as the app already on the phone. This key is therefore permanent. If you lose it, or its password, everyone has to uninstall Pondo to get a new version, and uninstalling erases their records.

You do this once, on your own computer. **Never share the key or password with anyone, including an AI assistant.**

## 1. Create the key
Open **Git Bash** in the project folder and run:

```bash
bash scripts/create-android-key.sh
```

Choose a new password that you use nowhere else: at least 12 letters, numbers, or `-`, `_`, `.`. Nothing shows while you type. Save it in your password manager first.

The key is saved as `pondo.p12` in the folder `pondo-signing-key` in your user folder, outside the project. The script also shows a **fingerprint**. It is not secret. You need it in step 3.

## 2. Back it up
Copy `pondo.p12` to a USB drive that you keep somewhere safe. Keep the password somewhere else, so that nobody finds both together. Do not send the key by email or chat.

## 3. Give it to GitHub
Copy the key as text. This prints nothing:

```bash
base64 -w0 ~/pondo-signing-key/pondo.p12 | clip
```

On GitHub, open the Pondo repository, then **Settings > Secrets and variables > Actions**.

| Tab | Name | Value |
| --- | --- | --- |
| Secrets | `ANDROID_KEYSTORE_BASE64` | Paste what you just copied |
| Secrets | `ANDROID_KEYSTORE_PASSWORD` | The password |
| Variables | `ANDROID_CERT_SHA256` | The fingerprint from step 1 |

Then copy any other text, so that the key leaves the clipboard. If Windows clipboard history is on, press **Windows + V** and delete the entry there too.

## 4. Check it
On GitHub, open **Actions > Build & Release Native Pondo Apps**, choose **Run workflow**, and pick the branch `fix/safe-records`, **not** `main`. On a branch it makes test files and publishes nothing.

"Check the signing key" should say "The permanent key is ready." If something is missing or wrong, the build stops there and says what.

## Good to know
- The Pondo already on phones was signed with a throwaway key. Moving to the first properly signed version needs **one last uninstall**. Save a copy first, and check that it opens somewhere else.
- After that, updates install over the old version and the records stay.
- If the key or password may have leaked, delete the GitHub secrets and ask for help before the next release.
