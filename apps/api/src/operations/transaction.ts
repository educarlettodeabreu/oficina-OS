import { Prisma } from '@prisma/client'
import { prisma } from '../db.js'
import { HttpError } from '../errors.js'

export async function serializable<T>(operation: (tx: Prisma.TransactionClient) => Promise<T>) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      return await prisma.$transaction(operation, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      })
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2034') {
        throw error
      }
      if (attempt === 3) break
      await new Promise((resolve) => setTimeout(resolve, 15 * 2 ** attempt))
    }
  }
  throw new HttpError(
    409,
    'A operação sofreu uma atualização concorrente. Tente novamente.',
    'CONCURRENT_UPDATE',
  )
}
