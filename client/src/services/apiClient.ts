import { authService } from './authService'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5300/api'

interface RequestOptions extends RequestInit {
  includeAuth?: boolean
}

/**
 * Make HTTP requests with automatic token inclusion
 */
export async function apiRequest<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  const { includeAuth = true, headers = {}, ...rest } = options

  const finalHeaders = new Headers(headers)
  if (!finalHeaders.has('Content-Type')) finalHeaders.set('Content-Type', 'application/json')

  // Add auth token if available and requested
  if (includeAuth) {
    const token = authService.getToken()
    if (token) {
      finalHeaders.set('Authorization', `Bearer ${token}`)
    }
  }

  const url = endpoint.startsWith('http') ? endpoint : `${API_URL}${endpoint}`
  const timeoutController = new AbortController()
  const timeoutId = window.setTimeout(() => timeoutController.abort(), 15000)
  let response: Response
  try {
    response = await fetch(url, {
      ...rest,
      headers: finalHeaders,
      signal: rest.signal ?? timeoutController.signal,
    })
  } catch (error) {
    if (timeoutController.signal.aborted) throw new Error('The school server took too long to respond. Check the API and database connection, then retry.')
    throw error
  } finally {
    window.clearTimeout(timeoutId)
  }

  if (!response.ok) {
    const error = await response.json().catch(() => ({}))
    throw new Error(error.error || error.message || 'API request failed')
  }

  return response.json()
}

/**
 * GET request helper
 */
export function apiGet<T>(endpoint: string, options?: RequestOptions): Promise<T> {
  return apiRequest<T>(endpoint, { ...options, method: 'GET' })
}

/**
 * POST request helper
 */
export function apiPost<T>(
  endpoint: string,
  body?: unknown,
  options?: RequestOptions
): Promise<T> {
  return apiRequest<T>(endpoint, {
    ...options,
    method: 'POST',
    body: body ? JSON.stringify(body) : undefined,
  })
}

/**
 * PUT request helper
 */
export function apiPut<T>(
  endpoint: string,
  body?: unknown,
  options?: RequestOptions
): Promise<T> {
  return apiRequest<T>(endpoint, {
    ...options,
    method: 'PUT',
    body: body ? JSON.stringify(body) : undefined,
  })
}

/**
 * DELETE request helper
 */
export function apiDelete<T>(endpoint: string, options?: RequestOptions): Promise<T> {
  return apiRequest<T>(endpoint, { ...options, method: 'DELETE' })
}
