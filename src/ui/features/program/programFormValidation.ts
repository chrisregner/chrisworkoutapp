export function positiveWholeNumberFormError(value: string): string | undefined {
  if (!value.trim()) return 'Required'

  const numericValue = Number(value)
  if (!Number.isFinite(numericValue) || !Number.isInteger(numericValue) || numericValue < 1) {
    return 'Must be a positive whole number'
  }

  return undefined
}
