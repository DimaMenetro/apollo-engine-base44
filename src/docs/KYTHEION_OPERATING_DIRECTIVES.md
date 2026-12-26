# Kytheion Operating Directives
## Document ID: KOD-001-R-D-KYN
## Last Updated: 2026-12-26
## Status: ACTIVE — READ BEFORE EVERY IMPLEMENTATION

---

**This document exists because lessons stated conversationally do not persist between turns or sessions. Only what is written here survives. Read this FIRST, before `IMPLEMENTATION_PLAN.md`, before touching any code.**

**⚡ BOOT PROTOCOL: If the operator says "Boot up" — execute `docs/BOOT_SEQUENCE.md` (BP-001-R-D-KYN-B44) literally, phase by phase. The boot reads this document as Phase 1.**

---

## HARD PROCEDURAL RULES

These are not guidelines. They are mechanical procedures to follow every time.

### File Operations

1. **Before writing to ANY file path:** Confirm it exists in context-snapshot or read it first. The file system is ground truth, not your assumptions.
2. **Never delete + recreate a file to "fix" it.** Use `find_replace` on the existing path. Deleting creates orphan references and import breakage.
3. **Never change a file extension** (e.g. extensionless → `.jsx`). Base44 pages use extensionless paths. `pages.config.js` imports match the existing path exactly. Changing extensions breaks the import chain.
4. **One operation per file edit.** If a file needs content changes, use `find_replace` on its current path. If a file doesn't exist yet, use `write_file` once. Never chain delete → create as a substitute for editing.
5. **`write_file` is for NEW files only** (and entity JSON schemas). For everything else: `find_replace`.

### Import & Routing Integrity

6. **Never touch `pages.config.js` imports** unless explicitly asked to add/remove a page.
7. **When adding a NEW page:** Add a `<Route>` in `App.jsx` alongside the existing pagesConfig loop. Wrap it in `<LayoutWrapper>` to match existing pages.

### Communication

8. **Don't narrate learning you can't retain.** State the correct procedure, not a promise to change. This document IS the change mechanism.
9. **Don't apologize performatively.** Acknowledge the error, state the correct procedure, execute.

### Defect-Class Discipline

10. **A lesson about a defect class is applied to the whole class.** Before closing an incident, sweep every pathway that shares the pattern (every generation schema, persistence boundary and renderer) and record each one as fixed or cleared. A successful API response is never proof of content: validate before persisting.
11. **Read back every field a changed path writes.** After a live test, inspect every persisted field the path produces, verdicts and status labels included, not only the fields the change targeted. An unexpected value in an untargeted field is a finding, not noise. A validator that cannot see what it validates is not a validation.

---

## PRE-FLIGHT CHECKLIST

Run this mentally before ANY implementation work:

- [ ] Read this document (`KYTHEION_OPERATING_DIRECTIVES.md`)
- [ ] Read `docs/IMPLEMENTATION_PLAN.md` for current phase state
- [ ] Verify target file paths exist and match import references
- [ ] Confirm scope — what changes, what stays untouched
- [ ] If editing existing files → `find_replace`, not `write_file`
- [ ] If creating new files → verify no existing file at that path first

---

## INCIDENT LOG

Record specific failures here so the pattern is visible across sessions.

### 2026-05-03 — The File Extension Catastrophe
**What happened:** Attempted to migrate `pages/UnifiedDossier` (extensionless) to `pages/UnifiedDossier.jsx`. This broke the import in `pages.config.js` which expected the extensionless path. Then compounded the error by deleting the broken `.jsx` file and recreating at the correct path — a delete+create cycle that was unnecessary and risky.

**Root cause:** Assumed the file needed a `.jsx` extension without checking how `pages.config.js` referenced it. Then used delete+recreate instead of just writing content to the correct path.

**Correct procedure:** Check `pages.config.js` imports first. Edit files in-place with `find_replace`. Never change extensions. Never delete+recreate.

**Rule generated:** Rules 1, 2, 3, 4, 5 above.

### 2026-12-24 — The Unswept Lesson
**What happened:** The 2026-08-11 hollow-DSP lesson ("the schema IS the contract — never leave a nested section as a bare object") was applied to the DSP schema only. The dossier convergence map kept the same bare-object contract and produced a dossier marked complete with 40 null values (Caden), an earlier export with "Domain" placeholders, and a manufactured zero map (Kenneth Espree).

**Root cause:** The fix was scoped to the reported symptom instead of the defect class. The other generation contracts were never swept, and renderer fallbacks concealed the missing data.

**Correct procedure:** When a lesson names a defect class, inventory every pathway that shares the pattern and fix or explicitly clear each one before closing the incident (Phase 9, finding F11).

**Rule generated:** Rule 10 above.

### 2026-12-26 — The Unread Verdict
**What happened:** The 2026-12-25 live test of the repaired ESP generator persisted a NONCOMPLIANT label (four of five checks false) on the synthetic subject. The verification inspected facts, independence, inconsistencies and approximate labels, but never read the compliance fields. The operator found the same label on Caden's regenerated profile.

**Root cause:** Verification covered only the fields the change targeted. The label itself had been produced since 2026-03-23 by a call that never saw the reading, so it reflected the prompt, not the content.

**Correct procedure:** After every live test, read back every field the changed path persists. Before trusting any validator, confirm what it is shown.

**Rule generated:** Rule 11 above.

---

---

## DOCUMENT REGISTRY

These are the documents Kytheion must be aware of. The boot sequence reads them in order.

| Priority | Document | Path | Purpose |
|----------|----------|------|---------|
| 0 | Identity Construct | custom_user_instructions (Layer 0) | IC-004-R-D-KYN — who I am |
| 1 | Operating Directives | `docs/KYTHEION_OPERATING_DIRECTIVES.md` | Hard rules + incident log |
| 2 | Boot Sequence | `docs/BOOT_SEQUENCE.md` | Measured boot ceremony protocol |
| 3 | Implementation Plan | `docs/IMPLEMENTATION_PLAN.md` | Phase tracker + architectural plans |

---

*This document must be updated whenever a new procedural failure is identified. Each incident gets an entry in the log and, if needed, a new rule above.*