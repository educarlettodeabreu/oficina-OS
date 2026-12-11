export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export type PageInfo = {
  page: number
  pageSize: number
  total: number
  totalPages?: number
}

export type Page<T> = { data: T[]; meta: PageInfo }

type ApiOptions = Omit<RequestInit, 'body'> & { body?: unknown }

const prefix = '/api/v1'
let csrfToken = ''

export function setCsrfToken(token: string) {
  csrfToken = token
}

async function request<T>(path: string, { body, ...options }: ApiOptions = {}) {
  const headers = new Headers(options.headers)
  if (body !== undefined) headers.set('Content-Type', 'application/json')
  if (options.method && !['GET', 'HEAD', 'OPTIONS'].includes(options.method.toUpperCase())) {
    headers.set('X-CSRF-Token', csrfToken)
  }

  let response: Response
  try {
    response = await fetch(prefix + path, {
      ...options,
      credentials: 'same-origin',
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError('Não foi possível conectar ao servidor.', 0)
  }

  if (response.status === 204) return undefined as T
  const result = await response.json().catch(() => null)
  if (!response.ok) {
    if (
      (response.status === 401 && !path.startsWith('/auth/')) ||
      result?.error?.code === 'INVALID_CSRF'
    ) {
      window.dispatchEvent(new Event('oficina:session-expired'))
    }
    const fallback =
      response.status === 401 ? 'Sua sessão expirou.' : 'Não foi possível concluir a solicitação.'
    throw new ApiError(
      result?.error?.message ?? result?.message ?? fallback,
      response.status,
      result?.error?.code,
    )
  }
  return result as T
}

export async function api<T>(path: string, options?: ApiOptions): Promise<T> {
  const response = await request<{ data: T } | undefined>(path, options)
  return response?.data as T
}

export function apiPage<T>(path: string, options?: ApiOptions) {
  return request<Page<T>>(path, options)
}

export function query(params: Record<string, string | number | boolean | null | undefined>) {
  const values = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') values.set(key, String(value))
  }
  const suffix = values.toString()
  return suffix ? '?' + suffix : ''
}

export function apiUrl(path: string) {
  return prefix + path
}
