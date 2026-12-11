import { describe, expect, it } from 'vitest'
import { readConfig } from '../../apps/api/src/config'
import { hasPermission, type AuthUser } from '../../apps/api/src/middleware/auth'
import { fixturePassword } from '../support/database'

const technician: AuthUser = {
  id: 'tecnico-unitario',
  name: 'Técnico de testes',
  email: 'tecnico@example.test',
  role: 'TECHNICIAN',
  active: true,
  permissions: ['orders:technical', 'orders:read'],
}

describe('permissões por perfil', () => {
  it('permite ao técnico registrar dados operacionais e limita funções financeiras', () => {
    expect(hasPermission(technician, 'orders:write', 'orders:technical')).toBe(true)
    expect(hasPermission(technician, 'orders:financial', 'reports:financial')).toBe(false)
  })

  it('garante acesso administrativo a todas as permissões da aplicação', () => {
    const admin: AuthUser = { ...technician, role: 'ADMIN', permissions: [] }
    expect(hasPermission(admin, 'reports:financial')).toBe(true)
    expect(hasPermission(admin, 'users:write')).toBe(true)
  })
})

describe('configuração de sessão', () => {
  const production = {
    NODE_ENV: 'production',
    APP_ORIGIN: 'https://oficina.example.test',
    DATABASE_URL: 'mysql://localhost/oficina',
    SESSION_SECRET: fixturePassword(),
  }

  it('exige origem HTTPS e mantém o cookie seguro em produção', () => {
    expect(readConfig(production).cookieSecure).toBe(true)
    expect(() => readConfig({ ...production, COOKIE_SECURE: 'false' })).toThrow()
    expect(() => readConfig({ ...production, APP_ORIGIN: 'http://oficina.example.test' })).toThrow()
  })
})
