import { Router } from 'express'
import { validateRequest } from '../middlewares/validate.middleware.js'
import {
  createProductBodySchema,
  listProductsQuerySchema,
  productIdParamsSchema,
  setFeaturedProductsBodySchema,
  updateProductBodySchema,
  updateVariantsBodySchema,
} from '../validators/product.validator.js'

/**
 * Isolated Route Module: Storefront Catalog & Admin Product Management (`/api/v1/products`)
 * Every endpoint enforces `banGuard` + `antiSpamGuard`; all mutations also enforce
 * `deviceGuard.requireValidDeviceId` + `requireAdminAuth` + strict Zod validation.
 */
export function createProductsRoutes({
  productsController,
  banGuard,
  antiSpamGuard,
  deviceGuard,
  requireAdminAuth,
}) {
  const router = Router()

  // Public Storefront Catalog (protected against banned devices/networks & DDoS bursts)
  router.get(
    '/',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ profile: 'default' }),
    validateRequest({ query: listProductsQuerySchema }),
    productsController.list,
  )

  // Public Homepage 4-Piece Showcase (registered BEFORE `/:id` so "featured" is not treated as an ID)
  router.get(
    '/featured',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ profile: 'default' }),
    productsController.listFeatured,
  )

  // Admin-Only Homepage 4-Slot Curation (0..4 pinned pieces; empty array restores Auto Latest-4)
  router.put(
    '/featured',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ profile: 'default' }),
    deviceGuard.requireValidDeviceId,
    requireAdminAuth,
    validateRequest({ body: setFeaturedProductsBodySchema }),
    productsController.setFeatured,
  )

  router.get(
    '/:id',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ profile: 'default' }),
    validateRequest({ params: productIdParamsSchema }),
    productsController.getById,
  )

  // Admin-Only Catalog Mutations (Ban -> Anti-Spam -> Device ID -> Admin Session -> Strict Zod)
  router.post(
    '/',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ profile: 'default' }),
    deviceGuard.requireValidDeviceId,
    requireAdminAuth,
    validateRequest({ body: createProductBodySchema }),
    productsController.create,
  )

  router.patch(
    '/:id',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ profile: 'default' }),
    deviceGuard.requireValidDeviceId,
    requireAdminAuth,
    validateRequest({ params: productIdParamsSchema, body: updateProductBodySchema }),
    productsController.update,
  )

  router.patch(
    '/:id/variants',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ profile: 'default' }),
    deviceGuard.requireValidDeviceId,
    requireAdminAuth,
    validateRequest({ params: productIdParamsSchema, body: updateVariantsBodySchema }),
    productsController.updateVariants,
  )

  router.delete(
    '/:id',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ profile: 'default' }),
    deviceGuard.requireValidDeviceId,
    requireAdminAuth,
    validateRequest({ params: productIdParamsSchema }),
    productsController.remove,
  )

  return router
}
