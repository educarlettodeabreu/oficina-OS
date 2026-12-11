import type { RoleName, SessionPayload, SessionUser } from '@ordem/shared'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, setCsrfToken } from '../../lib/api'
import { defaultTimezone } from '../../lib/format'

export type Role = RoleName
export type Session = SessionPayload
export type { SessionUser }
export type Company = {
  name: string
  document: string | null
  phone: string | null
  email: string | null
  address: string | null
  timezone: string
}

async function session() {
  const result = await api<Session>('/auth/session')
  setCsrfToken(result.csrfToken)
  return result
}

export function useAuth() {
  const current = useQuery({ queryKey: ['session'], queryFn: session, staleTime: 60_000, retry: false })
  const company = useQuery({
    queryKey: ['settings'],
    queryFn: () => api<Company>('/settings'),
    enabled: Boolean(current.data?.user),
    staleTime: 60_000,
  })
  return {
    ...current,
    ...current.data,
    user: current.data?.user ?? null,
    timezone: company.data?.timezone ?? defaultTimezone,
    company: company.data,
  }
}

export function useSessionActions() {
  const cache = useQueryClient()
  async function login(email: string, password: string) {
    const result = await api<Session>('/auth/login', { method: 'POST', body: { email, password } })
    cache.clear()
    setCsrfToken(result.csrfToken)
    cache.setQueryData(['session'], result)
    return result
  }
  async function logout() {
    await api('/auth/logout', { method: 'POST' })
    setCsrfToken('')
    cache.clear()
    await cache.fetchQuery({ queryKey: ['session'], queryFn: session })
  }
  async function changePassword(currentPassword: string, newPassword: string) {
    const result = await api<Session>('/auth/password', {
      method: 'PATCH',
      body: { currentPassword, newPassword },
    })
    setCsrfToken(result.csrfToken)
    cache.setQueryData(['session'], result)
  }
  return { login, logout, changePassword }
}
