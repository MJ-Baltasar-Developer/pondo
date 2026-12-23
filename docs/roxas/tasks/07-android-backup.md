# 07: Save a Copy that works on Android

Status: todo
Blocked by: 03, and the phone test in /roxas:test

Fault 8, first half.

## What it delivers
On Android, Save a Copy writes a file to Documents and says where it is. In browsers it works as before.

## Done when
- [ ] Capacitor packages are in `package.json` at fixed versions
- [ ] A failed save shows an error, never a false success
- [ ] On Android, Restore can pick any file and checks its contents
- [ ] The offline cache is not used inside the Android app, and an old one is removed
- [ ] On a real phone: save, uninstall, reinstall, restore
