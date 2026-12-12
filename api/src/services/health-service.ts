import { prisma } from '../repositories/prisma'

export async function checkDatabase() {
  await prisma.$queryRaw`SELECT 1`
}
