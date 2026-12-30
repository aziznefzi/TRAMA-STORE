import { SECURITY_CONFIG } from '../../config/security.config.js'
import {
  generateSecureOtp,
  hmacSha256,
  randomTokenHex,
  timingSafeEqualHex,
} from '../../utils/crypto.util.js'
import { AuthError } from '../../utils/errors.util.js'

/**
 * Owned by: trama-auth
 *
 * Manages Step-2 2FA Email OTP Challenges:
 *   - 6-digit CSPRNG OTP (`crypto.randomInt`)
 *   - Only HMAC-SHA256 hashes of challengeToken & OTP are persisted in PostgreSQL
 *   - Strictly bound to the originating `deviceHash` + `networkHash`
 *   - Single-use, 5-minute TTL, max 4 attempts (brute-force triggers SEVERE Ban!)
 */
export function createOtpService({ db, env, mailerService, banService, auditService }) {
  const cfg = SECURITY_CONFIG.otp

  function hashChallengeToken(token) {
    return hmacSha256(env.OTP_HMAC_SECRET, `ch:${token}`)
  }

  function hashOtp(challengeTokenHash, otp) {
    return hmacSha256(env.OTP_HMAC_SECRET, `otp:${challengeTokenHash}:${String(otp).trim()}`)
  }

  async function issueChallenge({ deviceHash, networkHash, requestId }) {
    const challengeToken = randomTokenHex(32)
    const challengeTokenHash = hashChallengeToken(challengeToken)
    const otp = generateSecureOtp(cfg.digits)
    const otpHash = hashOtp(challengeTokenHash, otp)
    const expiresAt = new Date(Date.now() + cfg.ttlMs)

    await db.authChallenge.create({
      data: {
        challengeTokenHash,
        otpHash,
        deviceHash,
        networkHash,
        attempts: 0,
        maxAttempts: cfg.maxAttempts,
        resendCount: 0,
        lastResendAt: new Date(),
        expiresAt,
      },
    })

    try {
      await mailerService.sendAdminOtpEmail({
        to: env.ADMIN_EMAIL,
        otp,
        expiresMinutes: Math.round(cfg.ttlMs / 60_000),
        requestId,
      })
    } catch (err) {
      // Fail-closed in standard mode; in explicit Portfolio Demo Preview mode, still allow on-screen 2FA testing if email sandbox rate-limits
      if (!env.PORTFOLIO_DEMO_OTP_PREVIEW) throw err
    }

    return {
      challengeToken,
      expiresAt: expiresAt.toISOString(),
      expiresInSeconds: Math.round(cfg.ttlMs / 1000),
      // Exposed ONLY when PORTFOLIO_DEMO_OTP_PREVIEW=true is explicitly enabled for portfolio reviewers
      ...(env.PORTFOLIO_DEMO_OTP_PREVIEW ? { demoOtpPreview: otp } : {}),
      // Exposed ONLY under NODE_ENV=test for automated security tests
      ...(env.NODE_ENV === 'test' ? { _testOtp: otp } : {}),
    }
  }

  async function verifyChallenge({ challengeToken, otp, deviceHash, networkHash, requestId }) {
    const now = new Date()
    const challengeTokenHash = hashChallengeToken(challengeToken)
    const challenge = await db.authChallenge.findUnique({
      where: { challengeTokenHash },
    })

    if (
      !challenge ||
      challenge.consumedAt ||
      challenge.attempts >= challenge.maxAttempts ||
      new Date(challenge.expiresAt) <= now
    ) {
      throw new AuthError(
        'The provided verification details are incorrect or expired. Please try again.',
        'INVALID_VERIFICATION_DETAILS',
        401,
      )
    }

    // Strict device binding check: stolen challenge token cannot be redeemed from another device!
    if (challenge.deviceHash !== deviceHash) {
      await auditService.record({
        eventType: 'OTP_DEVICE_MISMATCH',
        severity: 'CRITICAL',
        deviceHash,
        networkHash,
        requestId,
        metadata: { challengeId: challenge.id },
      })
      // Ban ONLY the tampering attacker's DEVICE + NETWORK — never permanently lock the Admin ACCOUNT!
      const ban = await banService.recordViolation({
        severity: 'SEVERE',
        reason: '2FA challenge redemption attempted from a mismatched device',
        deviceHash,
        networkHash,
        accountHash: null,
        signals: ['OTP_DEVICE_MISMATCH'],
        requestId,
      })
      throw banService.buildBanError(ban)
    }

    // Log network transition (e.g., mobile Wi-Fi <-> 5G switch) without falsely banning a legitimate Admin
    if (challenge.networkHash && networkHash && challenge.networkHash !== networkHash) {
      await auditService.record({
        eventType: 'OTP_NETWORK_CHANGED',
        severity: 'WARN',
        deviceHash,
        networkHash,
        requestId,
        metadata: { challengeId: challenge.id },
      })
    }

    const candidateHash = hashOtp(challengeTokenHash, otp)
    const isMatch = timingSafeEqualHex(candidateHash, challenge.otpHash)

    if (!isMatch) {
      // Atomic conditional increment prevents concurrent TOCTOU brute-force races
      const incResult = await db.authChallenge.updateMany({
        where: {
          id: challenge.id,
          consumedAt: null,
          attempts: { lt: challenge.maxAttempts },
          expiresAt: { gt: now },
        },
        data: {
          attempts: { increment: 1 },
        },
      })

      if (incResult.count === 0) {
        throw new AuthError(
          'The provided verification details are incorrect or expired. Please try again.',
          'INVALID_VERIFICATION_DETAILS',
          401,
        )
      }

      const refreshed = await db.authChallenge.findUnique({ where: { id: challenge.id } })
      const nextAttempts = refreshed?.attempts ?? challenge.attempts + 1
      const exhausted = nextAttempts >= challenge.maxAttempts

      if (exhausted) {
        await db.authChallenge.updateMany({
          where: { id: challenge.id, consumedAt: null },
          data: { consumedAt: new Date() },
        })
      }

      await auditService.record({
        eventType: 'OTP_VERIFICATION_FAILED',
        severity: exhausted ? 'CRITICAL' : 'WARN',
        deviceHash,
        networkHash,
        requestId,
        metadata: { attempts: nextAttempts, maxAttempts: challenge.maxAttempts },
      })

      if (exhausted) {
        // Ban ONLY the brute-forcing DEVICE + NETWORK — never lock the global Admin ACCOUNT!
        const ban = await banService.recordViolation({
          severity: 'SEVERE',
          reason: 'Repeated invalid 2FA verification code attempts (OTP brute-force)',
          deviceHash,
          networkHash,
          accountHash: null,
          signals: [`OTP_BRUTE_FORCE:${nextAttempts}`],
          requestId,
        })
        throw banService.buildBanError(ban)
      }

      throw new AuthError(
        'The provided verification details are incorrect or expired. Please try again.',
        'INVALID_VERIFICATION_DETAILS',
        401,
      )
    }

    // Atomic single-use consumption prevents concurrent replay minting multiple sessions!
    const claimed = await db.authChallenge.updateMany({
      where: {
        id: challenge.id,
        consumedAt: null,
        attempts: { lt: challenge.maxAttempts },
        expiresAt: { gt: now },
      },
      data: { consumedAt: new Date() },
    })

    if (claimed.count !== 1) {
      throw new AuthError(
        'The provided verification details are incorrect or expired. Please try again.',
        'INVALID_VERIFICATION_DETAILS',
        401,
      )
    }

    return challenge
  }

  async function resendChallenge({ challengeToken, deviceHash, networkHash, requestId }) {
    const now = new Date()
    const challengeTokenHash = hashChallengeToken(challengeToken)
    const challenge = await db.authChallenge.findUnique({
      where: { challengeTokenHash },
    })

    if (
      !challenge ||
      challenge.consumedAt ||
      challenge.attempts >= challenge.maxAttempts ||
      new Date(challenge.expiresAt) <= now
    ) {
      throw new AuthError(
        'The provided verification details are incorrect or expired. Please try again.',
        'INVALID_VERIFICATION_DETAILS',
        401,
      )
    }

    if (challenge.deviceHash !== deviceHash) {
      await auditService.record({
        eventType: 'OTP_RESEND_DEVICE_MISMATCH',
        severity: 'CRITICAL',
        deviceHash,
        networkHash,
        requestId,
        metadata: { challengeId: challenge.id },
      })
      const ban = await banService.recordViolation({
        severity: 'SEVERE',
        reason: '2FA OTP resend attempted from a mismatched device',
        deviceHash,
        networkHash,
        accountHash: null,
        signals: ['OTP_RESEND_DEVICE_MISMATCH'],
        requestId,
      })
      throw banService.buildBanError(ban)
    }

    if (challenge.resendCount >= cfg.maxResends) {
      throw new AuthError('Maximum code resend limit reached. Please sign in again.', 'OTP_RESEND_LIMIT', 429)
    }

    const elapsedMs = Date.now() - new Date(challenge.lastResendAt).getTime()
    if (elapsedMs < cfg.resendCooldownMs) {
      const waitSec = Math.ceil((cfg.resendCooldownMs - elapsedMs) / 1000)
      throw new AuthError(`Please wait ${waitSec}s before requesting a new code.`, 'OTP_RESEND_COOLDOWN', 429)
    }

    const otp = generateSecureOtp(cfg.digits)
    const otpHash = hashOtp(challengeTokenHash, otp)
    const expiresAt = new Date(Date.now() + cfg.ttlMs)

    // Keep cumulative `attempts` intact so resending NEVER triples the OTP brute-force budget!
    const updated = await db.authChallenge.updateMany({
      where: {
        id: challenge.id,
        consumedAt: null,
        resendCount: challenge.resendCount,
      },
      data: {
        otpHash,
        resendCount: { increment: 1 },
        lastResendAt: new Date(),
        expiresAt,
      },
    })

    if (updated.count !== 1) {
      throw new AuthError(
        'The provided verification details are incorrect or expired. Please try again.',
        'INVALID_VERIFICATION_DETAILS',
        401,
      )
    }

    try {
      await mailerService.sendAdminOtpEmail({
        to: env.ADMIN_EMAIL,
        otp,
        expiresMinutes: Math.round(cfg.ttlMs / 60_000),
        requestId,
      })
    } catch (err) {
      if (!env.PORTFOLIO_DEMO_OTP_PREVIEW) throw err
    }

    await auditService.record({
      eventType: 'OTP_RESENT',
      severity: 'INFO',
      deviceHash,
      networkHash,
      requestId,
      metadata: { resendCount: challenge.resendCount + 1 },
    })

    return {
      expiresAt: expiresAt.toISOString(),
      expiresInSeconds: Math.round(cfg.ttlMs / 1000),
      ...(env.PORTFOLIO_DEMO_OTP_PREVIEW ? { demoOtpPreview: otp } : {}),
      ...(env.NODE_ENV === 'test' ? { _testOtp: otp } : {}),
    }
  }

  return Object.freeze({
    issueChallenge,
    verifyChallenge,
    resendChallenge,
  })
}
