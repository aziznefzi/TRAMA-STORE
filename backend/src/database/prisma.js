import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis

export function createPrismaClient() {
  if (!globalForPrisma.__tramaPrisma) {
    globalForPrisma.__tramaPrisma = new PrismaClient({
      log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    })
  }
  return globalForPrisma.__tramaPrisma
}

export async function verifyDatabaseConnection(prisma) {
  await prisma.$queryRaw`SELECT 1`
}
