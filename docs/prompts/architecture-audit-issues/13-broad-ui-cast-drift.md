# Broad UI Cast Drift

Audit branded primitive and select-value casts in UI.

Problem/context only: UI code contains many `as string`, `as number`, and union
casts around branded IDs, branded numeric primitives, Mantine select values, and
form conversion. Some are harmless brand erasure, some may be real type escape
hatches.

Inspect the main offenders in progression and program UI. Categorize casts into
acceptable boundary conversions vs unsafe type assertions. Report the smallest
pattern that would reduce future drift without importing persistence helpers into
UI.

Do not edit files.
