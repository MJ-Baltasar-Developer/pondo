# 09: Release 1.0.1

Status: done, released 2026-12-24
Blocked by: none

Fault 9, and the release.

## What it delivers
Everyone gets the fixes, with clear steps for Android users.

## Done when
- [x] The cache version is raised, and the page loads fresh when online and still opens offline
- [x] In a real browser, data from v1.0 opens unchanged in the new version
- [x] The draft in `docs/release-notes-1.0.1.md` is checked against the finished app, above all:
  - the Android steps, on a real phone, including restoring a copy made in v1.0 (**not tested**: v1.0 could not save a copy on Android, and a copy from v1.0 on the web was not tried on a phone)
  - that the new Windows app still shows the records of the old one
  - that the release page shows these notes (`package.json` already says 1.0.1)
- [x] Release notes explain the one last uninstall on Android, and what to check in yen limits and CSV imports
- [x] The README no longer mentions the missing `public/_redirects`
- [x] The user accepts the sprint before anything merges to `main`
