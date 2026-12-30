import { createApp } from './app.js'
import { getEnv } from './config/env.js'
import { createPrismaClient, verifyDatabaseConnection } from './database/prisma.js'
import { ensureInitialCatalogSeed } from './database/seed.js'
import { logger } from './utils/logger.util.js'

async function startServer() {
  const env = getEnv()
  const db = createPrismaClient()

  // Fail closed at boot if PostgreSQL is unreachable (Security > Performance)
  try {
    await verifyDatabaseConnection(db)
  } catch (err) {
    logger.error(
      'PostgreSQL is unreachable — refusing to start in fail-closed mode. Start local PostgreSQL (`docker compose up -d` inside backend/) or set your Neon/Supabase DATABASE_URL in backend/.env, then run `npm run prisma:push`.',
      { message: err.message },
    )
    await db.$disconnect().catch(() => {})
    process.exit(1)
  }
  logger.info('PostgreSQL connection verified')
  await ensureInitialCatalogSeed(db)
  logger.info('Initial TRAMA catalog & coupon seed verified')

  const { app } = createApp({ env, db })

  const server = app.listen(env.PORT, () => {
    logger.info('TRAMA security-first backend listening', {
      port: env.PORT,
      env: env.NODE_ENV,
      captchaProvider: env.CAPTCHA_PROVIDER,
    })
  })

  // Slowloris / slow-body DoS protection timeouts
  server.headersTimeout = 15_000
  server.requestTimeout = 30_000
  server.keepAliveTimeout = 65_000

  const shutdown = async (signal) => {
    logger.info('Graceful shutdown initiated', { signal })
    server.close(async () => {
      await db.$disconnect().catch(() => {})
      process.exit(0)
    })
  }

  process.on('SIGINT', () => shutdown('SIGINT'))
  process.on('SIGTERM', () => shutdown('SIGTERM'))
}

startServer().catch((err) => {
  logger.error('Fatal backend startup error', { message: err.message })
  process.exit(1)
})
