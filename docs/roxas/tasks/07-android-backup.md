# 07: Save a Copy that works on Android

Status: built and tested on a phone, except for restoring after an uninstall
Blocked by: none

Fault 8, first half.

## What it delivers
On Android, Save a Copy writes a file to Documents and says where it is. In browsers it works as before.

## Done when
- [x] Capacitor packages are in `package.json` at fixed versions
- [x] A failed save shows an error, never a false success
- [x] On Android, Restore can pick any file and checks its contents
- [x] The offline cache is not used inside the Android app, and an old one is removed
- [ ] On a real phone: save, uninstall, reinstall, restore
