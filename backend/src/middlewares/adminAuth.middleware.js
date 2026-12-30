import { SECURITY_CONFIG } from '../config/security.config.js'

/**
 * Owned by: trama-auth
 *
 * Protects all Studio Admin endpoints by validating:
 *   1. HttpOnly Access Token JWT signature & expiry
 *   2. Device binding (`dfp === req.deviceContext.deviceHash`)
 *   3. PostgreSQL `AdminSession` non-revoked active state (fail-closed)
 */
export function createAdminAuthMiddleware({ adminAuthService }) {
  const accessCookieName = SECURITY_CONFIG.cookies.accessName

  return async function requireAdminAuth(req, _res, next) {
    try {
      const accessToken = req.cookies?.[accessCookieName]
      const admin = await adminAuthService.verifyAccessSession({
        accessToken,
        deviceContext: req.deviceContext,
        requestId: req.requestId,
      })
      req.admin = admin
      return next()
    } catch (err) {
      return next(err)
    }
  }
}
