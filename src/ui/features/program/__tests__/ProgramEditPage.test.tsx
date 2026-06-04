/**
 * Behaviors covered:
 *
 * - Positional rest: adding a rest activity starts with a fixed 60-second range.
 * - Positional rest: editing fields and Set all from default updates the range editor.
 * - Freestyle rest: Add rest between sets reveals empty fields and Remove rest hides them.
 * - Validation: invalid positional rest ordering disables Create program.
 * - Validation: invalid freestyle rest ordering disables Create program.
 * - Persistence boundary: saved positional and freestyle rest ranges reopen with their values.
 * - Accessibility: multiple range editors have activity-scoped labels and buttons.
 * - Accessibility: repeated activity indexes in different days have unique full-form labels.
 * - Edit persistence: editing saved ranges and saving persists the updated values.
 * - Edit persistence: removing optional freestyle rest and saving keeps it removed.
 * - Cache invalidation: reopening an edited program under the same query client shows the saved detail.
 * - Route safety: edit route mounted without an id shows an explicit error.
 * - Inversion: copied activities do not alias nested rest range form values.
 */

import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { DefinitionsService, ProgramAuthoringService } from '../../../../app'
import { makeTestDb } from '../../../../persistence/testing'
import { renderWithProviders } from '../../../testing/renderWithProviders'
import { ProgramEditPage, ProgramNewPage } from '../ProgramEditPage'
import { ProgramListPage } from '../ProgramListPage'
import {
  defaultExerciseActivity,
  defaultRestActivity,
  invertActivityForm,
} from '../programFormTypes'

function programRoutes() {
  return (
    <Routes>
      <Route path="/programs/new" element={<ProgramNewPage />} />
      <Route path="/programs/:id/edit" element={<ProgramEditPage />} />
      <Route path="/programs" element={<div>Programs list</div>} />
    </Routes>
  )
}

function editableProgramRoutes() {
  return (
    <Routes>
      <Route path="/programs" element={<ProgramListPage />} />
      <Route path="/programs/:id/edit" element={<ProgramEditPage />} />
    </Routes>
  )
}

function missingProgramIdRoutes() {
  return (
    <Routes>
      <Route path="/programs/edit" element={<ProgramEditPage />} />
    </Routes>
  )
}

async function seedExercise(db: Awaited<ReturnType<typeof makeTestDb>>) {
  const service = new DefinitionsService(db)
  return service.createExercise({
    name: 'Press',
    quantifierType: 'reps',
    equipmentId: null,
  })
}

async function seedProgramWithRanges(db: Awaited<ReturnType<typeof makeTestDb>>) {
  const exercise = await seedExercise(db)
  return new ProgramAuthoringService(db).createProgram({
    name: 'Editable Ranges',
    microcycles: [
      {
        id: crypto.randomUUID(),
        days: [
          {
            id: crypto.randomUUID(),
            activities: [
              {
                kind: 'exercise',
                exerciseId: exercise.id,
                fallback: {
                  sets: 3,
                  quantifierValue: 8,
                  restBetweenSets: {
                    minSeconds: 90,
                    defaultSeconds: 120,
                    maxSeconds: 150,
                  },
                },
              },
              {
                kind: 'rest',
                range: { minSeconds: 30, defaultSeconds: 45, maxSeconds: 60 },
              },
            ],
          },
        ],
      },
    ],
  })
}

async function seedProgramWithCrossDayRests(db: Awaited<ReturnType<typeof makeTestDb>>) {
  const exercise = await seedExercise(db)
  return new ProgramAuthoringService(db).createProgram({
    name: 'Cross Day Rests',
    microcycles: [
      {
        id: crypto.randomUUID(),
        days: [
          {
            id: crypto.randomUUID(),
            activities: [
              {
                kind: 'rest',
                range: { minSeconds: 30, defaultSeconds: 45, maxSeconds: 60 },
              },
              {
                kind: 'exercise',
                exerciseId: exercise.id,
                fallback: { sets: 3, quantifierValue: 8 },
              },
            ],
          },
          {
            id: crypto.randomUUID(),
            activities: [
              {
                kind: 'rest',
                range: { minSeconds: 60, defaultSeconds: 90, maxSeconds: 120 },
              },
              {
                kind: 'exercise',
                exerciseId: exercise.id,
                fallback: { sets: 3, quantifierValue: 8 },
              },
            ],
          },
        ],
      },
    ],
  })
}

async function renderNewProgram() {
  const db = await makeTestDb()
  await seedExercise(db)
  return renderWithProviders(programRoutes(), { db, route: '/programs/new' })
}

async function choosePress(user: Awaited<ReturnType<typeof renderNewProgram>>['user']) {
  await user.click(screen.getByRole('textbox', { name: 'Exercise' }))
  await user.click(await screen.findByRole('option', { name: 'Press' }))
}

async function fillCreateBasics(user: Awaited<ReturnType<typeof renderNewProgram>>['user']) {
  await user.type(screen.getByRole('textbox', { name: /program name/i }), 'Range Program')
  await choosePress(user)
}

describe('ProgramEditPage', () => {
  it('starts added positional rest at 60/60/60', async () => {
    const { user } = await renderNewProgram()

    await user.click(screen.getByRole('button', { name: /^add rest$/i }))

    expect(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Min')).toHaveValue('60')
    expect(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Default')).toHaveValue('60')
    expect(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Max')).toHaveValue('60')
  })

  it('edits positional rest and sets all values from default', async () => {
    const { user } = await renderNewProgram()
    await user.click(screen.getByRole('button', { name: /^add rest$/i }))

    await user.clear(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Min'))
    await user.type(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Min'), '30')
    await user.clear(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Default'))
    await user.type(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Default'), '90')
    await user.clear(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Max'))
    await user.type(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Max'), '120')
    await user.click(screen.getByRole('button', { name: 'Microcycle 1 Day 1 Activity 2 positional rest Set all from default' }))

    expect(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Min')).toHaveValue('90')
    expect(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Default')).toHaveValue('90')
    expect(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Max')).toHaveValue('90')
  })

  it('reveals and removes freestyle rest fields', async () => {
    const { user } = await renderNewProgram()
    await choosePress(user)

    expect(screen.queryByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Min')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /add rest between sets/i }))

    expect(screen.getByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Min')).toHaveValue('')
    expect(screen.getByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Default')).toHaveValue('')
    expect(screen.getByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Max')).toHaveValue('')

    await user.click(screen.getByRole('button', { name: /remove rest/i }))
    expect(screen.queryByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Min')).not.toBeInTheDocument()
  })

  it('disables Create program for invalid positional rest ordering', async () => {
    const { user } = await renderNewProgram()
    await fillCreateBasics(user)
    await user.click(screen.getByRole('button', { name: /^add rest$/i }))
    await user.clear(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Min'))
    await user.type(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Min'), '90')
    await user.clear(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Default'))
    await user.type(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Default'), '60')

    expect(screen.getByRole('button', { name: /create program/i })).toBeDisabled()
  })

  it('disables Create program for invalid freestyle rest ordering', async () => {
    const { user } = await renderNewProgram()
    await fillCreateBasics(user)
    await user.click(screen.getByRole('button', { name: /add rest between sets/i }))
    await user.type(screen.getByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Min'), '90')
    await user.type(screen.getByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Default'), '60')
    await user.type(screen.getByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Max'), '120')

    expect(screen.getByRole('button', { name: /create program/i })).toBeDisabled()
  })

  it('reopens saved positional and freestyle rest ranges', async () => {
    const db = await makeTestDb()
    await seedExercise(db)
    const rendered = await renderWithProviders(programRoutes(), { db, route: '/programs/new' })
    const { user } = rendered
    await fillCreateBasics(user)

    await user.click(screen.getByRole('button', { name: /^add rest$/i }))
    await user.clear(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Min'))
    await user.type(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Min'), '30')
    await user.clear(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Default'))
    await user.type(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Default'), '45')
    await user.clear(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Max'))
    await user.type(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Max'), '60')

    await user.click(screen.getByRole('button', { name: /add rest between sets/i }))
    await user.type(screen.getByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Min'), '90')
    await user.type(screen.getByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Default'), '120')
    await user.type(screen.getByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Max'), '150')
    await user.click(screen.getByRole('button', { name: /create program/i }))
    expect(await screen.findByText('Programs list')).toBeInTheDocument()

    const [saved] = await new ProgramAuthoringService(db).listPrograms()
    if (!saved) throw new Error('expected saved program')
    rendered.unmount()
    await renderWithProviders(programRoutes(), { db, route: `/programs/${saved.id}/edit` })

    expect(await screen.findByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Min')).toHaveValue('30')
    expect(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Default')).toHaveValue('45')
    expect(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Max')).toHaveValue('60')
    expect(screen.getByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Min')).toHaveValue('90')
    expect(screen.getByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Default')).toHaveValue('120')
    expect(screen.getByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Max')).toHaveValue('150')
  })

  it('gives multiple range editors unique activity-scoped labels and buttons', async () => {
    const { user } = await renderNewProgram()
    await choosePress(user)
    await user.click(screen.getByRole('button', { name: /add rest between sets/i }))
    await user.click(screen.getByRole('button', { name: /^add rest$/i }))
    await user.click(screen.getByRole('button', { name: /^add rest$/i }))

    expect(screen.getByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Min')).toBeInTheDocument()
    expect(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Min')).toBeInTheDocument()
    expect(screen.getByLabelText('Microcycle 1 Day 1 Activity 3 positional rest Min')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Microcycle 1 Day 1 Activity 1 freestyle rest Set all from default' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Microcycle 1 Day 1 Activity 2 positional rest Set all from default' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Microcycle 1 Day 1 Activity 3 positional rest Set all from default' })).toBeInTheDocument()
  })

  it('gives repeated activity indexes in different days unique full-form labels and buttons', async () => {
    const db = await makeTestDb()
    const program = await seedProgramWithCrossDayRests(db)
    await renderWithProviders(programRoutes(), { db, route: `/programs/${program.id}/edit` })

    expect(await screen.findByLabelText('Microcycle 1 Day 1 Activity 1 positional rest Min')).toHaveValue('30')
    expect(screen.getByLabelText('Microcycle 1 Day 2 Activity 1 positional rest Min')).toHaveValue('60')
    expect(screen.getByRole('button', { name: 'Microcycle 1 Day 1 Activity 1 positional rest Set all from default' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Microcycle 1 Day 2 Activity 1 positional rest Set all from default' })).toBeInTheDocument()
  })

  it('persists edited positional and freestyle ranges after Save changes', async () => {
    const db = await makeTestDb()
    const program = await seedProgramWithRanges(db)
    const rendered = await renderWithProviders(programRoutes(), { db, route: `/programs/${program.id}/edit` })
    const { user } = rendered

    await user.clear(await screen.findByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Default'))
    await user.type(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Default'), '50')
    await user.clear(screen.getByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Default'))
    await user.type(screen.getByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Default'), '130')
    await user.click(screen.getByRole('button', { name: /save changes/i }))
    expect(await screen.findByText('Programs list')).toBeInTheDocument()

    rendered.unmount()
    await renderWithProviders(programRoutes(), { db, route: `/programs/${program.id}/edit` })
    expect(await screen.findByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Default')).toHaveValue('50')
    expect(screen.getByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Default')).toHaveValue('130')
  })

  it('persists removal of optional freestyle rest after Save changes', async () => {
    const db = await makeTestDb()
    const program = await seedProgramWithRanges(db)
    const rendered = await renderWithProviders(programRoutes(), { db, route: `/programs/${program.id}/edit` })
    const { user } = rendered

    await user.click(await screen.findByRole('button', { name: /remove rest/i }))
    await user.click(screen.getByRole('button', { name: /save changes/i }))
    expect(await screen.findByText('Programs list')).toBeInTheDocument()

    rendered.unmount()
    await renderWithProviders(programRoutes(), { db, route: `/programs/${program.id}/edit` })
    expect(await screen.findByRole('button', { name: /add rest between sets/i })).toBeInTheDocument()
    expect(screen.queryByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Min')).not.toBeInTheDocument()
  })

  it('reopens edited program detail from the same query client after Save changes', async () => {
    const db = await makeTestDb()
    const program = await seedProgramWithRanges(db)
    const { user } = await renderWithProviders(editableProgramRoutes(), { db, route: `/programs/${program.id}/edit` })

    const nameInput = await screen.findByRole('textbox', { name: /program name/i })
    await user.clear(nameInput)
    await user.type(nameInput, 'Edited Cache Program')
    await user.click(screen.getByRole('button', { name: /save changes/i }))

    expect(await screen.findByText('Edited Cache Program')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^edit$/i }))

    expect(await screen.findByRole('textbox', { name: /program name/i })).toHaveValue('Edited Cache Program')
  })

  it('shows an explicit error when the edit route has no program id', async () => {
    const db = await makeTestDb()
    await renderWithProviders(missingProgramIdRoutes(), { db, route: '/programs/edit' })

    expect(await screen.findByText('Program route is missing an id')).toBeInTheDocument()
  })

  it('clones nested ranges when inverting activities', () => {
    const rest = defaultRestActivity()
    const invertedRest = invertActivityForm(rest)
    if (invertedRest.kind !== 'rest') throw new Error('expected rest activity')
    invertedRest.range.minSeconds = '30'
    expect(rest.range.minSeconds).toBe('60')

    const exercise = {
      ...defaultExerciseActivity(),
      fallbackRestBetweenSets: {
        minSeconds: '60',
        defaultSeconds: '90',
        maxSeconds: '120',
      },
    }
    const invertedExercise = invertActivityForm(exercise)
    if (invertedExercise.kind !== 'exercise' || !invertedExercise.fallbackRestBetweenSets) {
      throw new Error('expected exercise activity with fallback rest')
    }
    invertedExercise.fallbackRestBetweenSets.minSeconds = '30'
    expect(exercise.fallbackRestBetweenSets.minSeconds).toBe('60')
  })
})
