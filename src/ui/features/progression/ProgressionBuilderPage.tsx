import { Alert, Container, Loader, Stack } from '@mantine/core'
import { ProgressionBuilder } from './ProgressionBuilder'
import { useProgressionRouteData } from './useProgressionRouteData'

export function ProgressionBuilderPage() {
  const routeData = useProgressionRouteData()

  return (
    <Container size="sm" py="md">
      <Stack gap="md">
        {routeData.state === 'loading' && <Loader mx="auto" />}

        {routeData.state === 'missing-id' && (
          <Alert color="red">{routeData.message}</Alert>
        )}

        {routeData.state === 'not-found' && (
          <Alert color="red">{routeData.message}</Alert>
        )}

        {routeData.state === 'error' && (
          <Alert color="red">{routeData.message}</Alert>
        )}

        {routeData.state === 'ready' && (
          <ProgressionBuilder
            routeMode={routeData.routeMode}
            resetKey={routeData.resetKey}
            exercise={routeData.exercise}
            progression={routeData.progression}
            kind={routeData.kind}
          />
        )}
      </Stack>
    </Container>
  )
}
