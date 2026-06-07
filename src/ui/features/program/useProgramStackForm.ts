import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { ActivityServiceInput, ProgramServiceInput } from '../../../app'
import type { ProgramDef, RestRange, RestRangeInput } from '../../../domain'
import {
  restRangeFormError,
  type RestRangeFormValue,
} from '../../components/RestRangeEditor'
import {
  idValue,
  optionalHeavyLightPick,
  optionalString,
} from '../../boundaries/domainValues'
import { useCreateProgram, useUpdateProgram } from './usePrograms'
import type { ActivityForm, DayForm, MicrocycleForm, ProgramForm } from './programFormTypes'
import {
  defaultDay,
  defaultExerciseActivity,
  defaultMicrocycle,
  defaultProgramForm,
  defaultRestActivity,
  invertDayForm,
  invertMicrocycleForm,
} from './programFormTypes'
import { positiveWholeNumberFormError } from './programFormValidation'

export type ProgramStackLocation =
  | { screen: 'overview' }
  | { screen: 'microcycle'; microcycleIndex: number }
  | { screen: 'day'; microcycleIndex: number; dayIndex: number }
  | { screen: 'activity'; microcycleIndex: number; dayIndex: number; activityIndex: number }

export function restRangeToForm(range: RestRange): RestRangeFormValue {
  return {
    minSeconds: String(range.minSeconds),
    defaultSeconds: String(range.defaultSeconds),
    maxSeconds: String(range.maxSeconds),
  }
}

export function restRangeToServiceInput(range: RestRangeFormValue): RestRangeInput {
  return {
    minSeconds: Number(range.minSeconds),
    defaultSeconds: Number(range.defaultSeconds),
    maxSeconds: Number(range.maxSeconds),
  }
}

export function programDefToForm(p: ProgramDef): ProgramForm {
  return {
    name: p.name,
    microcycles: p.microcycles.map(mc => ({
      id: idValue(mc.id),
      label: mc.label ?? '',
      days: mc.days.map(day => ({
        id: idValue(day.id),
        label: day.label ?? '',
        activities: day.activities.map((act, i): ActivityForm => {
          if (act.kind === 'rest') {
            return {
              _key: `rest-${i}`,
              kind: 'rest',
              range: restRangeToForm(act.range),
              label: act.label ?? '',
            }
          }
          return {
            _key: `ex-${i}`,
            kind: 'exercise',
            exerciseId: idValue(act.exercise.id),
            role: act.role,
            progressionId: act.progression ? idValue(act.progression.id) : '',
            progressionKind: act.progression?.body.kind ?? '',
            hlPick: act.hlPick ?? '',
            fallbackSets: act.fallback ? String(act.fallback.sets) : '',
            fallbackQuantifierValue: act.fallback ? String(act.fallback.quantifierValue) : '',
            fallbackRestBetweenSets: act.fallback?.restBetweenSets
              ? restRangeToForm(act.fallback.restBetweenSets)
              : null,
          }
        }),
      })),
    })),
  }
}

export function activityFormToServiceInput(act: ActivityForm): ActivityServiceInput {
  if (act.kind === 'rest') {
    return {
      kind: 'rest',
      range: restRangeToServiceInput(act.range),
      label: optionalString(act.label),
    }
  }
  return {
    kind: 'exercise',
    exerciseId: act.exerciseId,
    role: act.role,
    progressionId: act.progressionId || undefined,
    hlPick: optionalHeavyLightPick(act.hlPick),
    fallback: !act.progressionId
      ? {
          sets: Number(act.fallbackSets),
          quantifierValue: Number(act.fallbackQuantifierValue),
          restBetweenSets: act.fallbackRestBetweenSets
            ? restRangeToServiceInput(act.fallbackRestBetweenSets)
            : undefined,
        }
      : undefined,
  }
}

export function isFormValid(form: ProgramForm): boolean {
  if (!form.name.trim() || form.microcycles.length === 0) return false
  return form.microcycles.every(mc =>
    mc.days.length > 0 &&
    mc.days.every(day => {
      const hasExercise = day.activities.some(a => a.kind === 'exercise')
      if (!hasExercise) return false
      return day.activities.every(act => {
        if (act.kind === 'rest') return !restRangeFormError(act.range)
        if (!act.exerciseId) return false
        if (!act.progressionId) {
          return (
            !positiveWholeNumberFormError(act.fallbackSets) &&
            !positiveWholeNumberFormError(act.fallbackQuantifierValue) &&
            (!act.fallbackRestBetweenSets || !restRangeFormError(act.fallbackRestBetweenSets))
          )
        }
        if (!act.progressionKind) return false
        if (act.progressionKind === 'heavyLight') return !!act.hlPick
        return true
      })
    }),
  )
}

export function formToServiceInput(form: ProgramForm): ProgramServiceInput {
  return {
    name: form.name,
    microcycles: form.microcycles.map(mc => ({
      id: mc.id,
      label: optionalString(mc.label),
      days: mc.days.map(day => ({
        id: day.id,
        label: optionalString(day.label),
        activities: day.activities.map(activityFormToServiceInput),
      })),
    })),
  }
}

function replaceAt<T>(items: readonly T[], index: number, updated: T): T[] {
  return items.map((item, i) => (i === index ? updated : item))
}

function moveAt<T>(items: readonly T[], index: number, dir: 'up' | 'down'): T[] {
  const swap = dir === 'up' ? index - 1 : index + 1
  if (index < 0 || swap < 0 || index >= items.length || swap >= items.length) return [...items]
  const moved = [...items]
  ;[moved[index], moved[swap]] = [moved[swap], moved[index]]
  return moved
}

export function useProgramStackForm(existing?: ProgramDef) {
  const navigate = useNavigate()
  const [form, setForm] = useState<ProgramForm>(() =>
    existing ? programDefToForm(existing) : defaultProgramForm(),
  )
  const [location, setLocation] = useState<ProgramStackLocation>({ screen: 'overview' })
  const [saveError, setSaveError] = useState<string | null>(null)

  const createMutation = useCreateProgram({
    onSuccess: () => navigate('/programs'),
  })
  const updateMutation = useUpdateProgram({
    onSuccess: () => navigate('/programs'),
  })

  const isPending = createMutation.isPending || updateMutation.isPending

  function setName(name: string) {
    setForm(current => ({ ...current, name }))
  }

  function updateMicrocycle(index: number, updated: MicrocycleForm) {
    setForm(current => ({ ...current, microcycles: replaceAt(current.microcycles, index, updated) }))
  }

  function addMicrocycle() {
    setForm(current => ({ ...current, microcycles: [...current.microcycles, defaultMicrocycle()] }))
  }

  function removeMicrocycle(index: number) {
    setForm(current => ({
      ...current,
      microcycles: current.microcycles.filter((_, i) => i !== index),
    }))
    setLocation({ screen: 'overview' })
  }

  function moveMicrocycle(index: number, dir: 'up' | 'down') {
    setForm(current => ({ ...current, microcycles: moveAt(current.microcycles, index, dir) }))
  }

  function invertMicrocycle(index: number) {
    setForm(current => {
      const source = current.microcycles[index]
      if (!source) return current
      const microcycles = [
        ...current.microcycles.slice(0, index + 1),
        invertMicrocycleForm(source),
        ...current.microcycles.slice(index + 1),
      ]
      return { ...current, microcycles }
    })
  }

  function updateDay(microcycleIndex: number, dayIndex: number, updated: DayForm) {
    setForm(current => {
      const mc = current.microcycles[microcycleIndex]
      if (!mc) return current
      const microcycles = replaceAt(current.microcycles, microcycleIndex, {
        ...mc,
        days: replaceAt(mc.days, dayIndex, updated),
      })
      return { ...current, microcycles }
    })
  }

  function addDay(microcycleIndex: number) {
    setForm(current => {
      const mc = current.microcycles[microcycleIndex]
      if (!mc) return current
      const microcycles = replaceAt(current.microcycles, microcycleIndex, {
        ...mc,
        days: [...mc.days, defaultDay()],
      })
      return { ...current, microcycles }
    })
  }

  function removeDay(microcycleIndex: number, dayIndex: number) {
    setForm(current => {
      const mc = current.microcycles[microcycleIndex]
      if (!mc) return current
      const microcycles = replaceAt(current.microcycles, microcycleIndex, {
        ...mc,
        days: mc.days.filter((_, i) => i !== dayIndex),
      })
      return { ...current, microcycles }
    })
    setLocation({ screen: 'microcycle', microcycleIndex })
  }

  function moveDay(microcycleIndex: number, dayIndex: number, dir: 'up' | 'down') {
    setForm(current => {
      const mc = current.microcycles[microcycleIndex]
      if (!mc) return current
      const microcycles = replaceAt(current.microcycles, microcycleIndex, {
        ...mc,
        days: moveAt(mc.days, dayIndex, dir),
      })
      return { ...current, microcycles }
    })
  }

  function invertDay(microcycleIndex: number, dayIndex: number) {
    setForm(current => {
      const mc = current.microcycles[microcycleIndex]
      const source = mc?.days[dayIndex]
      if (!mc || !source) return current
      const microcycles = replaceAt(current.microcycles, microcycleIndex, {
        ...mc,
        days: [...mc.days.slice(0, dayIndex + 1), invertDayForm(source), ...mc.days.slice(dayIndex + 1)],
      })
      return { ...current, microcycles }
    })
  }

  function updateActivity(
    microcycleIndex: number,
    dayIndex: number,
    activityIndex: number,
    updated: ActivityForm,
  ) {
    setForm(current => {
      const mc = current.microcycles[microcycleIndex]
      const day = mc?.days[dayIndex]
      if (!mc || !day) return current
      const updatedDay = {
        ...day,
        activities: replaceAt(day.activities, activityIndex, updated),
      }
      const microcycles = replaceAt(current.microcycles, microcycleIndex, {
        ...mc,
        days: replaceAt(mc.days, dayIndex, updatedDay),
      })
      return { ...current, microcycles }
    })
  }

  function addExerciseActivity(microcycleIndex: number, dayIndex: number) {
    addActivity(microcycleIndex, dayIndex, defaultExerciseActivity())
  }

  function addRestActivity(microcycleIndex: number, dayIndex: number) {
    addActivity(microcycleIndex, dayIndex, defaultRestActivity())
  }

  function addActivity(microcycleIndex: number, dayIndex: number, activity: ActivityForm) {
    setForm(current => {
      const mc = current.microcycles[microcycleIndex]
      const day = mc?.days[dayIndex]
      if (!mc || !day) return current
      const updatedDay = { ...day, activities: [...day.activities, activity] }
      const microcycles = replaceAt(current.microcycles, microcycleIndex, {
        ...mc,
        days: replaceAt(mc.days, dayIndex, updatedDay),
      })
      return { ...current, microcycles }
    })
  }

  function removeActivity(microcycleIndex: number, dayIndex: number, activityIndex: number) {
    setForm(current => {
      const mc = current.microcycles[microcycleIndex]
      const day = mc?.days[dayIndex]
      if (!mc || !day) return current
      const updatedDay = {
        ...day,
        activities: day.activities.filter((_, i) => i !== activityIndex),
      }
      const microcycles = replaceAt(current.microcycles, microcycleIndex, {
        ...mc,
        days: replaceAt(mc.days, dayIndex, updatedDay),
      })
      return { ...current, microcycles }
    })
    setLocation({ screen: 'day', microcycleIndex, dayIndex })
  }

  function moveActivity(
    microcycleIndex: number,
    dayIndex: number,
    activityIndex: number,
    dir: 'up' | 'down',
  ) {
    const swap = dir === 'up' ? activityIndex - 1 : activityIndex + 1
    const activityCount = form.microcycles[microcycleIndex]?.days[dayIndex]?.activities.length ?? 0
    setForm(current => {
      const mc = current.microcycles[microcycleIndex]
      const day = mc?.days[dayIndex]
      if (!mc || !day) return current
      const updatedDay = {
        ...day,
        activities: moveAt(day.activities, activityIndex, dir),
      }
      const microcycles = replaceAt(current.microcycles, microcycleIndex, {
        ...mc,
        days: replaceAt(mc.days, dayIndex, updatedDay),
      })
      return { ...current, microcycles }
    })
    if (
      location.screen === 'activity' &&
      location.microcycleIndex === microcycleIndex &&
      location.dayIndex === dayIndex &&
      location.activityIndex === activityIndex &&
      swap >= 0 &&
      swap < activityCount
    ) {
      setLocation({ screen: 'activity', microcycleIndex, dayIndex, activityIndex: swap })
    }
  }

  async function handleSave() {
    setSaveError(null)
    const input = formToServiceInput(form)
    try {
      if (existing) {
        await updateMutation.mutateAsync({ id: idValue(existing.id), input })
      } else {
        await createMutation.mutateAsync(input)
      }
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : String(e))
    }
  }

  return {
    form,
    location,
    setLocation,
    isPending,
    saveError,
    canSave: isFormValid(form),
    setName,
    updateMicrocycle,
    addMicrocycle,
    removeMicrocycle,
    moveMicrocycle,
    invertMicrocycle,
    updateDay,
    addDay,
    removeDay,
    moveDay,
    invertDay,
    updateActivity,
    addExerciseActivity,
    addRestActivity,
    removeActivity,
    moveActivity,
    handleSave,
  }
}

export type ProgramStackFormState = ReturnType<typeof useProgramStackForm>
