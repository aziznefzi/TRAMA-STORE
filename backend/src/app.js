import cookieParser from 'cookie-parser'
import express from 'express'
import { getEnv } from './config/env.js'
import { createAnalyticsController } from './controllers/analytics.controller.js'
import { createAuthController } from './controllers/auth.controller.js'
import { createCouponsController } from './controllers/coupons.controller.js'
import { createOrdersController } from './controllers/orders.controller.js'
import { createProductsController } from './controllers/products.controller.js'
import { createReviewsController } from './controllers/reviews.controller.js'
import { createSecurityController } from './controllers/security.controller.js'
import { createUploadsController } from './controllers/uploads.controller.js'
import { createPrismaClient } from './database/prisma.js'
import { createAdminAuthMiddleware } from './middlewares/adminAuth.middleware.js'
import { createAntiSpamGuard } from './middlewares/antiSpamGuard.middleware.js'
import { createBanGuard } from './middlewares/banGuard.middleware.js'
import { createCaptchaGuard } from './middlewares/captchaGuard.middleware.js'
import { createCsrfGuard } from './middlewares/csrfGuard.middleware.js'
import { createDeviceGuard } from './middlewares/deviceGuard.middleware.js'
import { createErrorHandler } from './middlewares/error.middleware.js'
import { createSecurityHeadersMiddleware } from './middlewares/securityHeaders.middleware.js'
import { createAnalyticsRoutes } from './routes/analytics.routes.js'
import { createAuthRoutes } from './routes/auth.routes.js'
import { createCouponsRoutes } from './routes/coupons.routes.js'
import { createApiV1Router } from './routes/index.js'
import { createOrdersRoutes } from './routes/orders.routes.js'
import { createProductsRoutes } from './routes/products.routes.js'
import { createReviewsRoutes } from './routes/reviews.routes.js'
import { createSecurityRoutes } from './routes/security.routes.js'
import { createUploadsRoutes } from './routes/uploads.routes.js'
import { createAdminAuthService } from './services/auth/adminAuth.service.js'
import { createMailerService } from './services/auth/mailer.service.js'
import { createOtpService } from './services/auth/otp.service.js'
import { createAnalyticsService } from './services/commerce/analytics.service.js'
import { createCouponService } from './services/commerce/coupon.service.js'
import { createOrderService } from './services/commerce/order.service.js'
import { createProductService } from './services/commerce/product.service.js'
import { createReviewService } from './services/commerce/review.service.js'
import { createUploadService } from './services/commerce/upload.service.js'
import { createAntiSpamService } from './services/security/antiSpam.service.js'
import { createAuditService } from './services/security/audit.service.js'
import { createBanService } from './services/security/ban.service.js'
import { createCaptchaService } from './services/security/captcha.service.js'
import { createDeviceIdentityService } from './services/security/deviceIdentity.service.js'
import { AppError } from './utils/errors.util.js'

/**
 * Composes the Express application with explicit dependency injection
 * so production runs strictly against PostgreSQL + Resend while automated
 * security tests can run deterministically against isolated dependencies.
 */
export function createApp(overrides = {}) {
  const env = overrides.env ?? getEnv()
  const db = overrides.db ?? createPrismaClient()

  // Core Security & Auth Services (mapped cleanly to our 4 Security Agents)
  const auditService = overrides.auditService ?? createAuditService({ db })
  const mailerService = overrides.mailerService ?? createMailerService({ env })
  const deviceIdentityService =
    overrides.deviceIdentityService ?? createDeviceIdentityService({ env })
  const banService =
    overrides.banService ?? createBanService({ db, auditService, mailerService, env })
  const antiSpamService = overrides.antiSpamService ?? createAntiSpamService()
  const captchaService =
    overrides.captchaService ??
    createCaptchaService({ env, fetchImpl: overrides.fetchImpl ?? fetch })
  const otpService =
    overrides.otpService ??
    createOtpService({ db, env, mailerService, banService, auditService })
  const adminAuthService =
    overrides.adminAuthService ??
    createAdminAuthService({ db, env, otpService, banService, auditService })

  // Phase 2 Commerce Services
  const uploadService =
    overrides.uploadService ??
    createUploadService({ auditService, uploadDir: overrides.uploadDir })
  const productService =
    overrides.productService ??
    createProductService({ db, auditService, uploadService })
  const orderService =
    overrides.orderService ??
    createOrderService({ db, auditService })
  const couponService =
    overrides.couponService ??
    createCouponService({ db, auditService })
  const analyticsService =
    overrides.analyticsService ??
    createAnalyticsService({ db, antiSpamService })
  const reviewService =
    overrides.reviewService ??
    createReviewService({ db, auditService })

  // Middleware Pipeline
  const securityHeaders = createSecurityHeadersMiddleware({ env })
  const csrfGuard = createCsrfGuard({ env })
  const deviceGuard = createDeviceGuard({ deviceIdentityService })
  const banGuard = createBanGuard({ banService })
  const antiSpamGuard = createAntiSpamGuard({ antiSpamService, banService, auditService })
  const captchaGuard = createCaptchaGuard({ captchaService, banService, auditService })
  const requireAdminAuth = createAdminAuthMiddleware({ adminAuthService })
  const errorHandler = createErrorHandler({ env })

  // Controllers & Modular Routes
  const authController = createAuthController({
    captchaService,
    adminAuthService,
    otpService,
  })
  const securityController = createSecurityController({
    banService,
    auditService,
    antiSpamService,
  })
  const productsController = createProductsController({ productService })
  const ordersController = createOrdersController({ orderService })
  const analyticsController = createAnalyticsController({ analyticsService })
  const couponsController = createCouponsController({ couponService })
  const uploadsController = createUploadsController({ uploadService })
  const reviewsController = createReviewsController({ reviewService })

  const authRoutes = createAuthRoutes({
    authController,
    banGuard,
    antiSpamGuard,
    deviceGuard,
    captchaGuard,
    requireAdminAuth,
  })

  const securityRoutes = createSecurityRoutes({
    securityController,
    banGuard,
    antiSpamGuard,
    deviceGuard,
    requireAdminAuth,
  })

  const productsRoutes = createProductsRoutes({
    productsController,
    banGuard,
    antiSpamGuard,
    deviceGuard,
    requireAdminAuth,
  })

  const ordersRoutes = createOrdersRoutes({
    ordersController,
    banGuard,
    antiSpamGuard,
    deviceGuard,
    requireAdminAuth,
  })

  const analyticsRoutes = createAnalyticsRoutes({
    analyticsController,
    banGuard,
    antiSpamGuard,
    deviceGuard,
    requireAdminAuth,
  })

  const couponsRoutes = createCouponsRoutes({
    couponsController,
    banGuard,
    antiSpamGuard,
    deviceGuard,
    requireAdminAuth,
  })

  const uploadsRoutes = createUploadsRoutes({
    uploadsController,
    banGuard,
    antiSpamGuard,
    deviceGuard,
    requireAdminAuth,
  })

  const reviewsRoutes = createReviewsRoutes({
    reviewsController,
    banGuard,
    antiSpamGuard,
    deviceGuard,
    requireAdminAuth,
  })

  const apiV1Router = createApiV1Router({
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
  })

  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', env.TRUST_PROXY)

  // Global Security Foundation
  app.use(...securityHeaders)
  app.use(express.json({ limit: '16kb', strict: true }))
  app.use(cookieParser())
  app.use(deviceGuard.attachDeviceContext)
  app.use(csrfGuard)

  // Mount Versioned API
  app.use('/api/v1', apiV1Router)

  // Safe 404 Fallback (never exposes route tree)
  app.use((_req, _res, next) => {
    next(new AppError('Resource not found.', { statusCode: 404, code: 'NOT_FOUND' }))
  })

  app.use(errorHandler)

  return {
    app,
    services: {
      env,
      db,
      auditService,
      mailerService,
      deviceIdentityService,
      banService,
      antiSpamService,
      captchaService,
      otpService,
      adminAuthService,
      uploadService,
      productService,
      orderService,
      couponService,
      analyticsService,
      reviewService,
    },
  }
}
