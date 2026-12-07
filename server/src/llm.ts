import { config } from './config.js'

/**
 * LLM provider adapters. Only three wire shapes are supported:
 * OpenAI-compatible chat completions, Gemini generateContent, and
 * Anthropic messages. The API key is sent only to the configured
 * provider, only over HTTPS in normal use, and is never logged.
 * When no key is configured the caller must not reach this module at
 * all: simulated mode never calls the network.
 */

export interface LlmMessage {
  role: 'user' | 'assistant'
  text: string
}

export interface LlmResult {
  text: string
  tokensUsed: number
  model: string
}

export function llmCostRp(tokensUsed: number): number {
  return Math.round((tokensUsed / 1000) * config.costPer1kTokensRp)
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}...` : text
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error(`Provider ${config.llmProvider} kehabisan waktu setelah ${timeoutMs} ms.`)
    }
    throw error
  } finally {
    clearTimeout(timer)
  }
}

async function readErrorDetail(res: Response): Promise<string> {
  try {
    const text = await res.text()
    if (!text) return `HTTP ${res.status}`
    const parsed = JSON.parse(text) as { error?: { message?: string } | string; message?: string }
    const message =
      typeof parsed.error === 'string'
        ? parsed.error
        : (parsed.error?.message ?? parsed.message)
    return `HTTP ${res.status}${message ? `: ${truncate(message, 200)}` : ''}`
  } catch {
    return `HTTP ${res.status}`
  }
}

function textFromParts(parts: unknown): string {
  if (!Array.isArray(parts)) return ''
  const texts: string[] = []
  for (const part of parts) {
    if (typeof part === 'object' && part !== null && 'text' in part) {
      const text = (part as { text?: unknown }).text
      if (typeof text === 'string') texts.push(text)
    }
  }
  return texts.join('')
}

async function callOpenAiCompatible(
  system: string,
  messages: LlmMessage[],
): Promise<LlmResult> {
  const baseUrl = (config.llmBaseUrl ?? '').replace(/\/$/, '')
  const res = await fetchWithTimeout(
    `${baseUrl}/chat/completions`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.llmApiKey ?? ''}`,
      },
      body: JSON.stringify({
        model: config.llmModel,
        messages: [
          { role: 'system', content: system },
          ...messages.map((m) => ({ role: m.role, content: m.text })),
        ],
        temperature: 0.7,
        max_tokens: 1024,
      }),
    },
    config.llmTimeoutMs,
  )
  if (!res.ok) {
    throw new Error(`Provider ${config.llmProvider} gagal (${await readErrorDetail(res)}).`)
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: unknown } }>
    usage?: { total_tokens?: number; prompt_tokens?: number; completion_tokens?: number }
  }
  const choice = data.choices?.[0]
  const content = choice?.message?.content
  const text = typeof content === 'string' ? content : textFromParts(content)
  if (!text.trim()) throw new Error(`Provider ${config.llmProvider} menjawab tanpa teks.`)
  const usage = data.usage
  const tokensUsed =
    usage?.total_tokens ?? (usage?.prompt_tokens ?? 0) + (usage?.completion_tokens ?? 0)
  return { text: text.trim(), tokensUsed, model: config.llmModel }
}

async function callGemini(system: string, messages: LlmMessage[]): Promise<LlmResult> {
  const baseUrl = (config.llmBaseUrl ?? '').replace(/\/$/, '')
  const url = `${baseUrl}/v1beta/models/${encodeURIComponent(config.llmModel)}:generateContent`
  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': config.llmApiKey ?? '',
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: messages.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.text }],
        })),
        generationConfig: { temperature: 0.7, maxOutputTokens: 1024 },
      }),
    },
    config.llmTimeoutMs,
  )
  if (!res.ok) {
    throw new Error(`Provider gemini gagal (${await readErrorDetail(res)}).`)
  }
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: unknown } }>
    usageMetadata?: { totalTokenCount?: number }
  }
  const text = textFromParts(data.candidates?.[0]?.content?.parts)
  if (!text.trim()) throw new Error('Provider gemini menjawab tanpa teks.')
  return {
    text: text.trim(),
    tokensUsed: data.usageMetadata?.totalTokenCount ?? 0,
    model: config.llmModel,
  }
}

async function callAnthropic(system: string, messages: LlmMessage[]): Promise<LlmResult> {
  const baseUrl = (config.llmBaseUrl ?? '').replace(/\/$/, '')
  const res = await fetchWithTimeout(
    `${baseUrl}/v1/messages`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': config.llmApiKey ?? '',
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: config.llmModel,
        max_tokens: 1024,
        temperature: 0.7,
        system,
        messages: messages.map((m) => ({ role: m.role, content: m.text })),
      }),
    },
    config.llmTimeoutMs,
  )
  if (!res.ok) {
    throw new Error(`Provider anthropic gagal (${await readErrorDetail(res)}).`)
  }
  const data = (await res.json()) as {
    content?: Array<{ type?: string; text?: string }>
    usage?: { input_tokens?: number; output_tokens?: number }
  }
  const text = (data.content ?? [])
    .filter((block) => block.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text as string)
    .join('')
  if (!text.trim()) throw new Error('Provider anthropic menjawab tanpa teks.')
  const tokensUsed = (data.usage?.input_tokens ?? 0) + (data.usage?.output_tokens ?? 0)
  return { text: text.trim(), tokensUsed, model: config.llmModel }
}

/** One model call. Throws on provider error or timeout; never fakes success. */
export async function callLlm(system: string, messages: LlmMessage[]): Promise<LlmResult> {
  if (config.llmProvider === 'gemini') return callGemini(system, messages)
  if (config.llmProvider === 'anthropic') return callAnthropic(system, messages)
  return callOpenAiCompatible(system, messages)
}
