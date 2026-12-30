import crypto from 'node:crypto'
import { SECURITY_CONFIG } from '../../config/security.config.js'
import { hmacSha256, randomTokenHex, timingSafeEqualHex } from '../../utils/crypto.util.js'
import { CaptchaError } from '../../utils/errors.util.js'

const CAPTCHA_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

/**
 * Owned by: trama-auth + trama-security
 *
 * Dual-Mode Layer-1 Captcha Service (Security-First):
 *   1. `self_hosted`: Cryptographically signed single-use distorted SVG Captcha
 *      bound to `deviceHash`, 3-minute TTL, anti-replay nonce consumption, and
 *      minimum human solve time verification. Works 100% locally with zero API keys.
 *   2. `turnstile`: Canonical Cloudflare Turnstile server-side Siteverify
 *      (enforces `success === true`, `action === 'admin_login'`, hostname allowlist,
 *      10s timeout, and fail-closed on network/upstream error).
 *   3. `both`: Requires BOTH Turnstile AND self-hosted SVG challenge for maximum hardening.
 */
export function createCaptchaService({ env, fetchImpl = fetch }) {
  const cfg = SECURITY_CONFIG.captcha
  const consumedNonces = new Map() // nonce -> expiresAtMs (prevents token replay!)
  const expectedTurnstileHostnames = new Set(env.TURNSTILE_HOSTNAMES)

  function pruneConsumedNonces(now) {
    for (const [nonce, exp] of consumedNonces.entries()) {
      if (exp <= now) consumedNonces.delete(nonce)
    }
    while (consumedNonces.size > cfg.maxTrackedNonces) {
      const oldest = consumedNonces.keys().next().value
      if (oldest !== undefined) consumedNonces.delete(oldest)
    }
  }

  function generateCode(length = 6) {
    let out = ''
    for (let i = 0; i < length; i += 1) {
      out += CAPTCHA_ALPHABET[crypto.randomInt(0, CAPTCHA_ALPHABET.length)]
    }
    return out
  }

  function renderDistortedSvg(code) {
    const width = 220
    const height = 64
    const noiseLines = Array.from({ length: 5 }, () => {
      const x1 = crypto.randomInt(0, 40)
      const y1 = crypto.randomInt(8, height - 8)
      const cx = crypto.randomInt(60, 160)
      const cy = crypto.randomInt(4, height - 4)
      const x2 = crypto.randomInt(width - 40, width)
      const y2 = crypto.randomInt(8, height - 8)
      const opacity = (0.16 + crypto.randomInt(0, 18) / 100).toFixed(2)
      return `<path d="M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}" fill="none" stroke="currentColor" stroke-width="1.2" opacity="${opacity}"/>`
    }).join('')

    const noiseDots = Array.from({ length: 24 }, () => {
      const cx = crypto.randomInt(6, width - 6)
      const cy = crypto.randomInt(6, height - 6)
      const r = (0.8 + crypto.randomInt(0, 10) / 10).toFixed(1)
      return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="currentColor" opacity="0.22"/>`
    }).join('')

    const glyphs = [...code]
      .map((char, idx) => {
        const x = 22 + idx * 31 + crypto.randomInt(-3, 4)
        const y = 41 + crypto.randomInt(-5, 6)
        const rotate = crypto.randomInt(-18, 19)
        const fontSize = 26 + crypto.randomInt(-2, 4)
        return `<text x="${x}" y="${y}" font-family="Georgia, 'Cormorant Garamond', serif" font-size="${fontSize}" font-weight="600" fill="currentColor" transform="rotate(${rotate} ${x} ${y})">${char}</text>`
      })
      .join('')

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Security verification code">${noiseLines}${noiseDots}${glyphs}</svg>`
  }

  function signPayload(payloadObject) {
    const encoded = Buffer.from(JSON.stringify(payloadObject), 'utf8').toString('base64url')
    const sig = hmacSha256(env.CAPTCHA_HMAC_SECRET, encoded)
    return `${encoded}.${sig}`
  }

  function verifySignedPayload(token) {
    if (typeof token !== 'string') return null
    const parts = token.split('.')
    if (parts.length !== 2) return null
    const [encoded, sig] = parts
    const expectedSig = hmacSha256(env.CAPTCHA_HMAC_SECRET, encoded)
    if (!timingSafeEqualHex(sig, expectedSig)) return null
    try {
      return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'))
    } catch {
      return null
    }
  }

  function createChallenge({ deviceHash }) {
    const provider = env.CAPTCHA_PROVIDER
    const response = {
      provider,
      turnstileSiteKey:
        provider === 'turnstile' || provider === 'both' ? env.TURNSTILE_SITE_KEY : null,
      selfHosted: null,
    }

    if (provider === 'self_hosted' || provider === 'both') {
      const code = generateCode(6)
      const nonce = randomTokenHex(16)
      const issuedAt = Date.now()
      const exp = issuedAt + cfg.selfHostedTtlMs
      const answerHash = hmacSha256(env.CAPTCHA_HMAC_SECRET, `${nonce}:${code.toUpperCase()}`)

      const challengeToken = signPayload({
        nonce,
        answerHash,
        deviceHash: deviceHash || 'unbound',
        issuedAt,
        exp,
      })

      response.selfHosted = {
        challengeToken,
        svg: renderDistortedSvg(code),
        expiresAt: new Date(exp).toISOString(),
        // Exposed ONLY in test mode so automated security tests can exercise valid solves
        ...(env.NODE_ENV === 'test' ? { _testAnswer: code } : {}),
      }
    }

    return response
  }

  async function verifyTurnstile({ turnstileToken, clientIp }) {
    if (
      typeof turnstileToken !== 'string' ||
      turnstileToken.length === 0 ||
      turnstileToken.length > 2048 ||
      expectedTurnstileHostnames.size === 0
    ) {
      throw new CaptchaError('Turnstile security verification is required.')
    }

    let result
    try {
      const res = await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        signal: AbortSignal.timeout(cfg.turnstileTimeoutMs),
        body: new URLSearchParams({
          secret: env.TURNSTILE_SECRET_KEY,
          response: turnstileToken,
          remoteip: clientIp || '',
        }),
      })
      if (!res.ok) throw new Error(`siteverify status ${res.status}`)
      result = await res.json()
    } catch (err) {
      // Fail closed on network/upstream error (Security > Performance)
      throw new CaptchaError(
        `Turnstile verification unavailable (${err?.cause?.code || err?.message || 'network'}). Access denied.`,
      )
    }

    const hostname = String(result.hostname || '').toLowerCase()
    if (
      result.success !== true ||
      result.action !== cfg.expectedAction ||
      !expectedTurnstileHostnames.has(hostname)
    ) {
      const codes = Array.isArray(result['error-codes']) ? result['error-codes'].join(',') : ''
      throw new CaptchaError(
        `Turnstile security verification failed (success=${result.success}, action=${result.action || 'none'}, host=${hostname || 'none'}, codes=${codes || 'none'}).`,
      )
    }
  }

  function verifySelfHosted({ captchaToken, captchaAnswer, deviceHash, skipMinSolveTime = false }) {
    const now = Date.now()
    pruneConsumedNonces(now)

    const payload = verifySignedPayload(captchaToken)
    if (!payload || !payload.nonce || !payload.answerHash || !payload.exp) {
      throw new CaptchaError('Invalid or missing captcha challenge.')
    }

    // Strict single-use anti-replay check (consume BEFORE verifying answer!)
    if (consumedNonces.has(payload.nonce)) {
      throw new CaptchaError('Captcha challenge has already been used. Please refresh.')
    }
    consumedNonces.set(payload.nonce, payload.exp)

    if (now > payload.exp) {
      throw new CaptchaError('Captcha challenge expired. Please refresh.')
    }

    // Device binding check: prevents solving captcha on one device and replaying on another
    if (payload.deviceHash !== (deviceHash || 'unbound')) {
      throw new CaptchaError('Captcha challenge does not match this device.')
    }

    // Minimum human solve time check (bots solving via OCR in < 1s)
    if (!skipMinSolveTime && now - payload.issuedAt < cfg.minHumanSolveMs) {
      const err = new CaptchaError('Captcha submitted too quickly. Please try again.')
      err.botSuspected = true
      throw err
    }

    const normalizedAnswer = String(captchaAnswer || '')
      .trim()
      .toUpperCase()
      .replace(/\s+/g, '')

    const computedHash = hmacSha256(
      env.CAPTCHA_HMAC_SECRET,
      `${payload.nonce}:${normalizedAnswer}`,
    )

    if (!timingSafeEqualHex(computedHash, payload.answerHash)) {
      throw new CaptchaError('Incorrect verification characters. Please try again.')
    }
  }

  async function verify({
    captchaToken,
    captchaAnswer,
    turnstileToken,
    deviceHash,
    clientIp,
    skipMinSolveTime = false,
  }) {
    const provider = env.CAPTCHA_PROVIDER

    if (provider === 'turnstile' || provider === 'both') {
      await verifyTurnstile({ turnstileToken, clientIp })
    }

    if (provider === 'self_hosted' || provider === 'both') {
      verifySelfHosted({ captchaToken, captchaAnswer, deviceHash, skipMinSolveTime })
    }
  }

  return Object.freeze({
    createChallenge,
    verify,
  })
}
