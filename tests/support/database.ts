import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const workspace = fileURLToPath(new URL('../../', import.meta.url))

export function isolatedDatabaseUrl() {
  const envFile = new URL('../../.env', import.meta.url)
  if (existsSync(envFile)) process.loadEnvFile(envFile)

  const value = process.env.TEST_DATABASE_URL
  if (!value) throw new Error('Defina TEST_DATABASE_URL para executar os testes com MySQL.')

  const target = new URL(value)
  if (target.protocol !== 'mysql:' || !/^\/[a-z0-9_]+_test$/i.test(target.pathname)) {
    throw new Error('TEST_DATABASE_URL deve apontar para um banco MySQL isolado com sufixo _test.')
  }

  const application = process.env.DATABASE_URL && new URL(process.env.DATABASE_URL)
  if (application && application.pathname === target.pathname) {
    throw new Error('Os bancos de teste e da aplicação devem ter nomes diferentes.')
  }

  return value
}

export function migrateTestDatabase(databaseUrl: string) {
  const prismaCli = fileURLToPath(new URL('../../node_modules/prisma/build/index.js', import.meta.url))
  execFileSync(
    process.execPath,
    [prismaCli, 'migrate', 'deploy', '--schema', 'apps/api/prisma/schema.prisma'],
    {
      cwd: workspace,
      env: { ...process.env, DATABASE_URL: databaseUrl },
      stdio: 'pipe',
    },
  )
}

export function fixtureSuffix() {
  return randomBytes(6).toString('hex')
}

export function fixturePassword() {
  return `${randomBytes(16).toString('hex')}Az9!`
}
