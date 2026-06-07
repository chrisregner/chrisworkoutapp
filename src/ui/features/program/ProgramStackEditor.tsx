import { useEffect } from 'react'
import type { ProgramDef } from '../../../domain'
import { useProgramStackForm } from './useProgramStackForm'
import { ProgramOverviewScreen } from './ProgramOverviewScreen'
import { ProgramMicrocycleScreen } from './ProgramMicrocycleScreen'
import { ProgramDayScreen } from './ProgramDayScreen'
import { ProgramActivityScreen } from './ProgramActivityScreen'

export function ProgramStackEditor({ existing }: { existing?: ProgramDef }) {
  const state = useProgramStackForm(existing)
  const { form, location, setLocation } = state

  useEffect(() => {
    if (location.screen === 'overview') return
    const microcycle = form.microcycles[location.microcycleIndex]
    if (!microcycle) {
      setLocation({ screen: 'overview' })
      return
    }
    if (location.screen === 'microcycle') return
    const day = microcycle.days[location.dayIndex]
    if (!day) {
      setLocation({ screen: 'microcycle', microcycleIndex: location.microcycleIndex })
      return
    }
    if (location.screen === 'day') return
    if (!day.activities[location.activityIndex]) {
      setLocation({
        screen: 'day',
        microcycleIndex: location.microcycleIndex,
        dayIndex: location.dayIndex,
      })
    }
  }, [form, location, setLocation])

  if (state.location.screen === 'microcycle') {
    return (
      <ProgramMicrocycleScreen
        state={state}
        microcycleIndex={state.location.microcycleIndex}
      />
    )
  }
  if (state.location.screen === 'day') {
    return (
      <ProgramDayScreen
        state={state}
        microcycleIndex={state.location.microcycleIndex}
        dayIndex={state.location.dayIndex}
      />
    )
  }
  if (state.location.screen === 'activity') {
    return (
      <ProgramActivityScreen
        state={state}
        microcycleIndex={state.location.microcycleIndex}
        dayIndex={state.location.dayIndex}
        activityIndex={state.location.activityIndex}
      />
    )
  }
  return <ProgramOverviewScreen state={state} existing={existing} />
}
