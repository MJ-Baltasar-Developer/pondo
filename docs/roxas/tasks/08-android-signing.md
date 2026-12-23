# 08: Signed Android releases

Status: todo
Blocked by: 07, and the user's signing key

Fault 8, second half. Design: Chapter 3, "Android release".

## What it delivers
Every APK has the same signature and a higher version code, so updates install over the old one.

## Done when
- [ ] A short guide explains how to create the key, store it as GitHub secrets, and back it up
- [ ] The build fails when the key is missing, and no key or password appears in the logs or repo
- [ ] Running it on a branch gives a test APK and publishes nothing
- [ ] On a real phone: a second build installs over the first and the records remain
