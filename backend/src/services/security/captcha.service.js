import crypto from 'node:crypto'
import { SECURITY_CONFIG } from '../../config/security.config.js'
import { hmacSha256, randomTokenHex, timingSafeEqualHex } from '../../utils/crypto.util.js'
import { CaptchaError } from '../../utils/errors.util.js'

const CAPTCHA_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

// Vector stroke definitions on a normalized [0..10] x [0..14] grid for every CAPTCHA_ALPHABET char.
// Rendered exclusively as distorted SVG <path> curves (ZERO plaintext <text> in XML!).
const VECTOR_GLYPHS = Object.freeze({
  A: [[[1, 14], [5, 0], [9, 14]], [[2.5, 9], [7.5, 9]]],
  B: [[[1, 0], [1, 14]], [[1, 0], [7, 0], [9, 2], [9, 5], [7, 7], [1, 7]], [[1, 7], [7.5, 7], [9.5, 9], [9.5, 12], [7.5, 14], [1, 14]]],
  C: [[[9, 2.5], [7, 0], [3, 0], [1, 3], [1, 11], [3, 14], [7, 14], [9, 11.5]]],
  D: [[[1, 0], [1, 14]], [[1, 0], [6, 0], [9, 3], [9, 11], [6, 14], [1, 14]]],
  E: [[[9, 0], [1, 0], [1, 14], [9, 14]], [[1, 7], [7.5, 7]]],
  F: [[[9, 0], [1, 0], [1, 14]], [[1, 7], [7.5, 7]]],
  G: [[[9, 2.5], [7, 0], [3, 0], [1, 3], [1, 11], [3, 14], [7.5, 14], [9, 11], [9, 7.5], [5.5, 7.5]]],
  H: [[[1, 0], [1, 14]], [[9, 0], [9, 14]], [[1, 7], [9, 7]]],
  J: [[[3, 0], [9, 0]], [[7, 0], [7, 11], [5, 14], [2.5, 14], [1, 11.5]]],
  K: [[[1, 0], [1, 14]], [[9, 0], [1, 7.5], [9, 14]]],
  L: [[[1, 0], [1, 14], [9, 14]]],
  M: [[[1, 14], [1, 0], [5, 8], [9, 0], [9, 14]]],
  N: [[[1, 14], [1, 0], [9, 14], [9, 0]]],
  P: [[[1, 14], [1, 0], [7, 0], [9, 2], [9, 5.5], [7, 7.5], [1, 7.5]]],
  Q: [[[3, 0], [7, 0], [9, 3], [9, 11], [7, 14], [3, 14], [1, 11], [1, 3], [3, 0]], [[5.5, 10], [9.5, 14.5]]],
  R: [[[1, 14], [1, 0], [7, 0], [9, 2], [9, 5.5], [7, 7.5], [1, 7.5]], [[5.5, 7.5], [9, 14]]],
  S: [[[9, 2.5], [7, 0], [3, 0], [1, 2], [1, 5], [3, 6.8], [7, 7.5], [9, 9.5], [9, 12], [7, 14], [3, 14], [1, 11.5]]],
  T: [[[0.5, 0], [9.5, 0]], [[5, 0], [5, 14]]],
  U: [[[1, 0], [1, 11], [3, 14], [7, 14], [9, 11], [9, 0]]],
  V: [[[1, 0], [5, 14], [9, 0]]],
  W: [[[0.5, 0], [2.5, 14], [5, 6], [7.5, 14], [9.5, 0]]],
  X: [[[1, 0], [9, 14]], [[9, 0], [1, 14]]],
  Y: [[[1, 0], [5, 7], [9, 0]], [[5, 7], [5, 14]]],
  Z: [[[1, 0], [9, 0], [1, 14], [9, 14]]],
  2: [[[1, 3], [3, 0], [7, 0], [9, 2.5], [9, 5.5], [1, 14], [9.5, 14]]],
  3: [[[1, 2], [3, 0], [7, 0], [9, 2.5], [9, 5], [6.5, 7], [4, 7]], [[6.5, 7], [9, 9], [9, 12], [7, 14], [3, 14], [1, 11.5]]],
  4: [[[7.5, 14], [7.5, 0], [1, 9.5], [9.5, 9.5]]],
  5: [[[9, 0], [1.5, 0], [1.5, 6.2], [7, 6.2], [9, 8.5], [9, 12], [7, 14], [3, 14], [1, 11.5]]],
  6: [[[8.5, 2], [6.5, 0], [3, 0], [1, 3], [1, 11.5], [3, 14], [7, 14], [9, 11.5], [9, 8.5], [7, 6.5], [3, 6.5], [1, 8.5]]],
  7: [[[1, 0], [9, 0], [3.5, 14]]],
  8: [[[3, 0], [7, 0], [9, 2.5], [9, 5], [7, 7], [3, 7], [1, 5], [1, 2.5], [3, 0]], [[3, 7], [7, 7], [9, 9], [9, 12], [7, 14], [3, 14], [1, 12], [1, 9], [3, 7]]],
  9: [[[9, 5.5], [7, 7.5], [3, 7.5], [1, 5.5], [1, 2.5], [3, 0], [7, 0], [9, 2.5], [9, 11], [7, 14], [3, 14], [1.5, 12.5]]],
})

function jitter(range) {
  return (crypto.randomInt(-range * 10, range * 10 + 1) / 10)
}

function buildDistortedGlyphPaths(char, originX, originY, scaleX, scaleY, angleDeg) {
  const strokes = VECTOR_GLYPHS[char] || VECTOR_GLYPHS.X
  const rad = (angleDeg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const cx = 5
  const cy = 7

  const transformPoint = ([px, py]) => {
    const dx = (px - cx) * scaleX
    const dy = (py - cy) * scaleY
    const rx = dx * cos - dy * sin + originX + jitter(0.6)
    const ry = dx * sin + dy * cos + originY + jitter(0.6)
    return [rx.toFixed(1), ry.toFixed(1)]
  }

  return strokes.map((pts) => {
    const mapped = pts.map(transformPoint)
    const d = mapped
      .map(([x, y], i) => (i === 0 ? `M ${x} ${y}` : `L ${x} ${y}`))
      .join(' ')
    const strokeWidth = (2.3 + crypto.randomInt(0, 7) / 10).toFixed(1)
    return `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"/>`
  })
}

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
    const width = 236
    const height = 68
    const noiseLines = Array.from({ length: 6 }, () => {
      const x1 = crypto.randomInt(0, 44)
      const y1 = crypto.randomInt(8, height - 8)
      const cx = crypto.randomInt(60, 176)
      const cy = crypto.randomInt(4, height - 4)
      const x2 = crypto.randomInt(width - 44, width)
      const y2 = crypto.randomInt(8, height - 8)
      const opacity = (0.16 + crypto.randomInt(0, 18) / 100).toFixed(2)
      return `<path d="M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}" fill="none" stroke="currentColor" stroke-width="1.2" opacity="${opacity}"/>`
    })

    const noiseDots = Array.from({ length: 26 }, () => {
      const cx = crypto.randomInt(6, width - 6)
      const cy = crypto.randomInt(6, height - 6)
      const r = (0.8 + crypto.randomInt(0, 10) / 10).toFixed(1)
      return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="currentColor" opacity="0.22"/>`
    })

    // Render each glyph strictly as distorted vector <path> strokes (zero plaintext <text> in XML!)
    const glyphPaths = [...code].flatMap((char, idx) => {
      const originX = 28 + idx * 35 + crypto.randomInt(-3, 4)
      const originY = 34 + crypto.randomInt(-5, 6)
      const scaleX = 1.85 + crypto.randomInt(-2, 3) / 10
      const scaleY = 2.0 + crypto.randomInt(-2, 3) / 10
      const angleDeg = crypto.randomInt(-16, 17)
      return buildDistortedGlyphPaths(char, originX, originY, scaleX, scaleY, angleDeg)
    })

    // Shuffle DOM order of all paths/dots so XML element order leaks zero character ordering
    const elements = [...noiseLines, ...noiseDots, ...glyphPaths]
    for (let i = elements.length - 1; i > 0; i -= 1) {
      const j = crypto.randomInt(0, i + 1)
      ;[elements[i], elements[j]] = [elements[j], elements[i]]
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Security verification challenge">${elements.join('')}</svg>`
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
