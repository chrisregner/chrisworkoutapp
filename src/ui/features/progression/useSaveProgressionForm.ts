import { useEffect, useState } from 'react'
import type { ExerciseDef, ProgressionBodyInput, ProgressionDef, VolumeSetInput } from '../../../domain'
import { restRangeFormError, type RestRangeFormValue } from '../../components/RestRangeEditor'
import {
  buildInitialState,
  cellIdFor,
  type HeavyLightRestForm,
  type HeavyLightPair,
  type OptionalRestRangeForm,
  type ProgressionKind,
  type ResistanceConfig,
  type SortEntry,
} from './saveProgressionState'

type Params = {
  resetKey: string | number
  exercise: ExerciseDef
  progression?: ProgressionDef
  kind?: ProgressionKind
  initialMode?: 'view' | 'edit'
}

export function useSaveProgressionForm({
  resetKey,
  exercise,
  progression,
  kind: kindHint,
  initialMode,
}: Params) {
  const modeForRoute = initialMode ?? (progression ? 'view' : 'edit')
  const [mode, setMode] = useState<'view' | 'edit'>(modeForRoute)

  const [initial] = useState(() => buildInitialState(exercise, progression, kindHint))
  const [kind, setKind] = useState<ProgressionKind>(initial.kind)
  const [name, setName] = useState(initial.name)
  const [setsValues, setSetsValues] = useState<number[]>(initial.setsValues)
  const [repValues, setRepValues] = useState<number[]>(initial.repValues)
  const [configs, setConfigs] = useState<ResistanceConfig[]>(initial.configs)
  const [selectedCells, setSelectedCells] = useState<string[]>(initial.selectedCells)
  const [pairs, setPairs] = useState<HeavyLightPair[]>(initial.pairs)
  const [pendingHeavy, setPendingHeavy] = useState<string | null>(initial.pendingHeavy)
  const [sortOrder, setSortOrder] = useState<[SortEntry, SortEntry, SortEntry]>(initial.sortOrder)
  const [linearRestBetweenSets, setLinearRestBetweenSets] = useState<OptionalRestRangeForm>(
    initial.linearRestBetweenSets,
  )
  const [heavyLightRestBetweenSets, setHeavyLightRestBetweenSets] = useState<HeavyLightRestForm>(
    initial.heavyLightRestBetweenSets,
  )

  function resetToFresh() {
    const fresh = buildInitialState(exercise, progression, kindHint)
    setKind(fresh.kind)
    setName(fresh.name)
    setSetsValues(fresh.setsValues)
    setRepValues(fresh.repValues)
    setConfigs(fresh.configs)
    setSelectedCells(fresh.selectedCells)
    setPairs(fresh.pairs)
    setPendingHeavy(fresh.pendingHeavy)
    setSortOrder(fresh.sortOrder)
    setLinearRestBetweenSets(fresh.linearRestBetweenSets)
    setHeavyLightRestBetweenSets(fresh.heavyLightRestBetweenSets)
  }

  useEffect(() => {
    resetToFresh()
    setMode(modeForRoute)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey])

  useEffect(() => {
    const validConfigIds = new Set(configs.map(c => c.id))
    const validSets = new Set(setsValues)
    const validReps = new Set(repValues)
    function cellValid(cellId: string): boolean {
      const [configId, sStr, rStr] = cellId.split('|')
      return (
        validConfigIds.has(configId ?? '') &&
        validSets.has(Number(sStr)) &&
        validReps.has(Number(rStr))
      )
    }
    setSelectedCells(prev => prev.filter(cellValid))
    setPairs(prev => prev.filter(p => cellValid(p.heavy) && cellValid(p.light)))
    setPendingHeavy(prev => (prev && cellValid(prev) ? prev : null))
  }, [configs, setsValues, repValues])

  function enterEdit() {
    setMode('edit')
  }

  function cancelEdit() {
    resetToFresh()
    setMode('view')
  }

  function toggleCellLinear(cellId: string) {
    setSelectedCells(prev =>
      prev.includes(cellId) ? prev.filter(id => id !== cellId) : [...prev, cellId],
    )
  }

  function toggleCellHeavyLight(cellId: string) {
    if (pendingHeavy === cellId) {
      setPendingHeavy(null)
      return
    }
    if (pendingHeavy === null) {
      setPendingHeavy(cellId)
      return
    }
    setPairs(prev => [...prev, { heavy: pendingHeavy, light: cellId }])
    setPendingHeavy(null)
  }

  function removePair(stepIndex: number) {
    setPairs(prev => prev.filter((_, i) => i !== stepIndex))
  }

  function toggleCell(cellId: string) {
    if (kind === 'linear') toggleCellLinear(cellId)
    else toggleCellHeavyLight(cellId)
  }

  function volumeSetFromCell(
    cellId: string,
    configMap: Map<string, ResistanceConfig>,
  ): VolumeSetInput {
    const [configId, sStr, rStr] = cellId.split('|')
    const config = configMap.get(configId ?? '')!
    return { sets: Number(sStr), quantifierValue: Number(rStr), resistanceSource: config.source }
  }

  function buildBody(): ProgressionBodyInput {
    const configMap = new Map(configs.map(c => [c.id, c]))
    const numericRestRange = (value: RestRangeFormValue) => ({
      minSeconds: Number(value.minSeconds),
      defaultSeconds: Number(value.defaultSeconds),
      maxSeconds: Number(value.maxSeconds),
    })
    if (kind === 'linear') {
      return {
        kind: 'linear',
        volumeSets: selectedCells.map(cellId => volumeSetFromCell(cellId, configMap)),
        plannedSets: setsValues,
        plannedReps: repValues,
        ...(linearRestBetweenSets ? { restBetweenSets: numericRestRange(linearRestBetweenSets) } : {}),
      }
    }
    return {
      kind: 'heavyLight',
      volumeSets: pairs.map(p => ({
        heavy: volumeSetFromCell(p.heavy, configMap),
        light: volumeSetFromCell(p.light, configMap),
      })),
      plannedSets: setsValues,
      plannedReps: repValues,
      ...(heavyLightRestBetweenSets
        ? {
            restBetweenSets: {
              shared: numericRestRange(heavyLightRestBetweenSets.shared),
              ...(heavyLightRestBetweenSets.heavy
                ? { heavy: numericRestRange(heavyLightRestBetweenSets.heavy) }
                : {}),
              ...(heavyLightRestBetweenSets.light
                ? { light: numericRestRange(heavyLightRestBetweenSets.light) }
                : {}),
            },
          }
        : {}),
    }
  }

  const hasSelection = kind === 'linear' ? selectedCells.length > 0 : pairs.length > 0
  const linearRestValid = linearRestBetweenSets === null || !restRangeFormError(linearRestBetweenSets)
  const heavyLightRestValid = heavyLightRestBetweenSets === null || (
    !restRangeFormError(heavyLightRestBetweenSets.shared) &&
    (heavyLightRestBetweenSets.heavy === null || !restRangeFormError(heavyLightRestBetweenSets.heavy)) &&
    (heavyLightRestBetweenSets.light === null || !restRangeFormError(heavyLightRestBetweenSets.light))
  )
  const restValid = kind === 'linear' ? linearRestValid : heavyLightRestValid
  const canSave = name.trim().length > 0 && hasSelection && pendingHeavy === null && restValid

  return {
    kind,
    mode,
    enterEdit,
    cancelEdit,
    name,
    setName,
    setsValues,
    setSetsValues,
    repValues,
    setRepValues,
    configs,
    setConfigs,
    selectedCells,
    pairs,
    pendingHeavy,
    sortOrder,
    setSortOrder,
    linearRestBetweenSets,
    setLinearRestBetweenSets,
    heavyLightRestBetweenSets,
    setHeavyLightRestBetweenSets,
    toggleCell,
    removePair,
    buildBody,
    canSave,
  }
}

export { cellIdFor }
