/**
 * Client-side backend configuration. Reads ONLY non-secret env vars.
 * The LLM key never lives in the browser: it stays server-side, and the
 * client learns the provider/model only from GET /api/status.
 */

export interface BackendConfig {
  /** Base URL of the orchestration service, e.g. http://localhost:3000.
   *  Empty means: no service configured, use the local simulation. */
  apiBaseUrl: string
  /**
   * Optional API key sent to the service. Documented honestly: anything
   * shipped to the browser is not a real secret. Only set it when the
   * service requires it and the network already restricts access.
   */
  apiKey: string
}

export function readBackendConfig(): BackendConfig {
  const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined ?? '').trim()
  const apiKey = (import.meta.env.VITE_API_KEY as string | undefined ?? '').trim()
  return {
    apiBaseUrl: apiBaseUrl.replace(/\/$/, ''),
    apiKey,
  }
}

export function isApiConfigured(config: BackendConfig): boolean {
  return config.apiBaseUrl.length > 0
}
