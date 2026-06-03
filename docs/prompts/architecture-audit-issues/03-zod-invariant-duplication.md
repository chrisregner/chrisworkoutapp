# Zod Invariant Duplication

Fix persistence validators that duplicate progression domain invariants.

Context: `src/persistence/repositories/validators.ts` uses `.min(1)` on
`progressionBodySchema` arrays. Persistence validators should parse shape only;
domain smart constructors should own invariants such as non-empty planned axes
and volume sets.

Remove invariant-level checks from the Zod schema while preserving shape
parsing. Ensure `makeProgressionDef` remains the source of invariant errors.
Update tests if any assert Zod-specific failures for these domain invariants.
