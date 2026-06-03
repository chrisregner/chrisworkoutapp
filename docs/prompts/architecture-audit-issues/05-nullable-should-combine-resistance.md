# Nullable Should Combine Resistance

Audit this persistence drift.

Problem/context only: `exercise_defs.should_combine_resistance` is nullable in
schema/validator and mapped with `?? false` in `rowToExerciseDef`. That silently
normalizes null persisted state instead of making the persistence boundary expose
malformed/current rows.

Inspect current migrations, seed/data assumptions, and UI/service creation
paths. Determine whether this should remain backward-compatible normalization or
become a stricter persistence invariant. Report the migration and compatibility
implications.

Do not edit files.
