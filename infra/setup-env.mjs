import { randomBytes } from 'node:crypto'
import { writeFileSync } from 'node:fs'

const random = (bytes = 24) => randomBytes(bytes).toString('hex')
const mysqlPort = process.env.MYSQL_PORT || '3306'
const port = process.env.PORT || '3000'
for (const value of [mysqlPort, port]) {
  if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 65_535) {
    throw new Error('Informe portas entre 1 e 65535.')
  }
}
const mysqlPassword = random()
const demoPassword = 'Demo!' + random(10)
const connection = 'mysql://oficina:' + mysqlPassword
const contents = [
  'MYSQL_ROOT_PASSWORD=' + random(),
  'MYSQL_PASSWORD=' + mysqlPassword,
  'MYSQL_PORT=' + mysqlPort,
  'DATABASE_URL=' + connection + '@127.0.0.1:' + mysqlPort + '/oficina',
  'DOCKER_DATABASE_URL=' + connection + '@db:3306/oficina',
  'TEST_DATABASE_URL=' + connection + '@127.0.0.1:' + mysqlPort + '/oficina_test',
  'SESSION_SECRET=' + random(48),
  'PORT=' + port,
  'APP_ORIGIN=http://localhost:' + port,
  'COOKIE_SECURE=false',
  'SESSION_TTL_HOURS=12',
  'SEED_DEMO=true',
  'DEMO_PASSWORD=' + demoPassword,
]
try {
  const path = new URL('../.env', import.meta.url)
  writeFileSync(path, contents.join('\n') + '\n', { mode: 0o600, flag: 'wx' })
  console.log('Arquivo .env criado. Consulte DEMO_PASSWORD para entrar após o seed.')
} catch (error) {
  if (error.code !== 'EEXIST') throw error
  console.error('O arquivo .env já existe. Preserve-o e ajuste a configuração existente.')
  process.exitCode = 1
}
