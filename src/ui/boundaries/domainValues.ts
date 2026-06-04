import type {
  PositiveInt,
  PositiveNumber,
  SlotRole,
  Uuid,
} from '../../domain'

export function idValue(id: Uuid): string {
  return id
}

export function numericValue(value: PositiveInt | PositiveNumber): number {
  return Number(value)
}

export function optionalString(value: string): string | undefined {
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

export function slotRoleFromSelect(value: string | null, fallback: SlotRole): SlotRole {
  return value === 'warmup' || value === 'main' || value === 'cooldown' ? value : fallback
}

export function heavyLightPickFromValue(value: string): '' | 'heavy' | 'light' {
  return value === 'heavy' || value === 'light' ? value : ''
}

export function optionalHeavyLightPick(value: '' | 'heavy' | 'light'): 'heavy' | 'light' | undefined {
  return value === '' ? undefined : value
}
