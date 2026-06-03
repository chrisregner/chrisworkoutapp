# Program ID Non-Null Assertion

Fix the non-null assertion in `src/persistence/repositories/program.repo.ts`.

Context: `saveProgramDef` uses `program.id!` when deleting child rows. The
program row is constructed from a valid domain object, so the id should be
represented in a way that does not need `!`.

Remove the non-null assertion without changing save behavior.
