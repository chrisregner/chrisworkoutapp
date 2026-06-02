import { Alert } from '@mantine/core'

export function DevDbBridgeWarning() {
  return (
    <Alert
      color="yellow"
      role="alert"
      title="Development SQL bridge active"
      style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 9999 }}
    >
      Live database SQL bridge connected. Direct writes bypass domain invariants and repositories.
      Reload the page after writes to refresh UI state.
    </Alert>
  )
}
