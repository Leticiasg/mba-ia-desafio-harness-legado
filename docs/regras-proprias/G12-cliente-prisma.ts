// Exemplo de violação da G12. Como aplicar: README.md desta pasta.
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

export function contaChamados() {
  return prisma.ticket.count()
}
