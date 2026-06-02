export type DevInstanceConfig = {
  appPort: number
  bridgePort: number
  bridgeHost: string
}

export function loadDevInstanceConfig(options?: {
  cwd?: string
  env?: Record<string, string | undefined>
}): DevInstanceConfig

export const devInstanceConfig: DevInstanceConfig
