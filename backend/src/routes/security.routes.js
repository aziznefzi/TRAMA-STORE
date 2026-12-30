import { Router } from 'express'
import { validateRequest } from '../middlewares/validate.middleware.js'
import {
  auditLogsQuerySchema,
  listBansQuerySchema,
  revokeBanBodySchema,
  revokeBanParamsSchema,
} from '../validators/security.validator.js'

/**
 * Isolated Route Module: Security, Progressive Bans & Audit Logs (`/api/v1/security`)
 * Strictly restricted to authenticated Studio Admin sessions.
 */
export function createSecurityRoutes({
  securityController,
  banGuard,
  deviceGuard,
  requireAdminAuth,
}) {
  const router = Router()

  router.use(
    banGuard({ includeAccountScope: true }),
    deviceGuard.requireValidDeviceId,
    requireAdminAuth,
  )

  router.get(
    '/bans',
    validateRequest({ query: listBansQuerySchema }),
    securityController.listBans,
  )

  router.post(
    '/bans/:id/revoke',
    validateRequest({ params: revokeBanParamsSchema, body: revokeBanBodySchema }),
    securityController.revokeBan,
  )

  router.get(
    '/audit-logs',
    validateRequest({ query: auditLogsQuerySchema }),
    securityController.listAuditLogs,
  )

  router.get('/telemetry', securityController.getTelemetry)

  return router
}
