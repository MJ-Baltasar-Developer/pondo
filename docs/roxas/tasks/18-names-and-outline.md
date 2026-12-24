# 18: Named controls and keyboard outline

Status: done
Blocked by: 16

## What it delivers
People using a screen reader hear what each control is, and people using a keyboard see where they are.

## Done when
- [x] The 8 boxes named only by hint text have visible labels: bucket name, monthly limit, History search, bill name, bill amount, quick text, CSV text, question
- [x] The controls without any name have one: the bucket limit edit box and its save button, the account filter, the bill form's two lists, and the close buttons on the entry and import windows
- [x] Bucket colours are called by colour name, not by code
- [x] A clear outline shows on every control, including the month picker (`src/index.css:278`), in light and dark
- [x] A test fails if a control on any page or form has no name
- [x] `npm test`, the type check and `npm run build` pass
