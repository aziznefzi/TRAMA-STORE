import { SECURITY_CONFIG } from '../config/security.config.js'

/**
 * Owned by: trama-auth
 * Thin HTTP controller for Admin-Only 2FA Authentication routes.
 */
export function createAuthController({ captchaService, adminAuthService, otpService }) {
  const { accessName, refreshName } = SECURITY_CONFIG.cookies

  async function getCaptcha(req, res, next) {
    try {
      const challenge = captchaService.createChallenge({
        deviceHash: req.deviceContext.deviceHash,
      })
      return res.status(200).json({ ok: true, data: challenge })
    } catch (err) {
      return next(err)
    }
  }

  async function login(req, res, next) {
    try {
      const { email, password } = req.body
      const result = await adminAuthService.initiateLogin({
        email,
        password,
        deviceContext: req.deviceContext,
        requestId: req.requestId,
      })
      return res.status(200).json({ ok: true, data: result })
    } catch (err) {
      return next(err)
    }
  }

  async function verifyOtp(req, res, next) {
    try {
      const { challengeToken, otp } = req.body
      const session = await adminAuthService.completeLoginWithOtp({
        challengeToken,
        otp,
        deviceContext: req.deviceContext,
        requestId: req.requestId,
      })

      res.cookie(accessName, session.accessToken, session.accessCookieOptions)
      res.cookie(refreshName, session.refreshToken, session.refreshCookieOptions)

      return res.status(200).json({
        ok: true,
        data: {
          authenticated: true,
          role: 'ADMIN',
          sessionId: session.sessionId,
        },
      })
    } catch (err) {
      return next(err)
    }
  }

  async function resendOtp(req, res, next) {
    try {
      const { challengeToken } = req.body
      const result = await otpService.resendChallenge({
        challengeToken,
        deviceHash: req.deviceContext.deviceHash,
        networkHash: req.deviceContext.networkHash,
        requestId: req.requestId,
      })
      return res.status(200).json({ ok: true, data: result })
    } catch (err) {
      return next(err)
    }
  }

  async function refresh(req, res, next) {
    try {
      const refreshToken = req.cookies?.[refreshName]
      const rotated = await adminAuthService.refreshSession({
        refreshToken,
        deviceContext: req.deviceContext,
        requestId: req.requestId,
      })

      res.cookie(accessName, rotated.accessToken, rotated.accessCookieOptions)
      res.cookie(refreshName, rotated.refreshToken, rotated.refreshCookieOptions)

      return res.status(200).json({
        ok: true,
        data: {
          authenticated: true,
          role: 'ADMIN',
          sessionId: rotated.sessionId,
        },
      })
    } catch (err) {
      const clearOpts = adminAuthService.getCookieClearOptions()
      res.clearCookie(accessName, clearOpts)
      res.clearCookie(refreshName, clearOpts)
      return next(err)
    }
  }

  async function logout(req, res, next) {
    try {
      const result = await adminAuthService.logoutSession({
        sessionId: req.admin?.sessionId,
        deviceContext: req.deviceContext,
        requestId: req.requestId,
      })

      res.clearCookie(result.cookieNames.access, result.clearCookieOptions)
      res.clearCookie(result.cookieNames.refresh, result.clearCookieOptions)

      return res.status(200).json({ ok: true, data: { authenticated: false } })
    } catch (err) {
      return next(err)
    }
  }

  async function logoutAll(req, res, next) {
    try {
      const result = await adminAuthService.logoutAllSessions({
        sessionId: req.admin?.sessionId,
        deviceContext: req.deviceContext,
        requestId: req.requestId,
      })

      res.clearCookie(result.cookieNames.access, result.clearCookieOptions)
      res.clearCookie(result.cookieNames.refresh, result.clearCookieOptions)

      return res.status(200).json({
        ok: true,
        data: { authenticated: false, revokedCount: result.revokedCount },
      })
    } catch (err) {
      return next(err)
    }
  }

  async function me(req, res) {
    return res.status(200).json({
      ok: true,
      data: {
        authenticated: true,
        role: req.admin.role,
        maskedEmail: req.admin.maskedEmail,
        sessionId: req.admin.sessionId,
      },
    })
  }

  return Object.freeze({
    getCaptcha,
    login,
    verifyOtp,
    resendOtp,
    refresh,
    logout,
    logoutAll,
    me,
  })
}
