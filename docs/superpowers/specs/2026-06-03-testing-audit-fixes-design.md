# Testing Audit Fixes Design

Date: 2026-06-03

## Goal

Fix every issue in `docs/testing-audit.md` across the full testing system, not
only the named example files. The work should also improve the project guidance
and skill files that should have prevented this drift from appearing.

## Prerequisite

Do not implement this design until
`docs/superpowers/specs/2026-06-03-architecture-audit-fixes-design.md` has been
implemented.

After the architecture-audit work is complete, revisit this spec before writing
the implementation plan. Update it for any changed code shape, test structure,
skill guidance, or architectural decisions that result from that earlier work.

This prerequisite is intentional: the architecture audit changes production
boundaries, skill guidance, and several tests. The testing audit should operate
on the resulting codebase, not on assumptions from the pre-architecture-audit
state.

## Scope

This is a full testing-system sweep. In scope:

- all tests under `src`;
- test helpers, fixtures, and builders;
- Vitest configuration and package test scripts;
- documentation that describes test conventions;
- project-local skill files that guide testing, review, completion, and
  architecture workflows.

This is not a product behavior rewrite. Production changes are allowed only when
they are needed to expose correct user-visible semantics for tests, such as
accessible names, labels, roles, alerts, and dialog names.

## Tracks

### Test quality and coverage

Sweep the whole codebase for the issue classes identified by
`docs/testing-audit.md`:

- avoidable type escapes in tests;
- bare or overly loose throw assertions;
- missing domain guard examples;
- missing properties for non-trivial pure functions;
- shallow persistence round-trip assertions;
- uncovered app service and repository public methods;
- brittle UI selectors;
- missing UI behavior inventories;
- missing loading and error state coverage where the state is meaningful and
  testable without mocks.

The sweep should treat the audit examples as entry points, then search sibling
areas for the same pattern. The implementation report should name the sibling
areas or search terms checked.

### Infrastructure and policy

Bring the test infrastructure in line with the testing rules:

- move `src/persistence/client.test.ts` to
  `src/persistence/__tests__/client.test.ts`, unless inspection shows it should
  be split by responsibility;
- split Vitest into `node` and `jsdom` projects in one config, using
  layer-based include globs;
- route domain, app, persistence, and non-UI tests to `node`;
- route UI tests that need DOM/browser APIs to `jsdom`, including UI `.test.ts`
  files where needed;
- document Node's built-in test runner for script tests as a deliberate
  exception;
- ensure package scripts make both Vitest tests and Node-runner script tests
  discoverable, and run both from the appropriate top-level test command if they
  are not already included.

### Skill ecosystem remediation

Sweep relevant project-local skill files that should have prevented these
testing issues.

Use `superpowers:writing-skills` for any skill edits. Skill changes are process
changes, so they require the skill-writing RED/GREEN/REFACTOR workflow:
pressure scenarios, baseline failure evidence, targeted edits, and verification
that the edited skill closes the observed loophole. Do not casually patch skill
files as ordinary documentation.

Likely targets include:

- `.agents/skills/chrisworkoutapp-testing/SKILL.md`;
- `.agents/skills/finish-development-work/SKILL.md`;
- `.agents/skills/chrisworkoutapp-architecture/SKILL.md`;
- any related review, planning, or completion skills discovered during
  inspection.

The testing skill should remain the canonical agent policy for how to test this
repo. Human-facing repo docs may summarize or point to that policy, but they
should not drift into a second, contradictory source of truth.

## Testing Rules To Enforce

### Type-truthful tests

Replace avoidable `as unknown as ...`, `any`, broad non-null assertions, and
other test type lies with truthful setup:

- typed builders for valid domain objects;
- type guards or narrow helpers for optional values;
- real persistence or parser trust-boundary corruption for malformed data;
- tiny, explicitly named corruption helpers only when an impossible typed state
  is the point of the test.

The goal is not ceremony. The goal is that valid setup stays type-correct and
invalid setup enters through the same kind of boundary that can be invalid at
runtime.

### Typed errors

Replace bare `toThrow()` with typed errors such as
`InvariantViolationError` or `EntityNotFoundError` wherever the throwing branch
can be isolated.

Use message assertions only when the message is part of the behavior contract or
when the error class alone cannot identify the intended branch. Do not make
tests brittle by asserting incidental wording.

### Domain coverage

Smart constructors should have diagnostic example tests for every meaningful
guard branch. The whole domain test suite should be swept, with special
attention to the progression and program gaps named in the audit.

Non-trivial pure functions should have property tests when the property expresses
the invariant better than examples alone. `volumeOf` and `totalResistance`
should cover additivity, monotonicity, and bodyweight or empty-resistance
behavior where applicable.

Examples diagnose which invariant regressed. Properties prove the rule across a
larger input space. Both have a place.

### App and persistence coverage

App service tests should exercise public methods through real PGLite and real
repositories. Repository tests should exercise repository public methods through
real PGLite.

The sweep should cover meaningful happy paths, important typed failure paths,
filtering/listing behavior, update/delete behavior, corrupt-read validation, and
domain-equivalent round trips. Avoid redundant matrix tests that re-prove the
same behavior at every layer.

### UI testing

Feature, page, and non-leaf UI tests should use:

- `renderWithProviders`;
- real services;
- real PGLite;
- React Testing Library role, label, and text queries;
- `userEvent`;
- user-visible outcomes.

Do not assert TanStack Query internals, Mantine implementation details, hook
calls, callback plumbing, DOM ancestry, button indexes, SVG structure, or query
keys from UI tests.

If a good query is hard to write, improve the component's accessible name or
label instead of reaching into markup structure.

### Leaf component exception

Direct-render UI tests are allowed only for pure presentational leaf controls
whose public contract is rendered controls plus callbacks.

This exception applies when the component has meaningful interaction behavior
but no service, query, persistence, routing, or business-rule dependency. In
that case, callback assertions may be the public output.

Leaf components with no meaningful behavior do not need tests. Components with
data wiring or business behavior are not leaf controls for testing purposes and
should be tested higher up through providers.

### Behavior inventories

UI page and feature tests should enumerate user-observable behaviors in the
test file and test each meaningful behavior once at the correct level.

Include loading and error states when they are user-observable and can be tested
without violating the no-mocks rule. Do not manufacture loading/error tests for
states that are not meaningful or cannot be reached through a real boundary.

## Helper Strategy

Use layer-local helpers and builders when repeated setup or type-truthful tests
justify them.

- Domain helpers may build valid aggregate inputs and domain objects.
- Persistence and app helpers may wire real `makeTestDb`, repositories, and
  services.
- UI helpers should continue to use provider-backed rendering and real services.

Avoid a global factory framework. Helpers should make tests clearer without
hiding the layer boundary being exercised.

## Implementation Order

After the architecture-audit work lands and this spec is revised:

1. Inspect the post-architecture-audit codebase and update this spec if needed.
2. Move `client.test.ts`, split Vitest projects, and stabilize test scripts.
3. Add or refine layer-local builders needed for type-truthful tests.
4. Sweep type escapes and loose throw assertions across the test suite.
5. Sweep UI selectors and accessible names.
6. Add missing domain guard and property coverage.
7. Add missing app and persistence public API coverage.
8. Add UI behavior inventories and loading/error coverage where meaningful.
9. Use `superpowers:writing-skills` to update relevant skill files.
10. Update repo docs for durable human-facing test policy.
11. Run focused verification, then full verification.

## Verification

Expected verification after implementation:

```bash
pnpm typecheck
pnpm test
git diff --check
```

If package scripts expose a separate command for script tests or a full combined
test command, run that as well. If the Vitest split creates separate node/jsdom
commands, run both.

Report skipped checks and residual risk explicitly.

## Non-Goals

- Do not add product behavior beyond what is needed for accessible,
  user-visible semantics in tests.
- Do not introduce mocked service, repository, or database boundaries.
- Do not introduce a global fixture/factory framework.
- Do not duplicate the same behavior at every layer when one layer already
  proves it at the correct level.
- Do not create a new testing-audit skill unless the skill remediation pass
  proves there is a reusable workflow distinct from the existing testing and
  completion skills.
