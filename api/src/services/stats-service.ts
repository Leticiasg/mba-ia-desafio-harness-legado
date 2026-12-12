import { statsRepository } from '../repositories/stats-repository'

export async function getStats() {
  const [statusRows, categoryRows, priorityRows] = await Promise.all([
    statsRepository.countByStatus(),
    statsRepository.countByCategory(),
    statsRepository.countByPriority(),
  ])

  const byStatus = { open: 0, in_progress: 0, resolved: 0 }
  statusRows.forEach((row) => {
    byStatus[row.status] = row._count._all
  })

  const byCategory = { billing: 0, technical: 0, account: 0, other: 0, untriaged: 0 }
  categoryRows.forEach((row) => {
    byCategory[row.category || 'untriaged'] = row._count._all
  })

  const byPriority = { low: 0, medium: 0, high: 0, urgent: 0, untriaged: 0 }
  priorityRows.forEach((row) => {
    byPriority[row.priority || 'untriaged'] = row._count._all
  })

  return { byStatus, byCategory, byPriority }
}
