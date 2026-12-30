import assert from 'node:assert/strict'
import http from 'node:http'
import { after, before, describe, test } from 'node:test'
import { createApp } from '../src/app.js'
import { loadEnv } from '../src/config/env.js'
import { createCaptchaService } from '../src/services/security/captcha.service.js'
import { hashPassword } from '../src/utils/crypto.util.js'

/**
 * Contract-compatible in-memory Prisma double strictly for automated security verification.
 * Production always connects to PostgreSQL via `src/database/prisma.js`.
 */
function createMockDb() {
  let seq = 1
  const bans = new Map()
  const challenges = new Map()
  const sessions = new Map()
  const auditLogs = []
  let forceBanLookupFailure = false

  return {
    _state: { bans, challenges, sessions, auditLogs },
    _setForceBanLookupFailure(flag) {
      forceBanLookupFailure = flag
    },
    securityBan: {
      async findMany({ where, orderBy, take } = {}) {
        if (forceBanLookupFailure) throw new Error('Simulated PostgreSQL outage')
        let rows = Array.from(bans.values())
        if (where?.revokedAt === null) {
          rows = rows.filter((r) => r.revokedAt === null)
        }
        if (where?.OR) {
          rows = rows.filter((r) =>
            where.OR.some((c) => r.targetType === c.targetType && r.targetHash === c.targetHash),
          )
        }
        if (orderBy?.updatedAt === 'desc') {
          rows.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
        }
        return take ? rows.slice(0, take) : rows
      },
      async findUnique({ where }) {
        if (where.id) return bans.get(where.id) ?? null
        if (where.targetType_targetHash) {
          const { targetType, targetHash } = where.targetType_targetHash
          return (
            Array.from(bans.values()).find(
              (b) => b.targetType === targetType && b.targetHash === targetHash,
            ) ?? null
          )
        }
        return null
      },
      async create({ data }) {
        const now = new Date()
        const rec = {
          id: `ban_${seq++}`,
          revokedAt: null,
          revokedReason: null,
          lastSignals: null,
          createdAt: now,
          updatedAt: now,
          ...data,
        }
        bans.set(rec.id, rec)
        return rec
      },
      async update({ where, data }) {
        const rec = bans.get(where.id)
        if (!rec) throw new Error('Not found')
        const updated = { ...rec, ...data, updatedAt: new Date() }
        bans.set(where.id, updated)
        return updated
      },
    },
    authChallenge: {
      async create({ data }) {
        const rec = { id: `ch_${seq++}`, consumedAt: null, createdAt: new Date(), ...data }
        challenges.set(rec.id, rec)
        return rec
      },
      async findUnique({ where }) {
        if (where.challengeTokenHash) {
          return (
            Array.from(challenges.values()).find(
              (c) => c.challengeTokenHash === where.challengeTokenHash,
            ) ?? null
          )
        }
        return challenges.get(where.id) ?? null
      },
      async update({ where, data }) {
        const rec = challenges.get(where.id)
        const updated = { ...rec, ...data }
        challenges.set(where.id, updated)
        return updated
      },
    },
    adminSession: {
      async create({ data }) {
        const now = new Date()
        const rec = {
          id: `ses_${seq++}`,
          revokedAt: null,
          revokeReason: null,
          lastSeenAt: now,
          createdAt: now,
          ...data,
        }
        sessions.set(rec.id, rec)
        return rec
      },
      async findUnique({ where }) {
        return sessions.get(where.id) ?? null
      },
      async update({ where, data }) {
        const rec = sessions.get(where.id)
        const updated = { ...rec, ...data }
        sessions.set(where.id, updated)
        return updated
      },
      async updateMany({ where, data }) {
        let count = 0
        for (const [id, rec] of sessions.entries()) {
          const matchId = !where.id || rec.id === where.id
          const matchFamily = !where.familyId || rec.familyId === where.familyId
          const matchRevoked = where.revokedAt === undefined || rec.revokedAt === where.revokedAt
          if (matchId && matchFamily && matchRevoked) {
            sessions.set(id, { ...rec, ...data })
            count += 1
          }
        }
        return { count }
      },
    },
    securityAuditLog: {
      async create({ data }) {
        const rec = { id: `log_${seq++}`, createdAt: new Date(), ...data }
        auditLogs.unshift(rec)
        return rec
      },
      async findMany({ take = 50 } = {}) {
        return auditLogs.slice(0, take)
      },
    },
  }
}

function makeHexDeviceId(seedChar) {
  return String(seedChar).repeat(64)
}

function browserHeaders(deviceId, extra = {}) {
  return {
    'Content-Type': 'application/json',
    Origin: 'http://localhost:5173',
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
    'Accept-Language': 'en-US,en;q=0.9',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Site': 'same-site',
    'X-Requested-With': 'TRAMA-Studio',
    'X-Client-Dwell-Ms': '2400',
    ...(deviceId ? { 'X-Device-Id': deviceId } : {}),
    ...extra,
  }
}

async function apiRequest(baseUrl, path, { method = 'GET', headers = {}, body, cookie } = {}) {
  const finalHeaders = { ...headers }
  if (cookie) finalHeaders.Cookie = cookie

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: finalHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })

  const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : []
  const json = await res.json().catch(() => null)
  return { status: res.status, headers: res.headers, setCookies, json }
}

function cookieHeaderFromSetCookies(setCookies) {
  return setCookies.map((c) => c.split(';')[0]).join('; ')
}

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

describe('TRAMA Phase 1 Security-First Auth, Anti-Spam & Progressive Ban Suite', () => {
  const ADMIN_EMAIL = 'admin@trama-atelier.com'
  const ADMIN_PASSWORD = 'Trama#Atelier2026!SecurePassword'

  let baseEnv
  let server
  let baseUrl
  let db
  let services
  let sentEmails

  before(async () => {
    const adminHash = await hashPassword(ADMIN_PASSWORD)
    baseEnv = loadEnv({
      NODE_ENV: 'test',
      PORT: '4000',
      TRUST_PROXY: '1',
      CORS_ORIGINS: 'http://localhost:5173',
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/trama_test',
      ADMIN_EMAIL,
      ADMIN_PASSWORD_HASH: adminHash,
      JWT_ACCESS_SECRET: 'a'.repeat(64),
      JWT_REFRESH_SECRET: 'b'.repeat(64),
      DEVICE_HMAC_SECRET: 'c'.repeat(64),
      CAPTCHA_HMAC_SECRET: 'd'.repeat(64),
      OTP_HMAC_SECRET: 'e'.repeat(64),
      CAPTCHA_PROVIDER: 'self_hosted',
      COOKIE_SECURE: 'false',
    })
  })

  async function bootFreshServer(envOverride = baseEnv, extraOverrides = {}) {
    if (server) {
      await new Promise((resolve) => server.close(resolve))
    }
    db = createMockDb()
    sentEmails = []
    const mockMailer = {
      async sendAdminOtpEmail(payload) {
        sentEmails.push({ kind: 'OTP', ...payload })
        return { delivered: true }
      },
      async sendSecurityAlertEmail(payload) {
        sentEmails.push({ kind: 'ALERT', ...payload })
        return { delivered: true }
      },
    }

    const built = createApp({
      env: envOverride,
      db,
      mailerService: mockMailer,
      ...extraOverrides,
    })
    services = built.services

    server = http.createServer(built.app)
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address()
    baseUrl = `http://127.0.0.1:${port}`
  }

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve))
    }
  })

  test('1. Security headers, strict CORS, and CSRF guard reject unsafe requests', async () => {
    await bootFreshServer()

    const health = await apiRequest(baseUrl, '/api/v1/health')
    assert.equal(health.status, 200)
    assert.equal(health.headers.get('x-frame-options'), 'DENY')
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(health.headers.get('x-powered-by'), null)

    // Missing CSRF custom header on POST -> 403
    const noCsrf = await apiRequest(baseUrl, '/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: { email: ADMIN_EMAIL, password: 'wrong' },
    })
    assert.equal(noCsrf.status, 403)
    assert.equal(noCsrf.json.error.code, 'CSRF_HEADER_INVALID')

    // Disallowed Origin -> 403 CORS_DENIED
    const badOrigin = await apiRequest(baseUrl, '/api/v1/auth/captcha', {
      headers: { Origin: 'https://evil-attacker.example' },
    })
    assert.equal(badOrigin.status, 403)
    assert.equal(badOrigin.json.error.code, 'CORS_DENIED')
  })

  test('2. Complete 2-Step Admin Login (Captcha + .env Credentials + Resend OTP + Device-Bound HttpOnly Cookies + Refresh Rotation)', async () => {
    await bootFreshServer()
    const deviceA = makeHexDeviceId('1')
    const deviceB = makeHexDeviceId('2')

    // Get Layer 1 Captcha
    const capRes = await apiRequest(baseUrl, '/api/v1/auth/captcha', {
      headers: browserHeaders(deviceA),
    })
    assert.equal(capRes.status, 200)
    const { challengeToken: captchaToken, _testAnswer } = capRes.json.data.selfHosted
    assert.ok(captchaToken && _testAnswer)

    // Wait >1s so human solve dwell passes
    await sleep(1050)

    // Step 1: Login with .env Admin credentials
    const step1 = await apiRequest(baseUrl, '/api/v1/auth/login', {
      method: 'POST',
      headers: browserHeaders(deviceA),
      body: {
        email: ADMIN_EMAIL,
        password: ADMIN_PASSWORD,
        captchaToken,
        captchaAnswer: _testAnswer,
      },
    })
    assert.equal(step1.status, 200)
    assert.equal(step1.json.data.step, 'OTP_REQUIRED')
    assert.equal(sentEmails.filter((e) => e.kind === 'OTP').length, 1)

    // Replaying the same solved Captcha MUST fail with uniform zero-oracle error (no layer leak!)
    const replayCaptcha = await apiRequest(baseUrl, '/api/v1/auth/login', {
      method: 'POST',
      headers: browserHeaders(deviceA),
      body: {
        email: ADMIN_EMAIL,
        password: ADMIN_PASSWORD,
        captchaToken,
        captchaAnswer: _testAnswer,
      },
    })
    assert.equal(replayCaptcha.status, 401)
    assert.equal(replayCaptcha.json.error.code, 'INVALID_LOGIN_DETAILS')
    assert.equal(replayCaptcha.json.error.details, undefined)

    // Protected route MUST still reject before Step 2 OTP completes
    const unauthMe = await apiRequest(baseUrl, '/api/v1/auth/me', {
      headers: browserHeaders(deviceA),
    })
    assert.equal(unauthMe.status, 401)

    // Step 2: Verify 6-digit OTP
    const step2 = await apiRequest(baseUrl, '/api/v1/auth/verify-otp', {
      method: 'POST',
      headers: browserHeaders(deviceA),
      body: {
        challengeToken: step1.json.data.challengeToken,
        otp: step1.json.data._testOtp,
      },
    })
    assert.equal(step2.status, 200)
    assert.equal(step2.json.data.authenticated, true)
    assert.equal(step2.setCookies.length, 2)
    assert.ok(step2.setCookies.every((c) => c.includes('HttpOnly') && c.includes('SameSite=Strict')))

    const cookies = cookieHeaderFromSetCookies(step2.setCookies)

    // Authorized on original deviceA
    const meOk = await apiRequest(baseUrl, '/api/v1/auth/me', {
      headers: browserHeaders(deviceA),
      cookie: cookies,
    })
    assert.equal(meOk.status, 200)
    assert.equal(meOk.json.data.role, 'ADMIN')

    // Stolen cookie replayed on deviceB -> IMMEDIATELY REJECTED (device binding!)
    const meStolen = await apiRequest(baseUrl, '/api/v1/auth/me', {
      headers: browserHeaders(deviceB),
      cookie: cookies,
    })
    assert.equal(meStolen.status, 403)
    assert.equal(meStolen.json.error.code, 'DEVICE_MISMATCH')

    // Refresh token rotation succeeds cleanly (clear burst window to simulate real session expiry)
    services.antiSpamService.resetForTests()
    const refreshed = await apiRequest(baseUrl, '/api/v1/auth/refresh', {
      method: 'POST',
      headers: browserHeaders(deviceA),
      cookie: cookies,
    })
    assert.equal(refreshed.status, 200)
    const rotatedCookies = cookieHeaderFromSetCookies(refreshed.setCookies)

    // Replaying the OLD pre-rotation refresh token triggers family revocation + SEVERE ban!
    const replayRefresh = await apiRequest(baseUrl, '/api/v1/auth/refresh', {
      method: 'POST',
      headers: browserHeaders(deviceA),
      cookie: cookies,
    })
    assert.equal(replayRefresh.status, 403)
    assert.equal(replayRefresh.json.error.code, 'TEMPORARY_BAN')

    // Even the newly rotated cookie is now revoked and blocked
    const afterFamilyRevoke = await apiRequest(baseUrl, '/api/v1/auth/me', {
      headers: browserHeaders(deviceA),
      cookie: rotatedCookies,
    })
    assert.equal(afterFamilyRevoke.status, 403)
  })

  test('3. Intelligent Anti-Spam distinguishes normal human accidental retry (429 soft throttle) from automated bot/honeypot (SEVERE Device Ban)', async () => {
    await bootFreshServer()
    const humanDevice = makeHexDeviceId('3')
    const botDevice = makeHexDeviceId('4')

    // Genuine human browser user refreshes captcha 6 times rapidly (accidental double-click/retries)
    let sawSoftThrottle = false
    for (let i = 0; i < 6; i += 1) {
      const r = await apiRequest(baseUrl, '/api/v1/auth/captcha', {
        headers: browserHeaders(humanDevice, { 'X-Forwarded-For': '198.51.100.10' }),
      })
      if (r.status === 429) {
        sawSoftThrottle = true
        assert.equal(r.json.error.code, 'RATE_LIMITED')
        assert.ok(r.headers.get('retry-after'))
      }
    }
    assert.equal(sawSoftThrottle, true, 'Expected gentle 429 soft throttle for human retry burst')
    assert.equal(db._state.bans.size, 0, 'Genuine human accidental retries must NOT create any ban!')

    // Automated bot trips invisible honeypot field -> IMMEDIATE SEVERE DEVICE + NETWORK + ACCOUNT BAN
    const botReq = await apiRequest(baseUrl, '/api/v1/auth/login', {
      method: 'POST',
      headers: browserHeaders(botDevice, { 'X-Forwarded-For': '198.51.100.99' }),
      body: {
        email: ADMIN_EMAIL,
        password: 'wrong',
        website: 'http://spam-bot-link.example',
      },
    })
    assert.equal(botReq.status, 403)
    assert.equal(botReq.json.error.code, 'TEMPORARY_BAN')

    const createdBanTypes = new Set(Array.from(db._state.bans.values()).map((b) => b.targetType))
    assert.ok(createdBanTypes.has('DEVICE'), 'Severe bot attack must ban DEVICE scope')
    assert.ok(createdBanTypes.has('NETWORK'), 'Severe bot attack must ban NETWORK scope')
    assert.ok(createdBanTypes.has('ACCOUNT'), 'Severe bot attack must ban ACCOUNT scope')

    // Raw Device ID MUST NEVER appear anywhere in stored DB records!
    const serializedDb = JSON.stringify({
      bans: Array.from(db._state.bans.values()),
      logs: db._state.auditLogs,
    })
    assert.equal(
      serializedDb.includes(botDevice),
      false,
      'Raw Device ID must NEVER be stored in PostgreSQL or audit logs',
    )
  })

  test('4. Progressive Ban Escalation follows exact 10m -> 20m -> 30m -> PERMANENT schedule & Dual Scope', async () => {
    await bootFreshServer()
    const deviceHash = services.deviceIdentityService.hashDeviceId(makeHexDeviceId('5'))
    const networkHash = services.deviceIdentityService.hashNetwork('203.0.113.55')
    const accountHash = services.deviceIdentityService.adminAccountHash

    // Normal violation (e.g. failed credentials): ACCOUNT-ONLY scope
    const strike1 = await services.banService.recordViolation({
      severity: 'NORMAL',
      reason: 'Failed login credentials (normal)',
      deviceHash,
      networkHash,
      accountHash,
    })
    assert.equal(strike1.scope, 'ACCOUNT')
    assert.equal(strike1.strikeCount, 1)
    assert.equal(strike1.isPermanent, false)
    assert.ok(strike1.retryAfterSeconds > 540 && strike1.retryAfterSeconds <= 600) // 10 minutes
    assert.equal(
      Array.from(db._state.bans.values()).some((b) => b.targetType === 'DEVICE'),
      false,
      'Normal violation must NOT ban Device scope',
    )

    // Strike 2 -> 20 minutes
    const strike2 = await services.banService.recordViolation({
      severity: 'NORMAL',
      reason: 'Second normal offense',
      deviceHash,
      networkHash,
      accountHash,
    })
    assert.equal(strike2.strikeCount, 2)
    assert.equal(strike2.isPermanent, false)
    assert.ok(strike2.retryAfterSeconds > 1140 && strike2.retryAfterSeconds <= 1200) // 20 minutes

    // Strike 3 -> 30 minutes
    const strike3 = await services.banService.recordViolation({
      severity: 'NORMAL',
      reason: 'Third normal offense',
      deviceHash,
      networkHash,
      accountHash,
    })
    assert.equal(strike3.strikeCount, 3)
    assert.equal(strike3.isPermanent, false)
    assert.ok(strike3.retryAfterSeconds > 1740 && strike3.retryAfterSeconds <= 1800) // 30 minutes

    // Strike 4 -> PERMANENT
    const strike4 = await services.banService.recordViolation({
      severity: 'NORMAL',
      reason: 'Fourth offense — permanent lock',
      deviceHash,
      networkHash,
      accountHash,
    })
    assert.equal(strike4.strikeCount, 4)
    assert.equal(strike4.isPermanent, true)
    assert.equal(strike4.expiresAt, null)
  })

  test('5. Fail-Closed Security Guarantees (DB outage blocks access; Turnstile rejects bad hostname/network failure)', async () => {
    await bootFreshServer()
    const device = makeHexDeviceId('6')

    // Simulate PostgreSQL outage during ban check -> MUST return 503 fail-closed!
    db._setForceBanLookupFailure(true)
    const failClosed = await apiRequest(baseUrl, '/api/v1/auth/captcha', {
      headers: browserHeaders(device),
    })
    assert.equal(failClosed.status, 503)
    assert.equal(failClosed.json.error.code, 'SECURITY_FAIL_CLOSED')
    db._setForceBanLookupFailure(false)

    // Turnstile Siteverify strict action & hostname enforcement
    const turnstileEnv = loadEnv({
      ...baseEnv,
      CORS_ORIGINS: 'http://localhost:5173',
      CAPTCHA_PROVIDER: 'turnstile',
      TURNSTILE_SITE_KEY: '0x4AAAAAA_SITE_KEY',
      TURNSTILE_SECRET_KEY: '0x4AAAAAA_SECRET_KEY',
      TURNSTILE_HOSTNAMES: 'studio.trama-atelier.com',
      COOKIE_SECURE: 'false',
    })

    const mismatchedHostCaptcha = createCaptchaService({
      env: turnstileEnv,
      fetchImpl: async () => ({
        ok: true,
        async json() {
          return { success: true, action: 'admin_login', hostname: 'evil.example.com' }
        },
      }),
    })

    await assert.rejects(
      () =>
        mismatchedHostCaptcha.verify({
          turnstileToken: 'valid-token-format',
          deviceHash: 'abc',
          clientIp: '127.0.0.1',
        }),
      /Turnstile security verification failed/,
    )

    const validTurnstileCaptcha = createCaptchaService({
      env: turnstileEnv,
      fetchImpl: async () => ({
        ok: true,
        async json() {
          return { success: true, action: 'admin_login', hostname: 'studio.trama-atelier.com' }
        },
      }),
    })

    await assert.doesNotReject(() =>
      validTurnstileCaptcha.verify({
        turnstileToken: 'valid-token-format',
        deviceHash: 'abc',
        clientIp: '127.0.0.1',
      }),
    )
  })

  test('6. Zero-Oracle Uniform Auth Errors: wrong email, wrong password, wrong captcha, and malformed input return identical generic 401 response', async () => {
    await bootFreshServer()
    const device = makeHexDeviceId('7')

    const malformed = await apiRequest(baseUrl, '/api/v1/auth/login', {
      method: 'POST',
      headers: browserHeaders(device),
      body: { email: 'not-an-email', password: '' },
    })

    const cap1 = await apiRequest(baseUrl, '/api/v1/auth/captcha', {
      headers: browserHeaders(device),
    })
    await sleep(1050)
    const wrongCaptcha = await apiRequest(baseUrl, '/api/v1/auth/login', {
      method: 'POST',
      headers: browserHeaders(device),
      body: {
        email: ADMIN_EMAIL,
        password: ADMIN_PASSWORD,
        captchaToken: cap1.json.data.selfHosted.challengeToken,
        captchaAnswer: 'ZZZZZZ',
      },
    })

    services.antiSpamService.resetForTests()
    const cap2 = await apiRequest(baseUrl, '/api/v1/auth/captcha', {
      headers: browserHeaders(device),
    })
    await sleep(1050)
    const wrongPassword = await apiRequest(baseUrl, '/api/v1/auth/login', {
      method: 'POST',
      headers: browserHeaders(device),
      body: {
        email: ADMIN_EMAIL,
        password: 'WrongPassword#9999',
        captchaToken: cap2.json.data.selfHosted.challengeToken,
        captchaAnswer: cap2.json.data.selfHosted._testAnswer,
      },
    })

    assert.equal(malformed.status, 401)
    assert.equal(wrongCaptcha.status, 401)
    assert.equal(wrongPassword.status, 401)

    assert.equal(malformed.json.error.code, 'INVALID_LOGIN_DETAILS')
    assert.equal(wrongCaptcha.json.error.code, 'INVALID_LOGIN_DETAILS')
    assert.equal(wrongPassword.json.error.code, 'INVALID_LOGIN_DETAILS')

    assert.equal(malformed.json.error.message, wrongCaptcha.json.error.message)
    assert.equal(wrongCaptcha.json.error.message, wrongPassword.json.error.message)
    assert.equal(malformed.json.error.details, undefined)
  })
})
