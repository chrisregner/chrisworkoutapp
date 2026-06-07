// ProgramEditPage behavior inventory
//
// - overview shows program name and microcycle summaries
// - entering a microcycle shows that microcycle label and day summaries
// - entering a day shows that day label, validation status, and activity summaries
// - entering an activity shows the correct exercise or rest editor
// - Back/Done returns to the previous stack level without losing unsaved edits
// - moving/removing/inverting microcycles, days, and activities updates visible summaries
// - invalid nested forms disable Create program / Save changes at the public footer
// - removing the only day disables Create program / Save changes at the public footer
// - invalid fallback numeric fields disable Create program / Save changes at the public footer
// - Heavy/Light progression slots disable Create program until a pick is selected
// - creating a valid program persists through real service and returns to /programs
// - editing a saved program persists through real service and returns to /programs

import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { DefinitionsService, ProgramAuthoringService } from '../../../../app'
import { makeTestDb } from '../../../../persistence/testing'
import { renderWithProviders } from '../../../testing/renderWithProviders'
import { idValue, numericValue } from '../../../boundaries/domainValues'
import { ProgramEditPage, ProgramNewPage } from '../ProgramEditPage'
import { ProgramListPage } from '../ProgramListPage'
import {
  defaultExerciseActivity,
  defaultRestActivity,
  invertActivityForm,
} from '../programFormTypes'

type TestUser = Awaited<ReturnType<typeof renderNewProgram>>['user']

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

async function seedExerciseWithHLProgression(db: Awaited<ReturnType<typeof makeTestDb>>) {
  const service = new DefinitionsService(db)
  const equipment = await service.createEquipment({
    name: 'Plates',
    isCombinable: true,
    unit: 'kg',
    pieces: [
      { resistance: 5, quantity: 4, position: 0 },
      { resistance: 10, quantity: 2, position: 1 },
    ],
  })
  const lightPiece = equipment.pieces[0]
  const heavyPiece = equipment.pieces[1]
  if (!lightPiece || !heavyPiece) throw new Error('expected seeded pieces')

  const exercise = await service.createExercise({
    name: 'Squat',
    quantifierType: 'reps',
    equipmentId: idValue(equipment.id),
    shouldCombineResistance: false,
  })

  const progression = await service.createProgression({
    name: 'HL Squat',
    exerciseId: idValue(exercise.id),
    body: {
      kind: 'heavyLight',
      plannedSets: [1, 3],
      plannedReps: [5],
      volumeSets: [
        {
          heavy: {
            sets: 1,
            quantifierValue: 5,
            resistanceSource: [
              {
                piece: {
                  pieceId: idValue(heavyPiece.id),
                  resistance: numericValue(heavyPiece.resistance),
                  totalQuantity: numericValue(heavyPiece.quantity),
                },
                quantityUsed: 1,
              },
            ],
          },
          light: {
            sets: 3,
            quantifierValue: 5,
            resistanceSource: [
              {
                piece: {
                  pieceId: idValue(lightPiece.id),
                  resistance: numericValue(lightPiece.resistance),
                  totalQuantity: numericValue(lightPiece.quantity),
                },
                quantityUsed: 1,
              },
            ],
          },
        },
      ],
    },
  })

  return { exercise, progression }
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

async function openMicrocycle(user: TestUser, label = 'Microcycle 1') {
  await user.click(screen.getByRole('button', { name: label }))
}

async function openDay(user: TestUser, label = 'Day 1') {
  await user.click(screen.getByRole('button', { name: label }))
}

async function openActivity(user: TestUser, label = 'Activity 1: Exercise') {
  await user.click(screen.getByRole('button', { name: label }))
}

async function openFirstExerciseActivity(user: TestUser) {
  await openMicrocycle(user)
  await openDay(user)
  await openActivity(user)
}

async function returnToOverview(user: TestUser) {
  await user.click(screen.getByRole('button', { name: 'Done' }))
  await user.click(screen.getByRole('button', { name: 'Done' }))
  await user.click(screen.getByRole('button', { name: 'Done' }))
}

async function choosePress(user: TestUser) {
  await user.click(screen.getByRole('textbox', { name: 'Exercise' }))
  await user.click(await screen.findByRole('option', { name: 'Press' }))
}

async function chooseExercise(user: TestUser, name: string) {
  await user.click(screen.getByRole('textbox', { name: 'Exercise' }))
  await user.click(await screen.findByRole('option', { name }))
}

async function chooseProgression(user: TestUser, name: string) {
  await user.click(screen.getByRole('textbox', { name: 'Progression' }))
  await user.click(await screen.findByRole('option', { name }))
}

async function replaceFreestyleNumber(user: TestUser, label: 'Sets' | 'Reps / seconds', value: string) {
  const input = screen.getByRole('textbox', { name: label })
  await user.clear(input)
  await user.type(input, value)
}

async function makeDefaultProgramValid(user: TestUser, name = 'Range Program') {
  await user.type(screen.getByRole('textbox', { name: /program name/i }), name)
  await openFirstExerciseActivity(user)
  await choosePress(user)
  await returnToOverview(user)
}

async function openSavedActivity(
  user: TestUser,
  activityLabel = 'Activity 1: Exercise',
) {
  await user.click(await screen.findByRole('button', { name: 'Microcycle 1' }))
  await openDay(user)
  await openActivity(user, activityLabel)
}

async function clickMenuAction(user: TestUser, menuLabel: string, actionLabel: string) {
  await user.click(screen.getByRole('button', { name: menuLabel }))
  await user.click(await screen.findByRole('menuitem', { name: actionLabel }))
}

describe('ProgramEditPage', () => {
  it('overview shows program name and microcycle summaries', async () => {
    await renderNewProgram()

    expect(screen.getByRole('textbox', { name: /program name/i })).toBeInTheDocument()
    expect(screen.getByText('Microcycle 1')).toBeInTheDocument()
    expect(screen.getByText('1 day')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /create program/i })).toBeDisabled()
    expect(screen.queryByRole('textbox', { name: /microcycle label/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Exercise' })).not.toBeInTheDocument()
  })

  it('entering a microcycle shows that microcycle label and day summaries', async () => {
    const { user } = await renderNewProgram()

    await openMicrocycle(user)

    expect(screen.getByRole('heading', { name: 'Microcycle 1' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /microcycle label/i })).toBeInTheDocument()
    expect(screen.getByText('Day 1')).toBeInTheDocument()
    expect(screen.getByText('1 activity')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Exercise' })).not.toBeInTheDocument()
  })

  it('entering a day shows that day label, validation status, and activity summaries', async () => {
    const { user } = await renderNewProgram()
    await openMicrocycle(user)
    await openDay(user)

    expect(screen.getByRole('heading', { name: 'Day 1' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /day label/i })).toBeInTheDocument()
    expect(screen.queryByText(/day must contain at least one exercise slot/i)).not.toBeInTheDocument()
    expect(screen.getByText('Activity 1: Exercise')).toBeInTheDocument()
    expect(screen.getByText(/main, freestyle/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /add rest/i }))
    await clickMenuAction(user, 'Activity 1: Exercise actions', 'Remove activity')
    expect(screen.getByText(/day must contain at least one exercise slot/i)).toBeInTheDocument()
  })

  it('entering an activity shows the correct exercise or rest editor', async () => {
    const { user } = await renderNewProgram()
    await openMicrocycle(user)
    await openDay(user)

    await openActivity(user)
    expect(screen.getByText('EXERCISE')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Exercise' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Done' }))
    await user.click(screen.getByRole('button', { name: /add rest/i }))
    await openActivity(user, 'Activity 2: Rest')

    expect(screen.getByText('REST')).toBeInTheDocument()
    expect(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Min')).toHaveValue('60')
  })

  it('Back/Done returns to the previous stack level without losing unsaved edits', async () => {
    const { user } = await renderNewProgram()

    await user.type(screen.getByRole('textbox', { name: /program name/i }), 'Unsaved Stack')
    await openMicrocycle(user)
    await user.type(screen.getByRole('textbox', { name: /microcycle label/i }), 'Heavy')
    await openDay(user)
    await user.type(screen.getByRole('textbox', { name: /day label/i }), 'Press Day')
    await openActivity(user)
    await choosePress(user)

    await returnToOverview(user)

    expect(screen.getByRole('textbox', { name: /program name/i })).toHaveValue('Unsaved Stack')
    expect(screen.getByText('Heavy')).toBeInTheDocument()
    await openMicrocycle(user, 'Heavy')
    expect(screen.getByText('Press Day')).toBeInTheDocument()
    await openDay(user, 'Press Day')
    await openActivity(user)
    expect(screen.getByRole('textbox', { name: 'Exercise' })).toHaveValue('Press')
  })

  it('moving/removing/inverting microcycles, days, and activities updates visible summaries', async () => {
    const { user } = await renderNewProgram()

    await openMicrocycle(user)
    await user.type(screen.getByRole('textbox', { name: /microcycle label/i }), 'First')
    await user.click(screen.getByRole('button', { name: 'Done' }))
    await user.click(screen.getByRole('button', { name: /add microcycle/i }))
    await openMicrocycle(user, 'Microcycle 2')
    await user.type(screen.getByRole('textbox', { name: /microcycle label/i }), 'Second')
    await user.click(screen.getByRole('button', { name: 'Done' }))

    await clickMenuAction(user, 'Second actions', 'Move up')
    const rowsAfterMove = screen.getAllByText(/First|Second/)
    expect(rowsAfterMove[0]).toHaveTextContent('Second')

    await openMicrocycle(user, 'Second')
    await user.click(screen.getByRole('button', { name: /add day/i }))
    expect(screen.getByText('Day 2')).toBeInTheDocument()
    await clickMenuAction(user, 'Day 2 actions', 'Invert day')
    expect(screen.getByText('Day 3')).toBeInTheDocument()
    await clickMenuAction(user, 'Day 3 actions', 'Remove day')
    expect(screen.queryByText('Day 3')).not.toBeInTheDocument()

    await openDay(user, 'Day 1')
    await user.click(screen.getByRole('button', { name: /add rest/i }))
    expect(screen.getByText('Activity 2: Rest')).toBeInTheDocument()
    await clickMenuAction(user, 'Activity 2: Rest actions', 'Move up')
    const activitiesAfterMove = screen.getAllByText(/Activity [12]:/)
    expect(activitiesAfterMove[0]).toHaveTextContent('Activity 1: Rest')
    await clickMenuAction(user, 'Activity 1: Rest actions', 'Remove activity')
    expect(screen.queryByText('Activity 1: Rest')).not.toBeInTheDocument()
  })

  it('removing the only day disables Create program at the public footer', async () => {
    const { user } = await renderNewProgram()

    await makeDefaultProgramValid(user, 'No Empty Microcycle')
    expect(screen.getByRole('button', { name: /create program/i })).toBeEnabled()

    await openMicrocycle(user)
    await clickMenuAction(user, 'Day 1 actions', 'Remove day')
    await user.click(screen.getByRole('button', { name: 'Done' }))

    expect(screen.getByText('0 days')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /create program/i })).toBeDisabled()
  })

  it('removing the only day disables Save changes at the public footer', async () => {
    const db = await makeTestDb()
    const program = await seedProgramWithRanges(db)
    const { user } = await renderWithProviders(programRoutes(), { db, route: `/programs/${program.id}/edit` })

    expect(await screen.findByRole('button', { name: /save changes/i })).toBeEnabled()

    await openMicrocycle(user)
    await clickMenuAction(user, 'Day 1 actions', 'Remove day')
    await user.click(screen.getByRole('button', { name: 'Done' }))

    expect(screen.getByText('0 days')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /save changes/i })).toBeDisabled()
  })

  it('invalid nested forms disable Create program at the public footer', async () => {
    const { user } = await renderNewProgram()

    await user.type(screen.getByRole('textbox', { name: /program name/i }), 'Invalid Ranges')
    await openFirstExerciseActivity(user)
    await choosePress(user)
    await user.click(screen.getByRole('button', { name: /add rest between sets/i }))
    await user.type(screen.getByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Min'), '90')
    await user.type(screen.getByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Default'), '60')
    await user.type(screen.getByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Max'), '120')
    await returnToOverview(user)

    expect(screen.getByRole('button', { name: /create program/i })).toBeDisabled()
  })

  it('invalid fallback numeric fields disable Create program at the public footer', async () => {
    const { user } = await renderNewProgram()

    await user.type(screen.getByRole('textbox', { name: /program name/i }), 'Invalid Freestyle')
    await openFirstExerciseActivity(user)
    await choosePress(user)
    await replaceFreestyleNumber(user, 'Sets', '0')
    await replaceFreestyleNumber(user, 'Reps / seconds', '1.5')

    expect(screen.getAllByText('Must be a positive whole number')).toHaveLength(2)
    await returnToOverview(user)
    expect(screen.getByRole('button', { name: /create program/i })).toBeDisabled()
  })

  it('invalid fallback numeric fields disable Save changes at the public footer', async () => {
    const db = await makeTestDb()
    const program = await seedProgramWithRanges(db)
    const { user } = await renderWithProviders(programRoutes(), { db, route: `/programs/${program.id}/edit` })

    expect(await screen.findByRole('button', { name: /save changes/i })).toBeEnabled()

    await openSavedActivity(user)
    await replaceFreestyleNumber(user, 'Sets', '1.5')
    await replaceFreestyleNumber(user, 'Reps / seconds', '0')

    expect(screen.getAllByText('Must be a positive whole number')).toHaveLength(2)
    await returnToOverview(user)
    expect(screen.getByRole('button', { name: /save changes/i })).toBeDisabled()
  })

  it('Heavy/Light progression slots disable Create program until a pick is selected', async () => {
    const db = await makeTestDb()
    await seedExerciseWithHLProgression(db)
    const { user } = await renderWithProviders(programRoutes(), { db, route: '/programs/new' })

    await user.type(screen.getByRole('textbox', { name: /program name/i }), 'HL Pick Program')
    await openFirstExerciseActivity(user)
    await chooseExercise(user, 'Squat')
    await chooseProgression(user, 'HL Squat')

    expect(screen.getByText('Heavy/Light pick required for this progression.')).toBeInTheDocument()
    await returnToOverview(user)
    expect(screen.getByRole('button', { name: /create program/i })).toBeDisabled()

    await openFirstExerciseActivity(user)
    await user.click(screen.getByRole('radio', { name: 'Heavy' }))
    await returnToOverview(user)

    expect(screen.getByRole('button', { name: /create program/i })).toBeEnabled()
  })

  it('creating a valid program persists through real service and returns to /programs', async () => {
    const db = await makeTestDb()
    await seedExercise(db)
    const { user } = await renderWithProviders(programRoutes(), { db, route: '/programs/new' })

    await makeDefaultProgramValid(user, 'Persisted Stack')
    await user.click(screen.getByRole('button', { name: /create program/i }))

    expect(await screen.findByText('Programs list')).toBeInTheDocument()
    const saved = await new ProgramAuthoringService(db).listPrograms()
    expect(saved.map(program => program.name)).toContain('Persisted Stack')
  })

  it('editing a saved program persists through real service and returns to /programs', async () => {
    const db = await makeTestDb()
    const program = await seedProgramWithRanges(db)
    const rendered = await renderWithProviders(programRoutes(), { db, route: `/programs/${program.id}/edit` })
    const { user } = rendered

    const nameInput = await screen.findByRole('textbox', { name: /program name/i })
    await user.clear(nameInput)
    await user.type(nameInput, 'Edited Stack')
    await openSavedActivity(user)
    await user.clear(screen.getByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Default'))
    await user.type(screen.getByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Default'), '130')
    await returnToOverview(user)
    await user.click(screen.getByRole('button', { name: /save changes/i }))

    expect(await screen.findByText('Programs list')).toBeInTheDocument()
    rendered.unmount()
    await renderWithProviders(programRoutes(), { db, route: `/programs/${program.id}/edit` })
    expect(await screen.findByRole('textbox', { name: /program name/i })).toHaveValue('Edited Stack')
    await openSavedActivity(user)
    expect(screen.getByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Default')).toHaveValue('130')
  })

  it('reopens saved positional and freestyle rest ranges at their stack activity screens', async () => {
    const db = await makeTestDb()
    await seedExercise(db)
    const rendered = await renderWithProviders(programRoutes(), { db, route: '/programs/new' })
    const { user } = rendered

    await user.type(screen.getByRole('textbox', { name: /program name/i }), 'Range Program')
    await openFirstExerciseActivity(user)
    await choosePress(user)
    await user.click(screen.getByRole('button', { name: /add rest between sets/i }))
    await user.type(screen.getByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Min'), '90')
    await user.type(screen.getByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Default'), '120')
    await user.type(screen.getByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Max'), '150')
    await user.click(screen.getByRole('button', { name: 'Done' }))
    await user.click(screen.getByRole('button', { name: /add rest/i }))
    await openActivity(user, 'Activity 2: Rest')
    await user.clear(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Min'))
    await user.type(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Min'), '30')
    await user.clear(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Default'))
    await user.type(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Default'), '45')
    await user.clear(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Max'))
    await user.type(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Max'), '60')
    await returnToOverview(user)
    await user.click(screen.getByRole('button', { name: /create program/i }))
    expect(await screen.findByText('Programs list')).toBeInTheDocument()

    const [saved] = await new ProgramAuthoringService(db).listPrograms()
    if (!saved) throw new Error('expected saved program')
    rendered.unmount()
    await renderWithProviders(programRoutes(), { db, route: `/programs/${saved.id}/edit` })

    await openSavedActivity(user)
    expect(await screen.findByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Min')).toHaveValue('90')
    expect(screen.getByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Default')).toHaveValue('120')
    expect(screen.getByLabelText('Microcycle 1 Day 1 Activity 1 freestyle rest Max')).toHaveValue('150')
    await user.click(screen.getByRole('button', { name: 'Done' }))
    await openActivity(user, 'Activity 2: Rest')
    expect(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Min')).toHaveValue('30')
    expect(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Default')).toHaveValue('45')
    expect(screen.getByLabelText('Microcycle 1 Day 1 Activity 2 positional rest Max')).toHaveValue('60')
  })

  it('gives repeated activity indexes in different days unique full-form labels and buttons', async () => {
    const db = await makeTestDb()
    const program = await seedProgramWithCrossDayRests(db)
    const { user } = await renderWithProviders(programRoutes(), { db, route: `/programs/${program.id}/edit` })

    await openSavedActivity(user, 'Activity 1: Rest')
    expect(await screen.findByLabelText('Microcycle 1 Day 1 Activity 1 positional rest Min')).toHaveValue('30')
    expect(screen.getByRole('button', { name: 'Microcycle 1 Day 1 Activity 1 positional rest Set all from default' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Done' }))
    await user.click(screen.getByRole('button', { name: 'Done' }))
    await openDay(user, 'Day 2')
    await openActivity(user, 'Activity 1: Rest')
    expect(screen.getByLabelText('Microcycle 1 Day 2 Activity 1 positional rest Min')).toHaveValue('60')
    expect(screen.getByRole('button', { name: 'Microcycle 1 Day 2 Activity 1 positional rest Set all from default' })).toBeInTheDocument()
  })

  it('persists removal of optional freestyle rest after Save changes', async () => {
    const db = await makeTestDb()
    const program = await seedProgramWithRanges(db)
    const rendered = await renderWithProviders(programRoutes(), { db, route: `/programs/${program.id}/edit` })
    const { user } = rendered

    await openSavedActivity(user)
    await user.click(await screen.findByRole('button', { name: /remove rest/i }))
    await returnToOverview(user)
    await user.click(screen.getByRole('button', { name: /save changes/i }))
    expect(await screen.findByText('Programs list')).toBeInTheDocument()

    rendered.unmount()
    await renderWithProviders(programRoutes(), { db, route: `/programs/${program.id}/edit` })
    await openSavedActivity(user)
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
    await user.click(screen.getByRole('button', { name: 'Edited Cache Program actions' }))
    await user.click(screen.getByRole('menuitem', { name: /^edit$/i }))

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
