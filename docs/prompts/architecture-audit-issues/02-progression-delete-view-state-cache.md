# Progression Delete View-State Cache

Fix the stale cache issue when deleting a progression.

Context: `progression_view_state` cascades on progression delete in
`src/persistence/schema.ts`, but `invalidateProgressionAfterDelete` in
`src/ui/features/progression/progressionInvalidations.ts` only invalidates the
by-exercise progression list. `useDeleteProgression` currently has `exerciseId`
but not the deleted `progressionId`, so it cannot remove
`progressionKeys.viewState(progressionId)`.

Update the delete mutation/invalidation flow so deleting a progression also
removes the deleted progression's view-state query cache. Keep the existing query
key/invalidation helper pattern. Add or update focused tests if an existing
UI/query test surface covers this behavior.
