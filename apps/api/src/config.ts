import { z } from 'zod'

const environment = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  HOST: z.string().default('0.0.0.0'),
  DATABASE_URL: z.string().min(1),
  SESSION_SECRET: z.string().min(32),
  SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(12),
  COOKIE_SECURE: z.enum(['true', 'false']).optional(),
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  APP_ORIGIN: z.url().optional(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).optional(),
  STATIC_DIR: z.string().optional(),
})

export function readConfig(source: NodeJS.ProcessEnv = process.env) {
  const result = environment.safeParse(source)
  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join('.')).join(', ')
    throw new Error(`Variáveis de ambiente inválidas (${fields}).`)
  }
  const config = result.data
  const production = config.NODE_ENV === 'production'
  if (production && config.COOKIE_SECURE === 'false') {
    throw new Error('Cookies de produção requerem HTTPS.')
  }
  const origin = config.APP_ORIGIN ? new URL(config.APP_ORIGIN).origin : undefined
  if (production && origin && !origin.startsWith('https://')) {
    throw new Error('A origem da aplicação em produção requer HTTPS.')
  }
  return {
    host: config.HOST,
    port: config.PORT,
    mode: config.NODE_ENV,
    production,
    trustProxy: config.TRUST_PROXY,
    cookieSecure: config.COOKIE_SECURE === 'true' || production,
    sessionSecret: config.SESSION_SECRET,
    sessionDurationMs: config.SESSION_TTL_HOURS * 60 * 60 * 1000,
    origin,
    staticDir: config.STATIC_DIR,
    logLevel: config.LOG_LEVEL ?? (config.NODE_ENV === 'test' ? 'silent' : 'info'),
  }
}

export type AppConfig = ReturnType<typeof readConfig>
