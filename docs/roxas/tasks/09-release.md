# 09: Release 1.0.1

Status: browser update fix done early, release waits
Blocked by: 07 and 08 for the release itself

Fault 9, and the release.

## What it delivers
Everyone gets the fixes, with clear steps for Android users.

## Done when
- [x] The cache version is raised, and the page loads fresh when online and still opens offline
- [x] In a real browser, data from v1.0 opens unchanged in the new version
- [ ] The draft in `docs/release-notes-1.0.1.md` is checked against the finished app, above all:
  - the Android steps, on a real phone, including restoring a copy made in v1.0
  - that the new Windows app still shows the records of the old one
  - that the release page shows these notes (`package.json` already says 1.0.1)
- [ ] Release notes explain the one last uninstall on Android, and what to check in yen limits and CSV imports
- [x] The README no longer mentions the missing `public/_redirects`
- [ ] The user accepts the sprint before anything merges to `main`
