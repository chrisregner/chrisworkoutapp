import { Alert } from '@mantine/core'

export function DevDbBridgeWarning() {
  return (
    <Alert color="yellow" role="alert" title="Development SQL bridge active">
      Live database SQL bridge connected. Direct writes bypass domain invariants and repositories.
      Reload the page after writes to refresh UI state.
    </Alert>
  )
}
