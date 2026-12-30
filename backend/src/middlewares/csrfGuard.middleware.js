import { SECURITY_CONFIG } from '../config/security.config.js'
import { AuthError } from '../utils/errors.util.js'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * Owned by: trama-security
 *
 * Defense-in-depth CSRF protection for cookie-authenticated & auth-mutation routes:
 *   1. Validates `Origin` (or `Referer` origin) against strict `CORS_ORIGINS` allowlist.
 *   2. Requires custom header `X-Requested-With: TRAMA-Studio` (cannot be forged by simple cross-site HTML forms).
 */
export function createCsrfGuard({ env }) {
  const allowedOrigins = new Set(env.CORS_ORIGINS)
  const { csrfHeaderName, csrfHeaderExpected } = SECURITY_CONFIG.cookies

  return function csrfGuard(req, _res, next) {
    if (SAFE_METHODS.has(req.method)) return next()

    const customHeader = req.get(csrfHeaderName)
    if (customHeader !== csrfHeaderExpected) {
      return next(
        new AuthError('Missing or invalid security request header.', 'CSRF_HEADER_INVALID', 403),
      )
    }

    const origin = req.get('origin')
    const referer = req.get('referer')

    let resolvedOrigin = origin || ''
    if (!resolvedOrigin && referer) {
      try {
        resolvedOrigin = new URL(referer).origin
      } catch {
        resolvedOrigin = ''
      }
    }

    // In production, ALWAYS require an explicitly allowed Origin/Referer
    if (env.IS_PROD && !allowedOrigins.has(resolvedOrigin)) {
      return next(new AuthError('Cross-site request blocked.', 'CSRF_ORIGIN_DENIED', 403))
    }

    // In dev/test, reject any present Origin that isn't on the allowlist
    if (resolvedOrigin && !allowedOrigins.has(resolvedOrigin)) {
      return next(new AuthError('Cross-site request blocked.', 'CSRF_ORIGIN_DENIED', 403))
    }

    return next()
  }
}
