# 08: Signed Android releases

Status: phone-free part built, not yet run on GitHub
Blocked by: the user's signing key, then 07 and a phone

Fault 8, second half. Design: Chapter 3, "Android release".

## What it delivers
Every APK has the same signature and a higher version code, so updates install over the old one.

## Done when
- [x] A short guide (`docs/android-signing-key.md`) explains how to create the key, store it as GitHub secrets, and back it up
- [ ] The build fails when the key is missing, and no key or password appears in the logs or repo (tested on this computer, not yet on GitHub)
- [ ] Running it on a branch gives a test APK and publishes nothing
- [ ] On a real phone: a second build installs over the first and the records remain
