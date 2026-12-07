import { homedir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Server configuration, read only from environment variables. Keys come
 * only from env vars, never from code, and are never logged.
 */

export type LlmProvider = 'openai' | 'gemini' | 'anthropic' | 'compatible'

const PROVIDERS: LlmProvider[] = ['openai', 'gemini', 'anthropic', 'compatible']

function readTrimmed(name: string): string | undefined {
  const raw = process.env[name]
  if (raw === undefined) return undefined
  const value = raw.trim()
  return value === '' ? undefined : value
}

function readInt(name: string, fallback: number): number {
  const raw = readTrimmed(name)
  if (raw === undefined) return fallback
  const parsed = Number.parseInt(raw, 10)
  return Number.isFinite(parsed) ? parsed : fallback
}

function readFloat(name: string, fallback: number): number {
  const raw = readTrimmed(name)
  if (raw === undefined) return fallback
  const parsed = Number.parseFloat(raw)
  return Number.isFinite(parsed) ? parsed : fallback
}

function expandHome(value: string): string {
  if (value === '~') return homedir()
  if (value.startsWith('~/')) return path.join(homedir(), value.slice(2))
  return value
}

/** Directory that holds this service: server/, the parent of src/ or dist/. */
export function serverDir(): string {
  const here = path.dirname(fileURLToPath(import.meta.url))
  return path.resolve(here, '..')
}

function defaultDataFile(): string {
  return path.join(homedir(), '.aac-living-world', 'server-data.json')
}

function resolveProvider(): LlmProvider {
  const raw = readTrimmed('LLM_PROVIDER')?.toLowerCase()
  if (raw !== undefined && (PROVIDERS as string[]).includes(raw)) {
    return raw as LlmProvider
  }
  if (raw !== undefined) {
    console.warn(`LLM_PROVIDER "${raw}" tidak dikenal, memakai openai.`)
  }
  return 'openai'
}

const PROVIDER_DEFAULT_BASE_URL: Record<LlmProvider, string | undefined> = {
  openai: 'https://api.openai.com/v1',
  gemini: 'https://generativelanguage.googleapis.com',
  anthropic: 'https://api.anthropic.com',
  compatible: undefined,
}

const PROVIDER_DEFAULT_MODEL: Record<LlmProvider, string> = {
  openai: 'gpt-4o-mini',
  gemini: 'gemini-2.0-flash',
  anthropic: 'claude-3-5-haiku-latest',
  compatible: 'default',
}

export interface ServerConfig {
  port: number
  host: string
  /** Undefined means no auth. A browser-held key is not a real secret. */
  apiKey: string | undefined
  dataFile: string
  workspaceDir: string
  llmProvider: LlmProvider
  llmApiKey: string | undefined
  llmModel: string
  llmBaseUrl: string | undefined
  llmTimeoutMs: number
  taskTimeoutMs: number
  toolTimeoutMs: number
  turnIntervalMs: number
  costPer1kTokensRp: number
}

const provider = resolveProvider()
const llmBaseUrl = readTrimmed('LLM_BASE_URL') ?? PROVIDER_DEFAULT_BASE_URL[provider]

export const config: ServerConfig = {
  port: readInt('PORT', 3001),
  host: readTrimmed('HOST') ?? '127.0.0.1',
  apiKey: readTrimmed('API_KEY'),
  dataFile: expandHome(readTrimmed('DATA_FILE') ?? defaultDataFile()),
  workspaceDir: expandHome(readTrimmed('WORKSPACE_DIR') ?? serverDir()),
  llmProvider: provider,
  llmApiKey: readTrimmed('LLM_API_KEY'),
  llmModel: readTrimmed('LLM_MODEL') ?? PROVIDER_DEFAULT_MODEL[provider],
  llmBaseUrl,
  llmTimeoutMs: readInt('LLM_TIMEOUT_MS', 30000),
  taskTimeoutMs: readInt('TASK_TIMEOUT_MS', 300000),
  toolTimeoutMs: readInt('TOOL_TIMEOUT_MS', 10000),
  turnIntervalMs: Math.max(2000, readInt('TURN_INTERVAL_MS', 8000)),
  costPer1kTokensRp: readFloat('COST_PER_1K_TOKENS_RP', 0),
}

/**
 * Live mode needs a key, and the compatible provider also needs a base
 * URL. Anything else runs in clearly labeled simulated mode and never
 * calls the network for model work.
 */
export const LLM_CONFIGURED =
  config.llmApiKey !== undefined &&
  (config.llmProvider !== 'compatible' || config.llmBaseUrl !== undefined)
