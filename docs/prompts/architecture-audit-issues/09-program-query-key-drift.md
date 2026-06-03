# Program Query Key Drift

Fix program query key factory consistency.

Context: `programKeys` has `lists()` but no concrete `list()` key, while
equipment/exercise use both a namespace key and a concrete list key. Normalize
`src/ui/features/program/programKeys.ts` to match the sibling convention and
update callers.
