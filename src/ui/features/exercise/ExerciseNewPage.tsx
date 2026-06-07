import { Container, Stack } from '@mantine/core'
import { useNavigate } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import { ExerciseForm } from './ExerciseForm'

export function ExerciseNewPage() {
  const navigate = useNavigate()

  return (
    <Container size="sm" py="md">
      <Stack gap="md">
        <PageHeader
          title="Add exercise"
          back={{ label: 'Back to exercises', onClick: () => navigate('/exercises') }}
        />
        <ExerciseForm submitLabel="Create exercise" onSaved={() => navigate('/exercises')} />
      </Stack>
    </Container>
  )
}
