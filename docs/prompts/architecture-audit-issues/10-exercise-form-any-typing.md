# Exercise Form Any Typing

Fix concrete form typing in exercise subcomponents.

Context: `src/ui/features/exercise/EquipmentSection.tsx` and
`src/ui/features/exercise/CountingSection.tsx` use `UseFormReturnType<any>`.
Replace `any` with the concrete form type or a generic type that preserves field
typing. Do not loosen types elsewhere.
