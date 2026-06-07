import { Alert, Container, Loader, Stack } from '@mantine/core'
import { useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import { ExerciseForm } from './ExerciseForm'
import { useExerciseDetail } from './useExerciseDetail'

export function ExerciseEditPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data: exercise, isLoading, error } = useExerciseDetail(id ?? null)

  if (!id) {
    return (
      <Container size="sm" py="md">
        <Alert color="red">Exercise route is missing an id</Alert>
      </Container>
    )
  }

  if (isLoading) {
    return (
      <Container size="sm" py="md">
        <Loader mx="auto" />
      </Container>
    )
  }

  return (
    <Container size="sm" py="md">
      <Stack gap="md">
        <PageHeader
          title="Edit exercise"
          back={{ label: 'Back to exercise detail', onClick: () => navigate(`/exercises/${id}`) }}
        />

        {error && <Alert color="red">{error.message}</Alert>}
        {!error && !exercise && <Alert color="red">Exercise not found</Alert>}
        {exercise && (
          <ExerciseForm
            exercise={exercise}
            submitLabel="Save changes"
            onSaved={exerciseId => navigate(`/exercises/${exerciseId ?? id}`)}
          />
        )}
      </Stack>
    </Container>
  )
}
