# Program Component Direct Queries

Fix query-hook consistency in program authoring UI.

Context:
`src/ui/features/program/components/ExerciseActivityEditor.tsx` calls `useQuery`
directly with `exerciseQueries` and `progressionQueries`. Sibling features
usually expose feature hooks such as `useExerciseList` and
`useProgressionsByExercise`.

Refactor the component to use feature hooks. If `useProgressionsByExercise`
needs nullable/enabled support, add it there rather than keeping ad hoc query
wiring in the component. Preserve existing UI behavior.
