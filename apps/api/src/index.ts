import { createApp } from './app.js'
import { readConfig } from './config.js'
import { prisma } from './db.js'
import { createLogger } from './logging.js'

const config = readConfig()
const logger = createLogger(config)
const server = createApp(config).listen(config.port, config.host, () => {
  logger.info({ host: config.host, port: config.port }, 'Servidor HTTP iniciado')
})

async function cleanExpiredSessions() {
  try {
    await prisma.session.deleteMany({ where: { expiresAt: { lte: new Date() } } })
  } catch (error) {
    logger.warn(
      { errorType: error instanceof Error ? error.name : 'Unknown' },
      'Falha na limpeza de sessões expiradas',
    )
  }
}

void cleanExpiredSessions()
const cleanup = setInterval(() => void cleanExpiredSessions(), 15 * 60 * 1000)
cleanup.unref()

function stop(signal: NodeJS.Signals) {
  logger.info({ signal }, 'Encerrando servidor HTTP')
  clearInterval(cleanup)
  server.close((error) => {
    if (error) process.exitCode = 1
    void prisma.$disconnect().catch(() => {
      process.exitCode = 1
      logger.error('Falha ao fechar conexão com banco')
    })
  })
  const deadline = setTimeout(() => server.closeAllConnections(), 10_000)
  deadline.unref()
}

process.once('SIGTERM', stop)
process.once('SIGINT', stop)
