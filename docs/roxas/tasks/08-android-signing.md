# 08: Signed Android releases

Status: built, needs the update test on a phone
Blocked by: a phone

Fault 8, second half. Design: Chapter 3, "Android release".

## What it delivers
Every APK has the same signature and a higher version code, so updates install over the old one.

## Done when
- [x] A short guide (`docs/android-signing-key.md`) explains how to create the key, store it as GitHub secrets, and back it up
- [x] The build fails when the key is missing (GitHub run 4), and no key or password is in the repo. The logs were not read.
- [x] Running it on a branch gives a test APK and publishes nothing
- [ ] On a real phone: a second build installs over the first and the records remain
