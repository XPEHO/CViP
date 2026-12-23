/** Single HTTP client of the application: JSON requests on `/api` with the session cookie, and conversion of errors into `ApiError`. */
import { ApiError, type ApiErrorCode } from './api-error'

/** Common prefix of the API addresses (same origin: Vite proxy in dev, nginx in production). */
export const BASE_URL = '/api'

/** Error body returned by the backend. */
interface BackendErrorBody {
  code?: ApiErrorCode
  message?: string
  details?: unknown
}

let onSessionExpired: (() => void) | null = null

/** Registers what to do when the server ends the session (expired token, disabled account). */
export function setSessionExpiredHandler(handler: (() => void) | null): void {
  onSessionExpired = handler
}

/** Converts an error response into an `ApiError`; without a usable JSON body it is `INTERNAL_ERROR`. */
async function toApiError(response: Response): Promise<ApiError> {
  let body: BackendErrorBody | null = null
  try {
    body = (await response.json()) as BackendErrorBody
  } catch {
    // Non-JSON response (proxy down, nginx error page): no usable code.
  }
  return new ApiError(
    body?.code ?? 'INTERNAL_ERROR',
    response.status,
    body?.message ?? 'Erreur inattendue.',
    body?.details,
  )
}

/** Sends a request and returns the raw response; throws `ApiError` on failure. */
async function send(path: string, init: RequestInit): Promise<Response> {
  let response: Response
  try {
    // The session travels in an HttpOnly cookie, sent by the browser on same-origin requests: this code never sees it.
    response = await fetch(`${BASE_URL}${path}`, {
      ...init,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...init.headers },
    })
  } catch {
    throw new ApiError('NETWORK_ERROR', 0, 'Le serveur est injoignable.')
  }
  if (!response.ok) {
    const error = await toApiError(response)
    if (error.code === 'INVALID_TOKEN') onSessionExpired?.()
    throw error
  }
  return response
}

/** Sends a request to the API and returns the JSON body; throws `ApiError` on failure. */
export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await send(path, init)
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

/** Whether the server answers at all, even with an error. */
export async function isServerReachable(): Promise<boolean> {
  try {
    await send('/health', {})
    return true
  } catch (error) {
    return !(error instanceof ApiError && error.code === 'NETWORK_ERROR')
  }
}

/** Fetches a text resource of the API (HTML preview of a CV). */
export async function requestText(path: string, init: RequestInit = {}): Promise<string> {
  return (await send(path, init)).text()
}

/** Fetches a file of the API (PDF of a CV). */
export async function requestBlob(path: string): Promise<Blob> {
  return (await send(path, {})).blob()
}

/** Name a `Content-Disposition` header gives its file, the encoded one first: it alone holds every letter. */
function fileNameOf(disposition: string): string | null {
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1]
  if (encoded) return decodeURIComponent(encoded)
  return /filename="([^"]*)"/i.exec(disposition)?.[1] ?? null
}

/** Fetches a file of the API with the name the server gives it. */
export async function requestFile(path: string): Promise<{ blob: Blob; name: string | null }> {
  const response = await send(path, {})
  const name = fileNameOf(response.headers.get('Content-Disposition') ?? '')
  return { blob: await response.blob(), name }
}
