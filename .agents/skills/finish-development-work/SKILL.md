---
name: finish-development-work
description: Post-implementation completion audit for chrisworkoutapp. Use after building a feature, modifying behavior, refactoring, or fixing a bug, and before claiming work is complete, handing work back, staging changes, committing, or opening a PR. Inspect the diff, verify the root cause and scope, consult the project testing rules, derive the expected tests for every affected layer, add missing coverage, run fresh verification, and report residual risk accurately. Pushy default - passing existing tests is not enough; audit whether all key behaviors and required layer-specific tests exist.
---

# Finish Development Work

Treat completion as an audit, not a status update. Do not claim success from a green existing suite alone.

## 1. Re-read the request

- Confirm every requested outcome is implemented.
- Confirm no unrelated behavior was added.
- State assumptions that shaped the implementation.
- For a bug fix, confirm the root cause was fixed rather than only the visible symptom.

## 2. Inspect the worktree and diff

Run:

```bash
git status --short
git diff --stat
git diff --check
git diff
```

- Separate your edits from pre-existing user changes. Do not revert user work.
- Remove accidental generated files, debug logging, commented-out code, and unrelated formatting churn.
- Check names and file placement against nearby conventions.
- When changing a shared pattern, search for siblings and update every affected sibling in the same turn.
- When changing a shared pattern, the final report must name the sibling areas or search terms checked and state whether any remaining matches were deliberately left alone.

## 3. Audit expected test completeness

Read `.agents/skills/chrisworkoutapp-testing/SKILL.md` whenever source code, tests, or user-visible behavior changed. Use its rules as requirements, not suggestions.

Do not ask only whether tests pass. Derive the complete expected test set from the implementation and inspect whether it exists:

1. Inventory every changed or newly introduced behavior, invariant, branch, error path, and persistence boundary.
2. Map each item to every affected layer: `domain`, `persistence`, `app`, `ui`, and `shared` where applicable.
3. Inspect the relevant test files at each affected layer.
4. Compare existing tests against the testing skill's expectations for that layer.
5. Add or update missing tests before reporting completion.
6. Run the focused tests and confirm the new tests would catch the regression or missing behavior they protect.

Missing expected coverage means the work is not done, even when the current suite passes.

### Required layer audit

Apply the relevant checks from `chrisworkoutapp-testing`:

- **Domain smart constructors:** cover every guard branch with an example test and every non-trivial invariant with at least one property test.
- **Domain pure functions:** cover meaningful algebraic properties and fixed examples.
- **Persistence repositories:** cover aggregate round-trip, relevant typed error paths, and trust-boundary validation. Confirm Zod rejects malformed shapes while smart constructors remain the single source of invariants.
- **App services:** cover orchestration through public methods with real PGLite and real repos, including typed errors and integrity regressions.
- **UI screens and features:** enumerate every user-observable behavior in the test-file comment block and provide one RTL integration test per behavior through the public surface. Walk happy, empty, loading, error, validation, optimistic update, rollback, navigation, persistence, and cross-screen categories; explicitly skip categories that do not apply.
- **Shared logic:** test only real logic that types do not already prove.
- **Bug fixes:** add a regression test that fails before the fix and passes after it. Name it after what was broken.

Do not accept mocked layer boundaries. Use real in-memory PGLite and the repo helpers required by the testing skill.

## 4. Check architecture and edge states

Read `.agents/skills/chrisworkoutapp-architecture/SKILL.md` when `src/` changed.

- Preserve `ui -> app -> domain <- persistence`.
- Keep invariants in smart constructors and presentation concerns outside domain types.
- Re-parse persisted rows and JSON fields, then re-run smart constructors.
- Check applicable happy, empty, loading, validation, and error states.
- Check migrations against both fresh installs and upgrades from existing state.
- Confirm errors are handled intentionally rather than swallowed.
- Confirm no `any`, unsafe cast, or broad suppression comment weakens type safety.

## 5. Run fresh verification

Run the narrowest relevant checks first, then broaden verification according to blast radius:

```bash
<focused test command>
<typecheck command>
<lint command>
<full test suite when warranted>
<build command when warranted>
```

- Run `git diff --check`.
- Record commands actually run and their outcomes.
- Never report a check as passing if it was not run.
- If a check cannot run, state why and report the residual risk.

## 6. Check repository hygiene

Run `git status --short` again.

- Confirm no secrets, temporary artifacts, local environment files, or unintended lockfile changes were added.
- Update documentation when behavior, architecture, configuration, setup, or operational workflow changed.
- Leave a visible TODO when deliberately deferring expected work.
- Do not stage, commit, or push unless the user explicitly asks.

## 7. Report accurately

Summarize:

- What changed and why.
- Which affected layers and key behaviors were audited for test completeness.
- Which tests were added or updated.
- Which verification commands ran and whether they passed.
- Any skipped checks, residual risks, or deliberate follow-up work.
