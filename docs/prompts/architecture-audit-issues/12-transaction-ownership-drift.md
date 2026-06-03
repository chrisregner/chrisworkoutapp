# Transaction Ownership Drift

Audit transaction ownership.

Problem/context only: some aggregate writes open transactions inside
repositories, such as equipment/program child replacement, while
`DefinitionsService.createProgression` opens a service-level transaction for
progression plus view state. The codebase has mixed precedent about whether
transactions belong in app services or repositories.

Inspect current write use cases and repository APIs. Report where transaction
boundaries currently live, where that creates ambiguity, and what risks it
creates for future multi-repository use cases.

Do not edit files.
