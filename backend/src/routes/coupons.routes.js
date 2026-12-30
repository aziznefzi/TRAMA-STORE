import { Router } from 'express'
import { validateRequest } from '../middlewares/validate.middleware.js'
import { couponCodeParamsSchema, validateCouponBodySchema } from '../validators/commerce.validator.js'

/**
 * Isolated Route Module: Promo Coupons (`/api/v1/coupons`)
 *   - Guest `POST /validate` enforces Ban Guard + Coupon Brute-Force Anti-Spam + Device ID + Strict Zod.
 *   - Admin routes enforce Ban Guard + Anti-Spam + Device ID + Admin Session.
 */
export function createCouponsRoutes({
  couponsController,
  banGuard,
  antiSpamGuard,
  deviceGuard,
  requireAdminAuth,
}) {
  const router = Router()

  router.post(
    '/validate',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ profile: 'coupon' }),
    deviceGuard.requireValidDeviceId,
    validateRequest({ body: validateCouponBodySchema }),
    couponsController.validate,
  )

  router.get(
    '/',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ profile: 'default' }),
    deviceGuard.requireValidDeviceId,
    requireAdminAuth,
    couponsController.list,
  )

  router.patch(
    '/:code/toggle',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ profile: 'default' }),
    deviceGuard.requireValidDeviceId,
    requireAdminAuth,
    validateRequest({ params: couponCodeParamsSchema }),
    couponsController.toggle,
  )

  return router
}
