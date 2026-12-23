# 06: CSV import that refuses to guess

Status: done
Blocked by: none

Fault 7. Design: Chapter 3, "Rules for money".

## What it delivers
Unclear files import nothing and say what is missing.

## Done when
- [x] "Posting Date" and "Running Balance" are never read as money in
- [x] Every stop rule in Chapter 3 has a test and a plain message
- [x] The sample GCash file and files with withdrawal and deposit columns still import correctly
- [x] Rows that cannot be read are counted and shown before importing
