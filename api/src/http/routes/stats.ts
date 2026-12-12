import { Router } from 'express'
import { getStats } from '../../services/stats-service'
import { asyncHandler } from '../errors'
import { requireAuth, requireRole } from '../middlewares/auth'

const router = Router()

router.get(
  '/',
  requireAuth,
  requireRole('admin'),
  asyncHandler(async (_req, res) => {
    res.json(await getStats())
  }),
)

export default router
