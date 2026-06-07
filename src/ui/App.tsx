import { Route, Routes } from 'react-router-dom'
import { AppShell } from '@mantine/core'
import { EquipmentDetailPage } from './features/equipment/EquipmentDetailPage'
import { EquipmentEditPage } from './features/equipment/EquipmentEditPage'
import { EquipmentListPage } from './features/equipment/EquipmentListPage'
import { EquipmentNewPage } from './features/equipment/EquipmentNewPage'
import { ExerciseDetailPage } from './features/exercise/ExerciseDetailPage'
import { ExerciseEditPage } from './features/exercise/ExerciseEditPage'
import { ExerciseListPage } from './features/exercise/ExerciseListPage'
import { ExerciseNewPage } from './features/exercise/ExerciseNewPage'
import { ProgramListPage } from './features/program/ProgramListPage'
import { ProgramNewPage, ProgramEditPage } from './features/program/ProgramEditPage'
import { ProgressionBuilderPage } from './features/progression/ProgressionBuilderPage'
import { HomePage } from './features/home/HomePage'
import { BottomNav } from './components/BottomNav'

export function App() {
  return (
    <AppShell footer={{ height: 64 }}>
      <AppShell.Main>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/equipments" element={<EquipmentListPage />} />
          <Route path="/equipments/new" element={<EquipmentNewPage />} />
          <Route path="/equipments/:id" element={<EquipmentDetailPage />} />
          <Route path="/equipments/:id/edit" element={<EquipmentEditPage />} />
          <Route path="/exercises" element={<ExerciseListPage />} />
          <Route path="/exercises/new" element={<ExerciseNewPage />} />
          <Route path="/exercises/:id" element={<ExerciseDetailPage />} />
          <Route path="/exercises/:id/edit" element={<ExerciseEditPage />} />
          <Route path="/exercises/:exerciseId/progressions/new" element={<ProgressionBuilderPage />} />
          <Route path="/progressions/:id" element={<ProgressionBuilderPage />} />
          <Route path="/progressions/:id/edit" element={<ProgressionBuilderPage />} />
          <Route path="/programs" element={<ProgramListPage />} />
          <Route path="/programs/new" element={<ProgramNewPage />} />
          <Route path="/programs/:id/edit" element={<ProgramEditPage />} />
        </Routes>
      </AppShell.Main>
      <AppShell.Footer>
        <BottomNav />
      </AppShell.Footer>
    </AppShell>
  )
}
