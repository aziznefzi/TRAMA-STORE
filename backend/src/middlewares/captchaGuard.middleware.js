import { AuthError } from '../utils/errors.util.js'

const GENERIC_LOGIN_ERROR =
  'The provided credentials or verification details are incorrect. Please try again.'

/**
 * Owned by: trama-auth + trama-security
 *
 * Layer 1 Captcha Gate: executes BEFORE Admin credential checks.
 * Escalates suspected instant bot solves directly to trama-ban (`SEVERE`).
 * Returns a uniform generic error on non-ban failures so attackers cannot tell
 * whether captcha, email, or password caused the rejection (zero-oracle policy).
 */
export function createCaptchaGuard({ captchaService, banService, auditService }) {
  return async function captchaGuard(req, _res, next) {
    try {
      const ctx = req.deviceContext
      const { captchaToken, captchaAnswer, turnstileToken } = req.body || {}

      await captchaService.verify({
        captchaToken,
        captchaAnswer,
        turnstileToken,
        deviceHash: ctx.deviceHash,
        clientIp: ctx.clientIp,
      })

      return next()
    } catch (err) {
      const ctx = req.deviceContext
      await auditService.record({
        eventType: 'CAPTCHA_FAILED',
        severity: err.botSuspected ? 'HIGH' : 'WARN',
        deviceHash: ctx?.deviceHash || null,
        networkHash: ctx?.networkHash || null,
        requestId: req.requestId,
        metadata: { botSuspected: Boolean(err.botSuspected), message: err.message },
      })

      if (err.botSuspected) {
        try {
          // Ban ONLY the attacker's DEVICE + NETWORK — never lock the global Admin ACCOUNT!
          const ban = await banService.recordViolation({
            severity: 'SEVERE',
            reason: 'Automated bot-speed captcha submission detected',
            deviceHash: ctx?.deviceHash || null,
            networkHash: ctx?.networkHash || null,
            accountHash: null,
            signals: ['BOT_SPEED_CAPTCHA'],
            requestId: req.requestId,
          })
          return next(banService.buildBanError(ban))
        } catch (banErr) {
          return next(banErr)
        }
      }

      return next(new AuthError(GENERIC_LOGIN_ERROR, 'INVALID_LOGIN_DETAILS', 401))
    }
  }
}
