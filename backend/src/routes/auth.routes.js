import { Router } from 'express'
import { validateRequest } from '../middlewares/validate.middleware.js'
import {
  loginBodySchema,
  resendOtpBodySchema,
  verifyOtpBodySchema,
} from '../validators/auth.validator.js'

/**
 * Isolated Route Module: Admin-Only Authentication & 2FA (`/api/v1/auth`)
 * Owned by: trama-auth (protected by trama-ban, trama-spam, trama-security)
 *
 * Notice: Customers have NO accounts/login — all endpoints here are strictly for Studio Admin.
 */
export function createAuthRoutes({
  authController,
  banGuard,
  antiSpamGuard,
  deviceGuard,
  captchaGuard,
  requireAdminAuth,
}) {
  const router = Router()

  // Layer 1 Captcha challenge generation (protected by Ban & Anti-Spam)
  router.get(
    '/captcha',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ isAuthRoute: true }),
    authController.getCaptcha,
  )

  // Step 1: Admin Login (Ban -> Anti-Spam/DDoS -> Device ID -> Zod -> Captcha -> .env Credentials -> Resend 2FA OTP)
  router.post(
    '/login',
    banGuard({ includeAccountScope: true }),
    antiSpamGuard({ isAuthRoute: true }),
    deviceGuard.requireValidDeviceId,
    validateRequest({
      body: loginBodySchema,
      genericErrorMessage:
        'The provided credentials or verification details are incorrect. Please try again.',
      genericStatusCode: 401,
      genericErrorCode: 'INVALID_LOGIN_DETAILS',
    }),
    captchaGuard,
    authController.login,
  )

  // Step 2: 2FA Email OTP Verification (Ban -> Anti-Spam -> Device ID -> Zod -> OTP Check -> HttpOnly Cookies)
  router.post(
    '/verify-otp',
    banGuard({ includeAccountScope: true }),
    antiSpamGuard({ isAuthRoute: true }),
    deviceGuard.requireValidDeviceId,
    validateRequest({
      body: verifyOtpBodySchema,
      genericErrorMessage:
        'The provided verification details are incorrect or expired. Please try again.',
      genericStatusCode: 401,
      genericErrorCode: 'INVALID_VERIFICATION_DETAILS',
    }),
    authController.verifyOtp,
  )

  // Controlled OTP Resend (45s cooldown, max 2 resends, device-bound, zero-oracle validation)
  router.post(
    '/resend-otp',
    banGuard({ includeAccountScope: true }),
    antiSpamGuard({ isAuthRoute: true }),
    deviceGuard.requireValidDeviceId,
    validateRequest({
      body: resendOtpBodySchema,
      genericErrorMessage:
        'The provided verification details are incorrect or expired. Please try again.',
      genericStatusCode: 401,
      genericErrorCode: 'INVALID_VERIFICATION_DETAILS',
    }),
    authController.resendOtp,
  )

  // Rotating Refresh Token Session Renewal (with replay detection)
  // Uses includeAccountScope: false so an authenticated Admin with a valid session cookie is not
  // disrupted by an external temporary ACCOUNT cooldown on the login form.
  router.post(
    '/refresh',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ isAuthRoute: true }),
    deviceGuard.requireValidDeviceId,
    authController.refresh,
  )

  // Current Authenticated Admin Session Probe
  router.get(
    '/me',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ isAuthRoute: false }),
    deviceGuard.requireValidDeviceId,
    requireAdminAuth,
    authController.me,
  )

  // Session Revocation & Cookie Clear
  router.post(
    '/logout',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ isAuthRoute: false }),
    deviceGuard.requireValidDeviceId,
    requireAdminAuth,
    authController.logout,
  )

  // Emergency Global Session Revocation (revokes ALL active Admin sessions across all devices)
  router.post(
    '/logout-all',
    banGuard({ includeAccountScope: false }),
    antiSpamGuard({ isAuthRoute: false }),
    deviceGuard.requireValidDeviceId,
    requireAdminAuth,
    authController.logoutAll,
  )

  return router
}
