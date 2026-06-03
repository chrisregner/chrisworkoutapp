# Progression Snapshot Semantics

Audit this issue in `/home/chris/dev/chrisworkoutapp`.

Problem/context only: `DefinitionsService.createProgression` and
`DefinitionsService.updateProgression` validate `VolumeSet` `pieceId`s against
the exercise's current live equipment pieces in
`src/app/definitions.service.ts`. This may conflict with the app's historical
snapshot model: `EquipmentPieceSnapshot.pieceId` is lineage metadata, while the
snapshot's resistance/quantity are the actual historical truth.

Inspect the relevant domain, app service, persistence mapper, and UI progression
creation/update flow. Determine whether this live-piece validation is
conceptually wrong, partially wrong, or necessary for new progression authoring.
Report the tradeoff and the behavioral cases affected, especially editing an old
progression after equipment pieces have changed.

Do not edit files.
