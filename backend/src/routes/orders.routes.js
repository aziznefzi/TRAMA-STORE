import { Router } from 'express'
import { validateRequest } from '../middlewares/validate.middleware.js'
import {
  createOrderBodySchema,
  listOrdersQuerySchema,
  orderIdParamsSchema,
  updateOrderStatusBodySchema,
} from '../validators/order.validator.js'

/**
 * Isolated Route Module: Guest Checkout & Admin Orders Management (`/api/v1/orders`)
 *   - Guest `POST /` enforces Ban Guard + Checkout Anti-Spam Profile + Device ID + Strict Zod (zero client pricing).
 *   - All Admin routes enforce Ban Guard + Anti-Spam + Device ID + Admin Session + Strict Zod.
 */
export function createOrdersRoutes({
  ordersController,
  banGuard,
  antiSpamGuard,
  deviceGuard,
  requireAdminAuth,
}) {
  const router = Router()

  // Guest Checkout (no customer login; protected by Ban Guard + Checkout Anti-Spam + Honeypot + Device ID)
  router.post(
    '/',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ profile: 'checkout' }),
    deviceGuard.requireValidDeviceId,
    validateRequest({ body: createOrderBodySchema }),
    ordersController.create,
  )

  // Admin-Only Order Management
  router.get(
    '/',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ profile: 'default' }),
    deviceGuard.requireValidDeviceId,
    requireAdminAuth,
    validateRequest({ query: listOrdersQuerySchema }),
    ordersController.list,
  )

  router.post(
    '/:id/accept',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ profile: 'default' }),
    deviceGuard.requireValidDeviceId,
    requireAdminAuth,
    validateRequest({ params: orderIdParamsSchema }),
    ordersController.accept,
  )

  router.patch(
    '/:id/status',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ profile: 'default' }),
    deviceGuard.requireValidDeviceId,
    requireAdminAuth,
    validateRequest({ params: orderIdParamsSchema, body: updateOrderStatusBodySchema }),
    ordersController.updateStatus,
  )

  router.delete(
    '/:id',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ profile: 'default' }),
    deviceGuard.requireValidDeviceId,
    requireAdminAuth,
    validateRequest({ params: orderIdParamsSchema }),
    ordersController.remove,
  )

  return router
}
