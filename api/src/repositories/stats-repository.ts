import { prisma } from './prisma'

export const statsRepository = {
  countByStatus: () => prisma.ticket.groupBy({ by: ['status'], _count: { _all: true } }),
  countByCategory: () => prisma.ticket.groupBy({ by: ['category'], _count: { _all: true } }),
  countByPriority: () => prisma.ticket.groupBy({ by: ['priority'], _count: { _all: true } }),
}
