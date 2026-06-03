# Filter Boolean Type Guard

Fix the type escape hatch in `src/persistence/repositories/exercise.repo.ts`.

Context: `listExerciseDefs` builds `equipmentIds` using
`.filter(Boolean) as string[]`. Replace this with an explicit type guard or other
type-safe narrowing. Do not change behavior.
