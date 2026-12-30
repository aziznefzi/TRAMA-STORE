import { Router } from 'express'

/**
 * Central API v1 Router Registry.
 * Every domain owns its own isolated route file under `src/routes/`.
 *
 * Phase 1 Active Routes:
 *   - /api/v1/auth     -> auth.routes.js     (Admin-Only Login + 2FA OTP + Captcha + Sessions)
 *   - /api/v1/security -> security.routes.js (Progressive Bans, Audit Logs, Anti-Spam Telemetry)
 *
 * Reserved for Future Phases (not mounted in Phase 1):
 *   - /api/v1/products -> products.routes.js
 *   - /api/v1/orders   -> orders.routes.js
 *   - /api/v1/coupons  -> coupons.routes.js
 */
export function createApiV1Router({ authRoutes, securityRoutes }) {
  const router = Router()

  router.get('/health', (_req, res) => {
    res.status(200).json({ ok: true, service: 'trama-backend', phase: 1 })
  })

  router.use('/auth', authRoutes)
  router.use('/security', securityRoutes)

  return router
}
