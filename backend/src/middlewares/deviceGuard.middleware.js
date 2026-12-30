import { AuthError } from '../utils/errors.util.js'

/**
 * Owned by: trama-security
 * Extracts & HMAC-hashes the stateless client Device ID + builds server-side network fingerprint.
 */
export function createDeviceGuard({ deviceIdentityService }) {
  function attachDeviceContext(req, _res, next) {
    req.deviceContext = deviceIdentityService.extractContext(req)
    next()
  }

  function requireValidDeviceId(req, _res, next) {
    if (!req.deviceContext?.hasValidDeviceId) {
      return next(
        new AuthError(
          'Valid device fingerprint verification is required for Studio Admin access.',
          'DEVICE_ID_REQUIRED',
          403,
        ),
      )
    }
    return next()
  }

  return Object.freeze({ attachDeviceContext, requireValidDeviceId })
}
