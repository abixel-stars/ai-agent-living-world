import type { ApiErrorBody } from './types.js'

/** HTTP error carrying the JSON body the client expects. */
export class ApiError extends Error {
  readonly status: number
  readonly detail?: string

  constructor(status: number, message: string, detail?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
  }

  toBody(): ApiErrorBody {
    return this.detail !== undefined
      ? { error: this.message, detail: this.detail }
      : { error: this.message }
  }
}
