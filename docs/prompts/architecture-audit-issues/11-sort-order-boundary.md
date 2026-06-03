# Sort Order Boundary

Audit the progression sort-order type boundary.

Problem/context only: progression sort order is presentation state, correctly
persisted outside the domain, but UI feature hooks import `SortOrder` from
`src/persistence/repositories/progressionViewState.repo.ts`. Related shape/type
definitions also exist in schema, validators, repo, and UI state helpers.

Inspect the current flow from `SaveProgressionModal` through app
service/provider/repo. Determine whether this coupling is acceptable, whether it
needs an app/UI-facing type, or whether the current provider facade is enough.
Report the tradeoffs and likely future drift risks.

Do not edit files.
