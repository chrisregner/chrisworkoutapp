# Program Mapper Missing Refs

Fix typed error consistency in program mapping.

Context: `rowsToProgramDef` in
`src/persistence/repositories/mappers.ts` throws a plain `Error` if a referenced
exercise is missing from resolved refs, and missing progression refs can be
silently treated as absent. Repositories elsewhere use typed
`EntityNotFoundError`.

Make missing resolved exercise/progression references fail explicitly with the
project's typed error style. Avoid generic `Error`. Keep mapper behavior
deterministic and do not silently heal bad persisted rows.
