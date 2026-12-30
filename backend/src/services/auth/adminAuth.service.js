import jwt from 'jsonwebtoken'
import { SECURITY_CONFIG } from '../../config/security.config.js'
import {
  constantTimeEqualString,
  hmacSha256,
  randomTokenHex,
  verifyPassword,
} from '../../utils/crypto.util.js'
import { AuthError } from '../../utils/errors.util.js'

function maskEmail(email) {
  const [local = '', domain = ''] = String(email).split('@')
  if (local.length <= 2) return `${local[0] || '*'}*@${domain}`
  return `${local.slice(0, 2)}${'*'.repeat(Math.min(6, local.length - 2))}@${domain}`
}

function parseTtlToMs(ttlString, fallbackMs = 15 * 60 * 1000) {
  const raw = String(ttlString || '').trim().toLowerCase()
  const match = raw.match(/^(\d+)(ms|s|m|h|d)?$/)
  if (!match) return fallbackMs
  const value = Number(match[1])
  const unit = match[2] || 's'
  const multipliers = { ms: 1, s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }
  return Math.max(60_000, value * (multipliers[unit] || 1000))
}

/**
 * Owned by: trama-auth
 *
 * Admin-Only Authentication Service:
 *   - Admin email & scrypt password hash live STRICTLY in `.env` (never in DB).
 *   - Constant-time credential verification (eliminates email/timing side-channels).
 *   - Mandatory Step-2 2FA Email OTP via Resend before issuing any session cookies.
 *   - Device-bound, revocable PostgreSQL sessions with Refresh Token Rotation & Replay Detection.
 */
export function createAdminAuthService({ db, env, otpService, banService, auditService }) {
  const { cookies, ban: banCfg } = SECURITY_CONFIG
  const accessCookieMaxAgeMs = parseTtlToMs(env.JWT_ACCESS_TTL, 15 * 60 * 1000)
  const failedAttemptsMap = new Map() // key (device/network) -> number[] timestamps

  const MAX_FAILED_ATTEMPT_KEYS = 5_000

  function getCredentialFailureKey(deviceContext) {
    return deviceContext.deviceHash || deviceContext.networkHash || deviceContext.adminAccountHash
  }

  function trackFailedCredentialAttempt(key) {
    const now = Date.now()
    const cutoff = now - banCfg.failedLoginWindowMs
    const list = (failedAttemptsMap.get(key) || []).filter((ts) => ts >= cutoff)
    list.push(now)
    if (!failedAttemptsMap.has(key) && failedAttemptsMap.size >= MAX_FAILED_ATTEMPT_KEYS) {
      const oldestKey = failedAttemptsMap.keys().next().value
      if (oldestKey !== undefined) failedAttemptsMap.delete(oldestKey)
    }
    failedAttemptsMap.set(key, list)
    return list.length
  }

  function clearFailedAttempts(key) {
    failedAttemptsMap.delete(key)
  }

  function hashRefreshToken(token) {
    return hmacSha256(env.JWT_REFRESH_SECRET, `rt:${token}`)
  }

  function getCookieOptions(maxAgeMs) {
    return {
      httpOnly: true,
      secure: env.COOKIE_SECURE_EFFECTIVE,
      sameSite: 'strict',
      path: '/api/v1',
      maxAge: maxAgeMs,
    }
  }

  function signSessionTokens({ sessionId, familyId, deviceHash }) {
    const accessToken = jwt.sign(
      {
        sub: 'TRAMA_STUDIO_ADMIN',
        role: 'ADMIN',
        sid: sessionId,
        dfp: deviceHash,
        type: 'access',
      },
      env.JWT_ACCESS_SECRET,
      {
        algorithm: 'HS256',
        expiresIn: env.JWT_ACCESS_TTL,
        issuer: 'trama-auth',
        audience: 'trama-studio',
      },
    )

    const refreshToken = jwt.sign(
      {
        sub: 'TRAMA_STUDIO_ADMIN',
        role: 'ADMIN',
        sid: sessionId,
        fid: familyId,
        dfp: deviceHash,
        jti: randomTokenHex(16),
        type: 'refresh',
      },
      env.JWT_REFRESH_SECRET,
      {
        algorithm: 'HS256',
        expiresIn: `${env.JWT_REFRESH_TTL_DAYS}d`,
        issuer: 'trama-auth',
        audience: 'trama-studio',
      },
    )

    return { accessToken, refreshToken }
  }

  async function issueAuthenticatedSession({ deviceContext, requestId }) {
    const familyId = randomTokenHex(16)
    const refreshTtlMs = env.JWT_REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000
    const expiresAt = new Date(Date.now() + refreshTtlMs)

    // Create placeholder session ID first so JWT carries `sid`
    const tempHash = randomTokenHex(32)
    const session = await db.adminSession.create({
      data: {
        familyId,
        refreshTokenHash: tempHash,
        deviceHash: deviceContext.deviceHash,
        networkHash: deviceContext.networkHash,
        userAgentSummary: deviceContext.userAgentSummary,
        expiresAt,
      },
    })

    const { accessToken, refreshToken } = signSessionTokens({
      sessionId: session.id,
      familyId,
      deviceHash: deviceContext.deviceHash,
    })

    await db.adminSession.update({
      where: { id: session.id },
      data: { refreshTokenHash: hashRefreshToken(refreshToken) },
    })

    await auditService.record({
      eventType: 'ADMIN_LOGIN_COMPLETED',
      severity: 'INFO',
      deviceHash: deviceContext.deviceHash,
      networkHash: deviceContext.networkHash,
      requestId,
      metadata: { sessionId: session.id },
    })

    return {
      sessionId: session.id,
      accessToken,
      refreshToken,
      accessCookieOptions: getCookieOptions(accessCookieMaxAgeMs),
      refreshCookieOptions: getCookieOptions(refreshTtlMs),
    }
  }

  /**
   * STEP 1: Verify Admin Email & scrypt Password Hash against `.env` ONLY.
   * On success, issues a Step-2 Email OTP challenge (NEVER grants a session yet!).
   */
  async function initiateLogin({ email, password, deviceContext, requestId }) {
    const normalizedEmail = String(email || '').trim().toLowerCase()
    const emailMatches = constantTimeEqualString(normalizedEmail, env.ADMIN_EMAIL_NORMALIZED)

    // ALWAYS run scrypt verification even if email doesn't match (prevents timing oracle)
    const passwordMatches = await verifyPassword(password, env.ADMIN_PASSWORD_HASH)

    const failureKey = getCredentialFailureKey(deviceContext)

    if (!emailMatches || !passwordMatches) {
      const failCount = trackFailedCredentialAttempt(failureKey)

      await auditService.record({
        eventType: 'ADMIN_LOGIN_FAILED',
        severity: failCount >= banCfg.failedLoginNormalStrikeThreshold ? 'HIGH' : 'WARN',
        deviceHash: deviceContext.deviceHash,
        networkHash: deviceContext.networkHash,
        requestId,
        metadata: { failCount, emailMatched: emailMatches },
      })

      if (failCount >= banCfg.failedLoginNormalStrikeThreshold) {
        clearFailedAttempts(failureKey)
        // Temporary ACCOUNT cooldown only (10m -> 20m -> 30m, NEVER permanent!)
        const ban = await banService.recordViolation({
          severity: 'NORMAL',
          reason: 'Repeated invalid Admin login credentials',
          deviceHash: deviceContext.deviceHash,
          networkHash: deviceContext.networkHash,
          accountHash: deviceContext.adminAccountHash,
          signals: [`FAILED_CREDENTIALS:${failCount}`],
          requestId,
        })
        throw banService.buildBanError(ban)
      }

      throw new AuthError(
        'The provided credentials or verification details are incorrect. Please try again.',
        'INVALID_LOGIN_DETAILS',
        401,
      )
    }

    clearFailedAttempts(failureKey)

    const challenge = await otpService.issueChallenge({
      deviceHash: deviceContext.deviceHash,
      networkHash: deviceContext.networkHash,
      requestId,
    })

    await auditService.record({
      eventType: 'ADMIN_LOGIN_OTP_SENT',
      severity: 'INFO',
      deviceHash: deviceContext.deviceHash,
      networkHash: deviceContext.networkHash,
      requestId,
      metadata: { expiresAt: challenge.expiresAt },
    })

    return {
      step: 'OTP_REQUIRED',
      maskedEmail: maskEmail(env.ADMIN_EMAIL),
      ...challenge,
    }
  }

  /**
   * STEP 2: Verify 6-digit Email OTP bound to Device ID, then issue HttpOnly cookies.
   */
  async function completeLoginWithOtp({ challengeToken, otp, deviceContext, requestId }) {
    await otpService.verifyChallenge({
      challengeToken,
      otp,
      deviceHash: deviceContext.deviceHash,
      networkHash: deviceContext.networkHash,
      accountHash: deviceContext.adminAccountHash,
      requestId,
    })

    return issueAuthenticatedSession({ deviceContext, requestId })
  }

  /**
   * Verifies Access Token + checks PostgreSQL `AdminSession` revocation + Device binding.
   */
  async function verifyAccessSession({ accessToken, deviceContext, requestId }) {
    if (!accessToken) {
      throw new AuthError('Admin authentication required.', 'UNAUTHORIZED')
    }

    let payload
    try {
      payload = jwt.verify(accessToken, env.JWT_ACCESS_SECRET, {
        algorithms: ['HS256'],
        issuer: 'trama-auth',
        audience: 'trama-studio',
      })
    } catch {
      throw new AuthError('Session expired or invalid.', 'TOKEN_INVALID')
    }

    if (payload.type !== 'access' || payload.role !== 'ADMIN' || !payload.sid) {
      throw new AuthError('Invalid admin token.', 'TOKEN_INVALID')
    }

    // Strict device-binding verification (stolen cookie fails on any other device!)
    if (!deviceContext.deviceHash || payload.dfp !== deviceContext.deviceHash) {
      await auditService.record({
        eventType: 'SESSION_DEVICE_MISMATCH',
        severity: 'CRITICAL',
        deviceHash: deviceContext.deviceHash,
        networkHash: deviceContext.networkHash,
        requestId,
        metadata: { sessionId: payload.sid },
      })
      throw new AuthError('Session device binding mismatch.', 'DEVICE_MISMATCH', 403)
    }

    // Security > Performance: always confirm session has not been revoked in PostgreSQL
    const session = await db.adminSession.findUnique({ where: { id: payload.sid } })
    if (!session || session.revokedAt || new Date(session.expiresAt) <= new Date()) {
      throw new AuthError('Session has been revoked or expired.', 'SESSION_REVOKED')
    }

    if (session.deviceHash !== deviceContext.deviceHash) {
      throw new AuthError('Session device binding mismatch.', 'DEVICE_MISMATCH', 403)
    }

    return {
      sessionId: session.id,
      role: 'ADMIN',
      email: env.ADMIN_EMAIL,
      maskedEmail: maskEmail(env.ADMIN_EMAIL),
    }
  }

  /**
   * Rotates Refresh Token and revokes the entire session family if token replay is detected!
   */
  async function refreshSession({ refreshToken, deviceContext, requestId }) {
    if (!refreshToken) {
      throw new AuthError('Refresh token missing.', 'UNAUTHORIZED')
    }

    let payload
    try {
      payload = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET, {
        algorithms: ['HS256'],
        issuer: 'trama-auth',
        audience: 'trama-studio',
      })
    } catch {
      throw new AuthError('Refresh token expired or invalid.', 'TOKEN_INVALID')
    }

    if (payload.type !== 'refresh' || payload.role !== 'ADMIN' || !payload.sid || !payload.fid) {
      throw new AuthError('Invalid refresh token.', 'TOKEN_INVALID')
    }

    if (!deviceContext.deviceHash || payload.dfp !== deviceContext.deviceHash) {
      throw new AuthError('Refresh token device binding mismatch.', 'DEVICE_MISMATCH', 403)
    }

    const now = new Date()
    const tokenHash = hashRefreshToken(refreshToken)
    const session = await db.adminSession.findUnique({ where: { id: payload.sid } })

    // If the Admin cleanly logged out and a second stale tab tries to refresh the exact last token,
    // reject cleanly with 401 WITHOUT falsely issuing a SEVERE ban!
    if (
      session &&
      session.revokedAt &&
      session.refreshTokenHash === tokenHash &&
      (session.revokeReason === 'Admin logged out' ||
        session.revokeReason === 'Admin logged out all sessions')
    ) {
      throw new AuthError('Session has been signed out. Please sign in again.', 'SESSION_REVOKED')
    }

    if (!session || session.revokedAt || session.refreshTokenHash !== tokenHash) {
      // Refresh token replay / theft detected -> revoke entire token family + ban attacker DEVICE + NETWORK ONLY!
      await db.adminSession.updateMany({
        where: { familyId: payload.fid, revokedAt: null },
        data: { revokedAt: now, revokeReason: 'Refresh token reuse detected' },
      })

      await auditService.record({
        eventType: 'REFRESH_TOKEN_REUSE_DETECTED',
        severity: 'CRITICAL',
        deviceHash: deviceContext.deviceHash,
        networkHash: deviceContext.networkHash,
        requestId,
        metadata: { familyId: payload.fid },
      })

      const ban = await banService.recordViolation({
        severity: 'SEVERE',
        reason: 'Revoked or replayed Admin refresh token detected',
        deviceHash: deviceContext.deviceHash,
        networkHash: deviceContext.networkHash,
        accountHash: null,
        signals: ['REFRESH_TOKEN_REPLAY'],
        requestId,
      })
      throw banService.buildBanError(ban)
    }

    if (new Date(session.expiresAt) <= now) {
      throw new AuthError('Refresh session expired. Please sign in again.', 'SESSION_EXPIRED')
    }

    const refreshTtlMs = env.JWT_REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000
    const nextExpiresAt = new Date(Date.now() + refreshTtlMs)
    const rotated = signSessionTokens({
      sessionId: session.id,
      familyId: session.familyId,
      deviceHash: deviceContext.deviceHash,
    })

    // Atomic compare-and-swap rotation prevents concurrent TOCTOU refresh races!
    const swapResult = await db.adminSession.updateMany({
      where: {
        id: session.id,
        revokedAt: null,
        refreshTokenHash: tokenHash,
        expiresAt: { gt: now },
      },
      data: {
        refreshTokenHash: hashRefreshToken(rotated.refreshToken),
        expiresAt: nextExpiresAt,
        lastSeenAt: now,
      },
    })

    if (swapResult.count !== 1) {
      throw new AuthError('Session token was already rotated. Please sign in again.', 'SESSION_REVOKED')
    }

    await auditService.record({
      eventType: 'ADMIN_SESSION_REFRESHED',
      severity: 'INFO',
      deviceHash: deviceContext.deviceHash,
      networkHash: deviceContext.networkHash,
      requestId,
      metadata: { sessionId: session.id },
    })

    return {
      sessionId: session.id,
      accessToken: rotated.accessToken,
      refreshToken: rotated.refreshToken,
      accessCookieOptions: getCookieOptions(accessCookieMaxAgeMs),
      refreshCookieOptions: getCookieOptions(refreshTtlMs),
    }
  }

  async function logoutSession({ sessionId, deviceContext, requestId }) {
    if (sessionId) {
      await db.adminSession.updateMany({
        where: { id: sessionId, revokedAt: null },
        data: { revokedAt: new Date(), revokeReason: 'Admin logged out' },
      })
    }

    await auditService.record({
      eventType: 'ADMIN_LOGOUT',
      severity: 'INFO',
      deviceHash: deviceContext.deviceHash,
      networkHash: deviceContext.networkHash,
      requestId,
      metadata: { sessionId },
    })

    return {
      clearCookieOptions: {
        httpOnly: true,
        secure: env.COOKIE_SECURE_EFFECTIVE,
        sameSite: 'strict',
        path: '/api/v1',
      },
      cookieNames: {
        access: cookies.accessName,
        refresh: cookies.refreshName,
      },
    }
  }

  async function logoutAllSessions({ sessionId, deviceContext, requestId }) {
    const result = await db.adminSession.updateMany({
      where: { revokedAt: null },
      data: { revokedAt: new Date(), revokeReason: 'Admin logged out all sessions' },
    })

    await auditService.record({
      eventType: 'ADMIN_LOGOUT_ALL',
      severity: 'WARN',
      deviceHash: deviceContext.deviceHash,
      networkHash: deviceContext.networkHash,
      requestId,
      metadata: { initiatedBySessionId: sessionId, revokedCount: result.count },
    })

    return {
      revokedCount: result.count,
      clearCookieOptions: {
        httpOnly: true,
        secure: env.COOKIE_SECURE_EFFECTIVE,
        sameSite: 'strict',
        path: '/api/v1',
      },
      cookieNames: {
        access: cookies.accessName,
        refresh: cookies.refreshName,
      },
    }
  }

  return Object.freeze({
    initiateLogin,
    completeLoginWithOtp,
    verifyAccessSession,
    refreshSession,
    logoutSession,
    logoutAllSessions,
    getCookieClearOptions: () => ({
      httpOnly: true,
      secure: env.COOKIE_SECURE_EFFECTIVE,
      sameSite: 'strict',
      path: '/api/v1',
    }),
  })
}
