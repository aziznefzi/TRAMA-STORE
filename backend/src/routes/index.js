import { Router } from 'express'

/**
 * Central API v1 Router Registry.
 * Every domain owns its own isolated route file under `src/routes/`.
 *
 * Active Routes (Phase 1 + Phase 2):
 *   - /api/v1/auth      -> auth.routes.js      (Admin-Only Login + 2FA OTP + Captcha + Sessions)
 *   - /api/v1/security  -> security.routes.js  (Progressive Bans, Audit Logs, Anti-Spam Telemetry)
 *   - /api/v1/products  -> products.routes.js  (Storefront Catalog & Admin Product CRUD + Variants)
 *   - /api/v1/orders    -> orders.routes.js    (Guest Atomic Checkout & Admin Order Accept/Status/Delete)
 *   - /api/v1/analytics -> analytics.routes.js (Admin Statistics, Revenue/Orders Charts & Top Pieces)
 *   - /api/v1/coupons   -> coupons.routes.js   (Guest Promo Validation & Admin Coupon Toggle)
 *   - /api/v1/uploads   -> uploads.routes.js   (Magic-Byte Verified Admin Product Image Upload/Serving)
 *   - /api/v1/reviews   -> reviews.routes.js   (Guest Reviews, Public 3-Slot Showcase & Admin Curation)
 */
export function createApiV1Router({
  authRoutes,
  securityRoutes,
  productsRoutes,
  ordersRoutes,
  analyticsRoutes,
  couponsRoutes,
  uploadsRoutes,
  reviewsRoutes,
  banGuard,
  antiSpamGuard,
}) {
  const router = Router()

  router.get(
    '/health',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ profile: 'default' }),
    (_req, res) => {
      res.status(200).json({ ok: true, service: 'trama-backend', phase: 2 })
    },
  )

  router.use('/auth', authRoutes)
  router.use('/security', securityRoutes)
  router.use('/products', productsRoutes)
  router.use('/orders', ordersRoutes)
  router.use('/analytics', analyticsRoutes)
  router.use('/coupons', couponsRoutes)
  router.use('/uploads', uploadsRoutes)
  router.use('/reviews', reviewsRoutes)

  return router
}
