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
  antiSpamGuard,
  deviceGuard,
  requireAdminAuth,
}) {
  const router = Router()

  // Note: includeAccountScope is false here so an already-authenticated Studio Admin can NEVER
  // be locked out of revoking bans by an external ACCOUNT cooldown (attacker DEVICE/NETWORK bans still block!)
  router.use(
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ isAuthRoute: false }),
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
