import { useLocation, useParams, useSearchParams } from 'react-router-dom'
import { EntityNotFoundError, type ExerciseDef, type ProgressionDef } from '../../../domain'
import { useExerciseDetail } from '../exercise/useExerciseDetail'
import { useProgressionDetail } from './useProgressionDetail'
import type { ProgressionKind } from './saveProgressionState'

export type ProgressionRouteMode = 'create' | 'view' | 'edit'

export type ProgressionRouteData =
  | {
      state: 'ready'
      routeMode: ProgressionRouteMode
      kind: ProgressionKind
      exercise: ExerciseDef
      progression?: ProgressionDef
      resetKey: string
    }
  | { state: 'loading' }
  | { state: 'missing-id'; message: string }
  | { state: 'not-found'; message: string }
  | { state: 'error'; message: string }

function progressionKindFromSearch(value: string | null): ProgressionKind {
  return value === 'heavyLight' ? 'heavyLight' : 'linear'
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unable to load progression.'
}

export function useProgressionRouteData(): ProgressionRouteData {
  const { exerciseId = null, id = null } = useParams()
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const routeMode: ProgressionRouteMode = exerciseId !== null
    ? 'create'
    : location.pathname.endsWith('/edit') ? 'edit' : 'view'

  const exerciseQuery = useExerciseDetail(routeMode === 'create' ? exerciseId : null)
  const progressionQuery = useProgressionDetail(routeMode === 'create' ? null : id)

  if (routeMode === 'create') {
    if (exerciseId === null) {
      return { state: 'missing-id', message: 'Missing exercise id.' }
    }
    if (exerciseQuery.isLoading) return { state: 'loading' }
    if (exerciseQuery.error) {
      if (exerciseQuery.error instanceof EntityNotFoundError) {
        return { state: 'not-found', message: exerciseQuery.error.message }
      }
      return { state: 'error', message: errorMessage(exerciseQuery.error) }
    }
    if (!exerciseQuery.data) {
      return { state: 'not-found', message: `Exercise ${exerciseId} was not found.` }
    }
    const kind = progressionKindFromSearch(searchParams.get('kind'))
    return {
      state: 'ready',
      routeMode,
      kind,
      exercise: exerciseQuery.data,
      resetKey: `${routeMode}:${exerciseId}:${kind}`,
    }
  }

  if (id === null) {
    return { state: 'missing-id', message: 'Missing progression id.' }
  }
  if (progressionQuery.isLoading) return { state: 'loading' }
  if (progressionQuery.error) {
    if (progressionQuery.error instanceof EntityNotFoundError) {
      return { state: 'not-found', message: progressionQuery.error.message }
    }
    return { state: 'error', message: errorMessage(progressionQuery.error) }
  }
  if (!progressionQuery.data) {
    return { state: 'not-found', message: `Progression ${id} was not found.` }
  }

  return {
    state: 'ready',
    routeMode,
    kind: progressionQuery.data.body.kind,
    exercise: progressionQuery.data.exercise,
    progression: progressionQuery.data,
    resetKey: `${routeMode}:${id}`,
  }
}
