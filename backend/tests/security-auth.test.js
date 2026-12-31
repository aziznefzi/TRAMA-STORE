import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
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
  const products = new Map()
  const productImages = new Map()
  const variants = new Map()
  const orders = new Map()
  const coupons = new Map()
  const reviews = new Map()
  let forceBanLookupFailure = false

  const api = {
    _state: { bans, challenges, sessions, auditLogs, products, productImages, variants, orders, coupons, reviews },
    _setForceBanLookupFailure(flag) {
      forceBanLookupFailure = flag
    },
    async $transaction(fn) {
      return fn(api)
    },
    securityBan: {
      async count({ where } = {}) {
        let rows = Array.from(bans.values())
        if (where?.revokedAt === null) rows = rows.filter((r) => r.revokedAt === null)
        if (where?.OR) {
          rows = rows.filter(
            (r) => r.isPermanent || (r.expiresAt && new Date(r.expiresAt) > new Date()),
          )
        }
        return rows.length
      },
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
      async updateMany({ where, data }) {
        let count = 0
        for (const [id, rec] of challenges.entries()) {
          const matchId = !where.id || rec.id === where.id
          const matchConsumed = where.consumedAt === undefined || rec.consumedAt === where.consumedAt
          const matchAttempts =
            !where.attempts?.lt || rec.attempts < where.attempts.lt
          const matchExpires =
            !where.expiresAt?.gt || new Date(rec.expiresAt) > new Date(where.expiresAt.gt)
          const matchResend =
            where.resendCount === undefined || rec.resendCount === where.resendCount
          if (matchId && matchConsumed && matchAttempts && matchExpires && matchResend) {
            const next = { ...rec }
            for (const [k, v] of Object.entries(data)) {
              if (v && typeof v === 'object' && typeof v.increment === 'number') {
                next[k] = (next[k] || 0) + v.increment
              } else {
                next[k] = v
              }
            }
            challenges.set(id, next)
            count += 1
          }
        }
        return { count }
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
          const matchRefreshHash =
            where.refreshTokenHash === undefined ||
            rec.refreshTokenHash === where.refreshTokenHash
          const matchExpires =
            !where.expiresAt?.gt || new Date(rec.expiresAt) > new Date(where.expiresAt.gt)
          if (matchId && matchFamily && matchRevoked && matchRefreshHash && matchExpires) {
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
    product: {
      async count({ where } = {}) {
        let rows = Array.from(products.values())
        if (where?.isActive !== undefined) rows = rows.filter((p) => p.isActive === where.isActive)
        if (where?.isFeatured !== undefined) rows = rows.filter((p) => Boolean(p.isFeatured) === where.isFeatured)
        return rows.length
      },
      async findMany({ where, include, orderBy, take } = {}) {
        let rows = Array.from(products.values())
        if (where?.isActive !== undefined) rows = rows.filter((p) => p.isActive === where.isActive)
        if (where?.isFeatured !== undefined) rows = rows.filter((p) => Boolean(p.isFeatured) === where.isFeatured)
        if (where?.id?.in) rows = rows.filter((p) => where.id.in.includes(p.id))
        if (where?.id?.notIn) rows = rows.filter((p) => !where.id.notIn.includes(p.id))
        if (where?.category) rows = rows.filter((p) => p.category === where.category)
        if (where?.type) rows = rows.filter((p) => p.type === where.type)

        const orders = Array.isArray(orderBy) ? orderBy : orderBy ? [orderBy] : [{ createdAt: 'desc' }]
        rows.sort((a, b) => {
          for (const rule of orders) {
            if (rule.featuredOrder) {
              const av = a.featuredOrder ?? 999
              const bv = b.featuredOrder ?? 999
              if (av !== bv) return rule.featuredOrder === 'asc' ? av - bv : bv - av
            }
            if (rule.createdAt) {
              const diff = new Date(a.createdAt) - new Date(b.createdAt)
              if (diff !== 0) return rule.createdAt === 'asc' ? diff : -diff
            }
          }
          return 0
        })
        if (typeof take === 'number') rows = rows.slice(0, take)

        return rows.map((p) => ({
          ...p,
          ...(include?.images
            ? { images: Array.from(productImages.values()).filter((i) => i.productId === p.id) }
            : {}),
          ...(include?.variants
            ? { variants: Array.from(variants.values()).filter((v) => v.productId === p.id) }
            : {}),
        }))
      },
      async findFirst({ where, include } = {}) {
        const list = Array.from(products.values())
        const found = list.find((p) => {
          if (where?.isActive !== undefined && p.isActive !== where.isActive) return false
          if (where?.OR) {
            return where.OR.some((c) => (c.id && p.id === c.id) || (c.slug && p.slug === c.slug))
          }
          return true
        })
        if (!found) return null
        return {
          ...found,
          ...(include?.images
            ? { images: Array.from(productImages.values()).filter((i) => i.productId === found.id) }
            : {}),
          ...(include?.variants
            ? { variants: Array.from(variants.values()).filter((v) => v.productId === found.id) }
            : {}),
        }
      },
      async findUnique({ where, include } = {}) {
        const found = products.get(where.id) ?? null
        if (!found) return null
        return {
          ...found,
          ...(include?.images
            ? { images: Array.from(productImages.values()).filter((i) => i.productId === found.id) }
            : {}),
          ...(include?.variants
            ? { variants: Array.from(variants.values()).filter((v) => v.productId === found.id) }
            : {}),
        }
      },
      async create({ data, include }) {
        const now = new Date(Date.now() + seq * 10)
        const id = `prod_${seq++}`
        const { variants: variantNested, images: imageNested, ...rest } = data
        const rec = {
          id,
          isActive: true,
          isFeatured: false,
          featuredOrder: null,
          createdAt: now,
          updatedAt: now,
          ...rest,
        }
        products.set(id, rec)
        const createdImages = []
        if (imageNested?.create) {
          for (const img of imageNested.create) {
            const iid = `pimg_${seq++}`
            const iRec = { id: iid, productId: id, createdAt: now, ...img }
            productImages.set(iid, iRec)
            createdImages.push(iRec)
          }
        }
        const createdVariants = []
        if (variantNested?.create) {
          for (const v of variantNested.create) {
            const vid = `var_${seq++}`
            const vRec = { id: vid, productId: id, createdAt: now, updatedAt: now, ...v }
            variants.set(vid, vRec)
            createdVariants.push(vRec)
          }
        }
        return {
          ...rec,
          ...(include?.images ? { images: createdImages } : {}),
          ...(include?.variants ? { variants: createdVariants } : {}),
        }
      },
      async update({ where, data }) {
        const rec = products.get(where.id)
        if (!rec) throw new Error('Not found')
        const updated = { ...rec, ...data, updatedAt: new Date() }
        products.set(where.id, updated)
        return updated
      },
      async updateMany({ where, data }) {
        let count = 0
        for (const [id, rec] of products.entries()) {
          if (where?.isFeatured !== undefined && Boolean(rec.isFeatured) !== where.isFeatured) continue
          products.set(id, { ...rec, ...data, updatedAt: new Date() })
          count += 1
        }
        return { count }
      },
      async delete({ where }) {
        const rec = products.get(where.id)
        products.delete(where.id)
        for (const [iid, img] of productImages.entries()) {
          if (img.productId === where.id) productImages.delete(iid)
        }
        for (const [vid, v] of variants.entries()) {
          if (v.productId === where.id) variants.delete(vid)
        }
        return rec
      },
    },
    productImage: {
      async create({ data }) {
        const iid = `pimg_${seq++}`
        const rec = { id: iid, createdAt: new Date(), ...data }
        productImages.set(iid, rec)
        return rec
      },
      async deleteMany({ where }) {
        let count = 0
        for (const [iid, img] of productImages.entries()) {
          if (!where.productId || img.productId === where.productId) {
            productImages.delete(iid)
            count += 1
          }
        }
        return { count }
      },
    },
    productVariant: {
      async create({ data }) {
        const now = new Date()
        const vid = `var_${seq++}`
        const vRec = { id: vid, createdAt: now, updatedAt: now, ...data }
        variants.set(vid, vRec)
        return vRec
      },
      async deleteMany({ where }) {
        let count = 0
        for (const [vid, v] of variants.entries()) {
          const matchProd = !where.productId || v.productId === where.productId
          const matchColor = !where.color?.in || where.color.in.includes(v.color)
          if (matchProd && matchColor) {
            variants.delete(vid)
            count += 1
          }
        }
        return { count }
      },
      async upsert({ where, update, create }) {
        const key = where.productId_color_size
        const existing = Array.from(variants.values()).find(
          (v) => v.productId === key.productId && v.color === key.color && v.size === key.size,
        )
        if (existing) {
          const next = { ...existing, ...update, updatedAt: new Date() }
          variants.set(existing.id, next)
          return next
        }
        const vid = `var_${seq++}`
        const next = { id: vid, createdAt: new Date(), updatedAt: new Date(), ...create }
        variants.set(vid, next)
        return next
      },
      async updateMany({ where, data }) {
        let count = 0
        for (const [vid, v] of variants.entries()) {
          const matchId = !where.id || v.id === where.id
          const matchProd = !where.productId || v.productId === where.productId
          const matchColor = !where.color || v.color === where.color
          const matchSize = !where.size || v.size === where.size
          const matchGte = where.stock?.gte === undefined || v.stock >= where.stock.gte
          if (matchId && matchProd && matchColor && matchSize && matchGte) {
            const next = { ...v }
            if (typeof data.stock?.decrement === 'number') next.stock -= data.stock.decrement
            else if (typeof data.stock?.increment === 'number') next.stock += data.stock.increment
            else if (typeof data.stock === 'number') next.stock = data.stock
            variants.set(vid, next)
            count += 1
          }
        }
        return { count }
      },
    },
    order: {
      async create({ data }) {
        const now = new Date()
        const id = `ord_${seq++}`
        const { items: nestedItems, ...rest } = data
        const createdItems = (nestedItems?.create || []).map((item) => ({
          id: `oi_${seq++}`,
          orderId: id,
          ...item,
        }))
        const rec = { id, createdAt: now, updatedAt: now, ...rest, items: createdItems }
        orders.set(id, rec)
        return rec
      },
      async findMany({ where, take } = {}) {
        let rows = Array.from(orders.values())
        if (where?.status) rows = rows.filter((o) => o.status === where.status)
        if (where?.createdAt?.gte) {
          rows = rows.filter((o) => new Date(o.createdAt) >= new Date(where.createdAt.gte))
        }
        rows.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        return take ? rows.slice(0, take) : rows
      },
      async findUnique({ where }) {
        return orders.get(where.id) ?? null
      },
      async update({ where, data }) {
        const rec = orders.get(where.id)
        const updated = { ...rec, ...data, updatedAt: new Date() }
        orders.set(where.id, updated)
        return updated
      },
      async delete({ where }) {
        const rec = orders.get(where.id)
        orders.delete(where.id)
        return rec
      },
    },
    coupon: {
      async count() {
        return coupons.size
      },
      async findUnique({ where }) {
        return Array.from(coupons.values()).find((c) => c.code === where.code) ?? null
      },
      async findMany() {
        return Array.from(coupons.values())
      },
      async create({ data }) {
        const rec = { id: `cpn_${seq++}`, createdAt: new Date(), updatedAt: new Date(), ...data }
        coupons.set(rec.id, rec)
        return rec
      },
      async update({ where, data }) {
        const rec = coupons.get(where.id)
        const updated = { ...rec, ...data, updatedAt: new Date() }
        coupons.set(where.id, updated)
        return updated
      },
    },
    review: {
      async create({ data }) {
        const now = new Date(Date.now() + seq)
        const rec = {
          id: `rev_${seq++}`,
          customerLocation: '',
          productName: '',
          isFeatured: false,
          featuredOrder: null,
          deviceHash: null,
          networkHash: null,
          createdAt: now,
          updatedAt: now,
          ...data,
        }
        reviews.set(rec.id, rec)
        return rec
      },
      async findMany({ where, orderBy, take, select } = {}) {
        let rows = Array.from(reviews.values())
        if (where?.isFeatured !== undefined) {
          rows = rows.filter((r) => r.isFeatured === where.isFeatured)
        }
        if (where?.rating !== undefined) {
          rows = rows.filter((r) => r.rating === where.rating)
        }
        if (where?.id?.in) {
          rows = rows.filter((r) => where.id.in.includes(r.id))
        }
        if (Array.isArray(orderBy)) {
          rows.sort((a, b) => {
            for (const clause of orderBy) {
              if (clause.isFeatured) {
                const diff = Number(b.isFeatured) - Number(a.isFeatured)
                if (diff !== 0) return clause.isFeatured === 'desc' ? diff : -diff
              }
              if (clause.featuredOrder) {
                const ao = a.featuredOrder ?? Number.MAX_SAFE_INTEGER
                const bo = b.featuredOrder ?? Number.MAX_SAFE_INTEGER
                if (ao !== bo) return clause.featuredOrder === 'asc' ? ao - bo : bo - ao
              }
              if (clause.createdAt) {
                const diff = new Date(b.createdAt) - new Date(a.createdAt)
                if (diff !== 0) return clause.createdAt === 'desc' ? diff : -diff
              }
            }
            return 0
          })
        }
        if (take) rows = rows.slice(0, take)
        if (select) {
          return rows.map((r) => {
            const picked = {}
            for (const [k, v] of Object.entries(select)) {
              if (v) picked[k] = r[k]
            }
            return picked
          })
        }
        return rows
      },
      async findUnique({ where }) {
        return reviews.get(where.id) ?? null
      },
      async update({ where, data }) {
        const rec = reviews.get(where.id)
        if (!rec) throw new Error('Review not found')
        const updated = { ...rec, ...data, updatedAt: new Date() }
        reviews.set(where.id, updated)
        return updated
      },
      async updateMany({ where, data }) {
        let count = 0
        for (const [id, rec] of reviews.entries()) {
          if (where?.isFeatured !== undefined && rec.isFeatured !== where.isFeatured) continue
          reviews.set(id, { ...rec, ...data, updatedAt: new Date() })
          count += 1
        }
        return { count }
      },
      async delete({ where }) {
        const rec = reviews.get(where.id)
        reviews.delete(where.id)
        return rec
      },
    },
  }

  return api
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

    // Genuine human browser user refreshes captcha 10 times rapidly (accidental double-click/flaky Wi-Fi retries)
    let sawSoftThrottle = false
    for (let i = 0; i < 10; i += 1) {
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

    // Automated bot trips invisible honeypot field -> IMMEDIATE SEVERE DEVICE + NETWORK BAN ONLY (NEVER locks Admin ACCOUNT!)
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
    assert.equal(
      createdBanTypes.has('ACCOUNT'),
      false,
      'Severe bot/spam attack MUST NEVER ban global Admin ACCOUNT scope!',
    )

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

  test('4. Progressive Ban Escalation: ACCOUNT is NEVER permanent (caps at 30m), while SEVERE DEVICE+NETWORK escalates 10m -> 20m -> 30m -> PERMANENT & resets on Admin revoke', async () => {
    await bootFreshServer()
    const deviceHash = services.deviceIdentityService.hashDeviceId(makeHexDeviceId('5'))
    const networkHash = services.deviceIdentityService.hashNetwork('203.0.113.55')
    const accountHash = services.deviceIdentityService.adminAccountHash

    // Normal credential violation: ACCOUNT-ONLY temporary cooldown (10m -> 20m -> 30m -> STILL 30m, NEVER PERMANENT!)
    const acct1 = await services.banService.recordViolation({
      severity: 'NORMAL',
      reason: 'Failed login credentials (normal)',
      deviceHash,
      networkHash,
      accountHash,
    })
    assert.equal(acct1.scope, 'ACCOUNT')
    assert.equal(acct1.strikeCount, 1)
    assert.equal(acct1.isPermanent, false)
    assert.ok(acct1.retryAfterSeconds > 540 && acct1.retryAfterSeconds <= 600) // 10 minutes
    assert.equal(
      Array.from(db._state.bans.values()).some((b) => b.targetType === 'DEVICE'),
      false,
      'Normal violation must NOT ban Device scope',
    )

    const acct2 = await services.banService.recordViolation({
      severity: 'NORMAL',
      reason: 'Second normal offense',
      deviceHash,
      networkHash,
      accountHash,
    })
    assert.equal(acct2.strikeCount, 2)
    assert.equal(acct2.isPermanent, false)
    assert.ok(acct2.retryAfterSeconds > 1140 && acct2.retryAfterSeconds <= 1200) // 20 minutes

    const acct3 = await services.banService.recordViolation({
      severity: 'NORMAL',
      reason: 'Third normal offense',
      deviceHash,
      networkHash,
      accountHash,
    })
    assert.equal(acct3.strikeCount, 3)
    assert.equal(acct3.isPermanent, false)
    assert.ok(acct3.retryAfterSeconds > 1740 && acct3.retryAfterSeconds <= 1800) // 30 minutes

    const acct4 = await services.banService.recordViolation({
      severity: 'NORMAL',
      reason: 'Fourth normal offense — MUST stay temporary, NEVER permanent on ACCOUNT!',
      deviceHash,
      networkHash,
      accountHash,
    })
    assert.equal(acct4.strikeCount, 4)
    assert.equal(acct4.isPermanent, false, 'ACCOUNT scope must NEVER become permanently banned')
    assert.ok(acct4.retryAfterSeconds > 1740 && acct4.retryAfterSeconds <= 1800) // capped at 30 minutes

    // Severe attack/tampering: DEVICE + NETWORK escalates 10m -> 20m -> 30m -> PERMANENT
    const sev1 = await services.banService.recordViolation({
      severity: 'SEVERE',
      reason: 'Spam/tampering strike 1',
      deviceHash,
      networkHash,
    })
    assert.equal(sev1.scope, 'DEVICE')
    assert.equal(sev1.strikeCount, 1)
    assert.equal(sev1.isPermanent, false)
    assert.ok(sev1.retryAfterSeconds > 540 && sev1.retryAfterSeconds <= 600)

    const sev2 = await services.banService.recordViolation({
      severity: 'SEVERE',
      reason: 'Spam/tampering strike 2',
      deviceHash,
      networkHash,
    })
    assert.equal(sev2.strikeCount, 2)
    assert.ok(sev2.retryAfterSeconds > 1140 && sev2.retryAfterSeconds <= 1200)

    const sev3 = await services.banService.recordViolation({
      severity: 'SEVERE',
      reason: 'Spam/tampering strike 3',
      deviceHash,
      networkHash,
    })
    assert.equal(sev3.strikeCount, 3)
    assert.ok(sev3.retryAfterSeconds > 1740 && sev3.retryAfterSeconds <= 1800)

    const sev4 = await services.banService.recordViolation({
      severity: 'SEVERE',
      reason: 'Spam/tampering strike 4 — PERMANENT device ban',
      deviceHash,
      networkHash,
    })
    assert.equal(sev4.strikeCount, 4)
    assert.equal(sev4.isPermanent, true)
    assert.equal(sev4.expiresAt, null)

    // Admin revokes false-positive ban -> resets strikeCount to 0 & clears permanence
    const revoked = await services.banService.revokeBan(sev4.id, 'Verified legitimate admin device')
    assert.equal(revoked.strikeCount, 0)
    assert.equal(revoked.isPermanent, false)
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

  test('7. Admin Anti-Self-DoS Immunity: Unauthenticated spam/honeypot attacks ban ONLY attackers, never locking out the real Admin', async () => {
    await bootFreshServer()
    const adminDevice = makeHexDeviceId('a')
    const adminIp = '198.51.100.2'

    // 4 attackers from different devices/IPs trip honeypot -> each gets DEVICE + NETWORK banned
    for (let i = 1; i <= 4; i += 1) {
      const attackerDevice = makeHexDeviceId(String(i + 5))
      const attackerIp = `203.0.113.${10 + i}`
      const res = await apiRequest(baseUrl, '/api/v1/auth/login', {
        method: 'POST',
        headers: browserHeaders(attackerDevice, { 'X-Forwarded-For': attackerIp }),
        body: { email: ADMIN_EMAIL, password: 'wrong', website: 'spam-bot' },
      })
      assert.equal(res.status, 403)
      assert.equal(res.json.error.code, 'TEMPORARY_BAN')
    }

    // Real Admin on clean device/IP can STILL fetch captcha, log in, verify OTP, and inspect/revoke bans!
    const cap = await apiRequest(baseUrl, '/api/v1/auth/captcha', {
      headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
    })
    assert.equal(cap.status, 200)
    // Verify SVG Captcha contains ZERO plaintext <text> elements (vector <path> only!)
    assert.equal(
      cap.json.data.selfHosted.svg.includes('<text'),
      false,
      'Self-hosted SVG captcha must render distorted vector <path> outlines with zero plaintext <text>',
    )
    assert.ok(cap.json.data.selfHosted.svg.includes('<path'))

    await sleep(1050)
    const loginRes = await apiRequest(baseUrl, '/api/v1/auth/login', {
      method: 'POST',
      headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
      body: {
        email: ADMIN_EMAIL,
        password: ADMIN_PASSWORD,
        captchaToken: cap.json.data.selfHosted.challengeToken,
        captchaAnswer: cap.json.data.selfHosted._testAnswer,
      },
    })
    assert.equal(loginRes.status, 200)
    assert.equal(loginRes.json.data.step, 'OTP_REQUIRED')

    const otpRes = await apiRequest(baseUrl, '/api/v1/auth/verify-otp', {
      method: 'POST',
      headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
      body: {
        challengeToken: loginRes.json.data.challengeToken,
        otp: loginRes.json.data._testOtp,
      },
    })
    assert.equal(otpRes.status, 200)
    const adminCookies = cookieHeaderFromSetCookies(otpRes.setCookies)

    // Even if a temporary ACCOUNT cooldown happens externally, authenticated Admin stays online & can manage bans!
    await services.banService.recordViolation({
      severity: 'NORMAL',
      reason: 'External wrong password attempts',
      accountHash: services.deviceIdentityService.adminAccountHash,
    })

    const bansRes = await apiRequest(baseUrl, '/api/v1/security/bans', {
      headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
      cookie: adminCookies,
    })
    assert.equal(bansRes.status, 200)
    assert.ok(bansRes.json.data.bans.length >= 4)

    // Clean logout followed by stale-tab refresh MUST return 401 WITHOUT falsely banning the Admin!
    const logoutRes = await apiRequest(baseUrl, '/api/v1/auth/logout', {
      method: 'POST',
      headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
      cookie: adminCookies,
    })
    assert.equal(logoutRes.status, 200)

    services.antiSpamService.resetForTests()
    const staleRefresh = await apiRequest(baseUrl, '/api/v1/auth/refresh', {
      method: 'POST',
      headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
      cookie: adminCookies,
    })
    assert.equal(staleRefresh.status, 401)
    assert.equal(staleRefresh.json.error.code, 'SESSION_REVOKED')
  })

  test('8. Atomic OTP Concurrency Guard & Production Env Hardening', async () => {
    await bootFreshServer()
    const device = makeHexDeviceId('b')
    const ip = '198.51.100.77'

    const cap = await apiRequest(baseUrl, '/api/v1/auth/captcha', {
      headers: browserHeaders(device, { 'X-Forwarded-For': ip }),
    })
    await sleep(1050)
    const loginRes = await apiRequest(baseUrl, '/api/v1/auth/login', {
      method: 'POST',
      headers: browserHeaders(device, { 'X-Forwarded-For': ip }),
      body: {
        email: ADMIN_EMAIL,
        password: ADMIN_PASSWORD,
        captchaToken: cap.json.data.selfHosted.challengeToken,
        captchaAnswer: cap.json.data.selfHosted._testAnswer,
      },
    })
    assert.equal(loginRes.status, 200)

    // Fire 2 simultaneous /verify-otp requests with the exact same valid OTP -> ONLY 1 may succeed!
    const [r1, r2] = await Promise.all([
      apiRequest(baseUrl, '/api/v1/auth/verify-otp', {
        method: 'POST',
        headers: browserHeaders(device, { 'X-Forwarded-For': ip }),
        body: {
          challengeToken: loginRes.json.data.challengeToken,
          otp: loginRes.json.data._testOtp,
        },
      }),
      apiRequest(baseUrl, '/api/v1/auth/verify-otp', {
        method: 'POST',
        headers: browserHeaders(device, { 'X-Forwarded-For': ip }),
        body: {
          challengeToken: loginRes.json.data.challengeToken,
          otp: loginRes.json.data._testOtp,
        },
      }),
    ])

    const statuses = [r1.status, r2.status].sort((a, b) => a - b)
    assert.deepEqual(statuses, [200, 401], 'Atomic OTP consumption must allow only 1 session per OTP')

    // Production env MUST reject self_hosted captcha alone
    assert.throws(
      () =>
        loadEnv({
          ...baseEnv,
          NODE_ENV: 'production',
          CAPTCHA_PROVIDER: 'self_hosted',
          TURNSTILE_HOSTNAMES: '',
          COOKIE_SECURE: 'true',
          RESEND_API_KEY: 're_live_example_key_12345',
          CORS_ORIGINS: 'https://trama-atelier.com',
        }),
      /Production CAPTCHA_PROVIDER must be "turnstile" or "both"/,
    )
  })

  test('9. Phase 2 Commerce APIs enforce Ban/Anti-Spam/Admin Auth on every route + Image Upload Magic Bytes + Atomic Checkout + Accept/Delete Order + Analytics', async () => {
    const tmpUploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'trama-upload-test-'))
    try {
      await bootFreshServer(baseEnv, { uploadDir: tmpUploadDir })
      await db.coupon.create({ data: { code: 'ATELIER10', discountPercent: 10, isActive: true } })

      const adminDevice = makeHexDeviceId('c')
      const adminIp = '198.51.100.40'
      const guestDevice = makeHexDeviceId('d')
      const guestIp = '198.51.100.41'
      const botDevice = makeHexDeviceId('e')
      const botIp = '198.51.100.42'

      // 1. Unauthenticated guest is blocked from Admin CRUD, Analytics, and Upload endpoints
      const unauthCreate = await apiRequest(baseUrl, '/api/v1/products', {
        method: 'POST',
        headers: browserHeaders(guestDevice, { 'X-Forwarded-For': guestIp }),
        body: { name: 'Fake', category: 'Women', type: 'Tailoring', price: 100, imageUrl: '/trama/blazer.webp', colors: ['Black'] },
      })
      assert.equal(unauthCreate.status, 401)

      const unauthAnalytics = await apiRequest(baseUrl, '/api/v1/analytics/overview', {
        headers: browserHeaders(guestDevice, { 'X-Forwarded-For': guestIp }),
      })
      assert.equal(unauthAnalytics.status, 401)

      // 2. Authenticate Studio Admin cleanly
      const cap = await apiRequest(baseUrl, '/api/v1/auth/captcha', {
        headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
      })
      await sleep(1050)
      const step1 = await apiRequest(baseUrl, '/api/v1/auth/login', {
        method: 'POST',
        headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
        body: {
          email: ADMIN_EMAIL,
          password: ADMIN_PASSWORD,
          captchaToken: cap.json.data.selfHosted.challengeToken,
          captchaAnswer: cap.json.data.selfHosted._testAnswer,
        },
      })
      const step2 = await apiRequest(baseUrl, '/api/v1/auth/verify-otp', {
        method: 'POST',
        headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
        body: {
          challengeToken: step1.json.data.challengeToken,
          otp: step1.json.data._testOtp,
        },
      })
      assert.equal(step2.status, 200)
      const adminCookies = cookieHeaderFromSetCookies(step2.setCookies)

      // 3. Admin image upload: reject fake SVG/text bytes, accept real PNG magic bytes
      const fakePngRes = await fetch(`${baseUrl}/api/v1/uploads/product-image`, {
        method: 'POST',
        headers: {
          ...browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
          'Content-Type': 'image/png',
          Cookie: adminCookies,
        },
        body: Buffer.from('<svg onload="alert(1)"></svg>'),
      })
      assert.equal(fakePngRes.status, 400)

      const validPngHeader = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
        0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
      ])
      const realPngRes = await fetch(`${baseUrl}/api/v1/uploads/product-image`, {
        method: 'POST',
        headers: {
          ...browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
          'Content-Type': 'image/png',
          Cookie: adminCookies,
        },
        body: validPngHeader,
      })
      assert.equal(realPngRes.status, 201)
      const uploadJson = await realPngRes.json()
      assert.ok(uploadJson.data.imageUrl.startsWith('/api/v1/uploads/'))

      // 4. Admin creates product with uploaded image, rejects unsafe SSRF/XSS URL
      const badUrlProduct = await apiRequest(baseUrl, '/api/v1/products', {
        method: 'POST',
        headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
        cookie: adminCookies,
        body: {
          name: 'Bad URL Piece',
          category: 'Women',
          type: 'Tailoring',
          price: 200,
          imageUrl: 'http://127.0.0.1/internal.png',
          colors: ['Black'],
        },
      })
      assert.equal(badUrlProduct.status, 400)

      const createdProd = await apiRequest(baseUrl, '/api/v1/products', {
        method: 'POST',
        headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
        cookie: adminCookies,
        body: {
          name: 'The Atelier Overcoat',
          category: 'Men',
          type: 'Outerwear',
          price: 300,
          images: [
            { url: uploadJson.data.imageUrl, color: 'Charcoal', colorHex: '#272826' },
            { url: 'https://images.unsplash.com/photo-1539533018447-63fcce2678e3', color: 'Forest Olive', colorHex: '#4f5946' },
          ],
          defaultStock: 5,
        },
      })
      assert.equal(createdProd.status, 201)
      assert.equal(createdProd.json.data.product.images.length, 2)
      assert.deepEqual(createdProd.json.data.product.colors, ['Charcoal', 'Forest Olive'])
      assert.equal(createdProd.json.data.product.colorHexMap['Forest Olive'], '#4f5946')
      const prodId = createdProd.json.data.product.id

      // 5. Checkout spam bot tripping honeypot gets SEVERE DEVICE + NETWORK ban & is blocked from catalog too!
      const spamCheckout = await apiRequest(baseUrl, '/api/v1/orders', {
        method: 'POST',
        headers: browserHeaders(botDevice, { 'X-Forwarded-For': botIp }),
        body: {
          customerName: 'Bot Spammer',
          customerEmail: 'bot@example.com',
          customerPhone: '+1234567890',
          shippingAddress: '123 Bot Lane',
          shippingCity: 'Nowhere',
          paymentMethod: 'Cash on Delivery',
          website: 'http://spam.example',
          items: [{ productId: prodId, color: 'Charcoal', size: 'M', qty: 1 }],
        },
      })
      assert.equal(spamCheckout.status, 403)
      assert.equal(spamCheckout.json.error.code, 'TEMPORARY_BAN')

      const bannedCatalogRead = await apiRequest(baseUrl, '/api/v1/products', {
        headers: browserHeaders(botDevice, { 'X-Forwarded-For': botIp }),
      })
      assert.equal(bannedCatalogRead.status, 403)

      // 6. Genuine guest places atomic order with ATELIER10 -> $300 - 10% = $270 (free shipping >= $200)
      const guestOrder = await apiRequest(baseUrl, '/api/v1/orders', {
        method: 'POST',
        headers: browserHeaders(guestDevice, { 'X-Forwarded-For': guestIp }),
        body: {
          customerName: 'Lina Mansour',
          customerEmail: 'lina@example.com',
          customerPhone: '+216 20 123 456',
          shippingAddress: '14 Rue de la Liberte',
          shippingCity: 'Tunis',
          paymentMethod: 'Cash on Delivery',
          couponCode: 'ATELIER10',
          items: [{ productId: prodId, color: 'Charcoal', size: 'M', qty: 1 }],
        },
      })
      assert.equal(guestOrder.status, 201)
      assert.equal(guestOrder.json.data.order.total, 270)
      assert.equal(guestOrder.json.data.order.phone, '+216 20 123 456')
      const orderId = guestOrder.json.data.order.id

      // 7. Admin accepts order -> Confirmed, checks Analytics, then deletes order & product
      const accepted = await apiRequest(baseUrl, `/api/v1/orders/${orderId}/accept`, {
        method: 'POST',
        headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
        cookie: adminCookies,
      })
      assert.equal(accepted.status, 200)
      assert.equal(accepted.json.data.order.status, 'Confirmed')

      const stats = await apiRequest(baseUrl, '/api/v1/analytics/overview?days=30', {
        headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
        cookie: adminCookies,
      })
      assert.equal(stats.status, 200)
      assert.equal(stats.json.data.kpis.totalRevenue, 270)
      assert.equal(stats.json.data.kpis.confirmedOrders, 1)

      const deletedOrder = await apiRequest(baseUrl, `/api/v1/orders/${orderId}`, {
        method: 'DELETE',
        headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
        cookie: adminCookies,
      })
      assert.equal(deletedOrder.status, 200)
      assert.equal(deletedOrder.json.data.deleted, true)

      const deletedProd = await apiRequest(baseUrl, `/api/v1/products/${prodId}`, {
        method: 'DELETE',
        headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
        cookie: adminCookies,
      })
      assert.equal(deletedProd.status, 200)
      assert.equal(deletedProd.json.data.deleted, true)
    } finally {
      await fs.rm(tmpUploadDir, { recursive: true, force: true }).catch(() => {})
    }
  })

  test('10. Customer Reviews: Guest Submit, Honeypot Ban, Admin 3-Slot Featured Curation & Deletion', async () => {
    await bootFreshServer(baseEnv)

    const adminDevice = makeHexDeviceId('8')
    const adminIp = '198.51.100.180'
    const botDevice = makeHexDeviceId('7')
    const botIp = '198.51.100.181'

    // 1. Admin review routes reject unauthenticated access
    const unauthList = await apiRequest(baseUrl, '/api/v1/reviews', {
      headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
    })
    assert.equal(unauthList.status, 401)

    const unauthFeature = await apiRequest(baseUrl, '/api/v1/reviews/featured', {
      method: 'PUT',
      headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
      body: { reviewIds: [] },
    })
    assert.equal(unauthFeature.status, 401)

    // 2. Four guests submit genuine reviews from distinct devices
    const guestSubmissions = [
      {
        device: makeHexDeviceId('1'),
        ip: '198.51.100.182',
        customerName: 'Amina Haddad',
        customerLocation: 'Tunis',
        productName: 'Atelier Wool Coat',
        rating: 5,
        comment: 'Remarkable drape and weight. Quiet tailoring that feels built to last years.',
      },
      {
        device: makeHexDeviceId('2'),
        ip: '198.51.100.183',
        customerName: 'Karim Ben Salem',
        customerLocation: 'Paris',
        productName: 'Structured Blazer',
        rating: 4,
        comment: 'Sharp shoulder line and breathable wool blend. Delivery packaging was impeccable.',
      },
      {
        device: makeHexDeviceId('3'),
        ip: '198.51.100.184',
        customerName: 'Sonia Trabelsi',
        customerLocation: 'Lyon',
        productName: 'Ribbed Knit',
        rating: 5,
        comment: 'Soft merino finish without pilling after multiple wears. True to size.',
      },
      {
        device: makeHexDeviceId('4'),
        ip: '198.51.100.185',
        customerName: 'Youssef Gharbi',
        customerLocation: 'Milan',
        productName: 'Draped Dress',
        rating: 5,
        comment: 'Minimalist silhouette with thoughtful seam work. Exceeded expectations.',
      },
    ]

    const createdIds = []
    for (const item of guestSubmissions) {
      const res = await apiRequest(baseUrl, '/api/v1/reviews', {
        method: 'POST',
        headers: browserHeaders(item.device, {
          'X-Forwarded-For': item.ip,
          'X-Client-Dwell-Ms': '4200',
        }),
        body: {
          customerName: item.customerName,
          customerLocation: item.customerLocation,
          productName: item.productName,
          rating: item.rating,
          comment: item.comment,
        },
      })
      assert.equal(res.status, 201)
      assert.equal(res.json.data.review.isFeatured, false)
      assert.equal(res.json.data.review.deviceHash, undefined)
      createdIds.push(res.json.data.review.id)
    }

    // Verify raw device IDs are NEVER stored in PostgreSQL reviews table
    const serializedReviews = JSON.stringify(Array.from(db._state.reviews.values()))
    assert.ok(!serializedReviews.includes(guestSubmissions[0].device))

    // 3. Before Admin curates, public showcase returns 0 featured reviews (zero demo fallback)
    const initialPublic = await apiRequest(baseUrl, '/api/v1/reviews/featured', {
      headers: browserHeaders(guestSubmissions[0].device, { 'X-Forwarded-For': guestSubmissions[0].ip }),
    })
    assert.equal(initialPublic.status, 200)
    assert.equal(initialPublic.json.data.reviews.length, 0)
    assert.equal(initialPublic.json.data.stats.totalCount, 4)

    // 4. Bot tripping review honeypot gets immediate SEVERE DEVICE+NETWORK ban
    const spamReview = await apiRequest(baseUrl, '/api/v1/reviews', {
      method: 'POST',
      headers: browserHeaders(botDevice, { 'X-Forwarded-For': botIp }),
      body: {
        customerName: 'Spam Bot',
        rating: 1,
        comment: 'Buy cheap replicas at spam link dot example right now!',
        website: 'http://spam.example',
      },
    })
    assert.equal(spamReview.status, 403)
    assert.equal(spamReview.json.error.code, 'TEMPORARY_BAN')

    // 5. Authenticate Admin via full 2FA
    const captchaRes = await apiRequest(baseUrl, '/api/v1/auth/captcha', {
      headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
    })
    await sleep(1050)
    const step1 = await apiRequest(baseUrl, '/api/v1/auth/login', {
      method: 'POST',
      headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
      body: {
        email: ADMIN_EMAIL,
        password: ADMIN_PASSWORD,
        captchaToken: captchaRes.json.data.selfHosted.challengeToken,
        captchaAnswer: captchaRes.json.data.selfHosted._testAnswer,
      },
    })
    assert.equal(step1.status, 200)
    const step2 = await apiRequest(baseUrl, '/api/v1/auth/verify-otp', {
      method: 'POST',
      headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
      body: {
        challengeToken: step1.json.data.challengeToken,
        otp: step1.json.data._testOtp,
      },
    })
    assert.equal(step2.status, 200)
    const adminCookies = cookieHeaderFromSetCookies(step2.setCookies)

    // 6. Admin lists all 4 reviews
    const adminList = await apiRequest(baseUrl, '/api/v1/reviews', {
      headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
      cookie: adminCookies,
    })
    assert.equal(adminList.status, 200)
    assert.equal(adminList.json.data.reviews.length, 4)

    // 7. Selecting 4 reviews is strictly rejected (max 3 featured allowed)
    const tooMany = await apiRequest(baseUrl, '/api/v1/reviews/featured', {
      method: 'PUT',
      headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
      cookie: adminCookies,
      body: { reviewIds: createdIds },
    })
    assert.equal(tooMany.status, 400)

    // 8. Admin freely chooses 3 reviews in custom display order [r3, r1, r4]
    const chosenOrder = [createdIds[2], createdIds[0], createdIds[3]]
    const curated = await apiRequest(baseUrl, '/api/v1/reviews/featured', {
      method: 'PUT',
      headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
      cookie: adminCookies,
      body: { reviewIds: chosenOrder },
    })
    assert.equal(curated.status, 200)
    assert.equal(curated.json.data.stats.featuredCount, 3)

    // 9. Public storefront endpoint returns ONLY those 3 reviews in exact Admin order
    const publicFeatured = await apiRequest(baseUrl, '/api/v1/reviews/featured', {
      headers: browserHeaders(guestSubmissions[0].device, { 'X-Forwarded-For': guestSubmissions[0].ip }),
    })
    assert.equal(publicFeatured.status, 200)
    assert.deepEqual(
      publicFeatured.json.data.reviews.map((r) => r.id),
      chosenOrder,
    )
    assert.deepEqual(
      publicFeatured.json.data.reviews.map((r) => r.featuredOrder),
      [1, 2, 3],
    )
    assert.equal(publicFeatured.json.data.reviews[0].deviceHash, undefined)
    assert.equal(publicFeatured.json.data.reviews[0].networkHash, undefined)

    // 10. Deleting a featured review compacts remaining featured slot numbers cleanly
    const delRes = await apiRequest(baseUrl, `/api/v1/reviews/${chosenOrder[0]}`, {
      method: 'DELETE',
      headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
      cookie: adminCookies,
    })
    assert.equal(delRes.status, 200)
    assert.equal(delRes.json.data.deleted, true)

    const afterDeletePublic = await apiRequest(baseUrl, '/api/v1/reviews/featured', {
      headers: browserHeaders(guestSubmissions[0].device, { 'X-Forwarded-For': guestSubmissions[0].ip }),
    })
    assert.equal(afterDeletePublic.status, 200)
    assert.deepEqual(
      afterDeletePublic.json.data.reviews.map((r) => r.id),
      [chosenOrder[1], chosenOrder[2]],
    )
    assert.deepEqual(
      afterDeletePublic.json.data.reviews.map((r) => r.featuredOrder),
      [1, 2],
    )
  })

  test('11. PORTFOLIO_DEMO_OTP_PREVIEW is strictly off by default and works end-to-end when explicitly enabled', async () => {
    const deviceOff = makeHexDeviceId('9')
    const ipOff = '198.51.100.190'

    // 1. Default (PORTFOLIO_DEMO_OTP_PREVIEW=false): demoOtpPreview is strictly omitted
    await bootFreshServer(baseEnv)
    const capOff = await apiRequest(baseUrl, '/api/v1/auth/captcha', {
      headers: browserHeaders(deviceOff, { 'X-Forwarded-For': ipOff }),
    })
    await sleep(1050)
    const step1Off = await apiRequest(baseUrl, '/api/v1/auth/login', {
      method: 'POST',
      headers: browserHeaders(deviceOff, { 'X-Forwarded-For': ipOff }),
      body: {
        email: ADMIN_EMAIL,
        password: ADMIN_PASSWORD,
        captchaToken: capOff.json.data.selfHosted.challengeToken,
        captchaAnswer: capOff.json.data.selfHosted._testAnswer,
      },
    })
    assert.equal(step1Off.status, 200)
    assert.equal(step1Off.json.data.demoOtpPreview, undefined)

    // 2. Opt-in (PORTFOLIO_DEMO_OTP_PREVIEW=true): demoOtpPreview is returned and completes real 2FA
    const demoEnv = loadEnv({
      ...baseEnv,
      CORS_ORIGINS: baseEnv.CORS_ORIGINS.join(','),
      TURNSTILE_HOSTNAMES: '',
      COOKIE_SECURE: 'false',
      PORTFOLIO_DEMO_OTP_PREVIEW: 'true',
    })
    await bootFreshServer(demoEnv)
    const deviceOn = makeHexDeviceId('a')
    const ipOn = '198.51.100.191'

    const capOn = await apiRequest(baseUrl, '/api/v1/auth/captcha', {
      headers: browserHeaders(deviceOn, { 'X-Forwarded-For': ipOn }),
    })
    await sleep(1050)
    const step1On = await apiRequest(baseUrl, '/api/v1/auth/login', {
      method: 'POST',
      headers: browserHeaders(deviceOn, { 'X-Forwarded-For': ipOn }),
      body: {
        email: ADMIN_EMAIL,
        password: ADMIN_PASSWORD,
        captchaToken: capOn.json.data.selfHosted.challengeToken,
        captchaAnswer: capOn.json.data.selfHosted._testAnswer,
      },
    })
    assert.equal(step1On.status, 200)
    assert.match(step1On.json.data.demoOtpPreview, /^\d{6}$/)

    const step2On = await apiRequest(baseUrl, '/api/v1/auth/verify-otp', {
      method: 'POST',
      headers: browserHeaders(deviceOn, { 'X-Forwarded-For': ipOn }),
      body: {
        challengeToken: step1On.json.data.challengeToken,
        otp: step1On.json.data.demoOtpPreview,
      },
    })
    assert.equal(step2On.status, 200)
    assert.equal(step2On.json.data.authenticated, true)
  })

  test('12. Homepage 4-Product Showcase: Auto Latest-4 fallback, Admin 4-slot selection, Delete compaction & Auto reset', async () => {
    await bootFreshServer()
    const adminDevice = makeHexDeviceId('c')
    const guestDevice = makeHexDeviceId('d')
    const adminIp = '198.51.100.201'
    const guestIp = '198.51.100.202'

    // 1. Unauthenticated caller cannot update homepage featured products
    const unauthPut = await apiRequest(baseUrl, '/api/v1/products/featured', {
      method: 'PUT',
      headers: browserHeaders(guestDevice, { 'X-Forwarded-For': guestIp }),
      body: { productIds: [] },
    })
    assert.equal(unauthPut.status, 401)

    // 2. Authenticate Admin via full 2FA
    const cap = await apiRequest(baseUrl, '/api/v1/auth/captcha', {
      headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
    })
    await sleep(1050)
    const step1 = await apiRequest(baseUrl, '/api/v1/auth/login', {
      method: 'POST',
      headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
      body: {
        email: ADMIN_EMAIL,
        password: ADMIN_PASSWORD,
        captchaToken: cap.json.data.selfHosted.challengeToken,
        captchaAnswer: cap.json.data.selfHosted._testAnswer,
      },
    })
    const step2 = await apiRequest(baseUrl, '/api/v1/auth/verify-otp', {
      method: 'POST',
      headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
      body: {
        challengeToken: step1.json.data.challengeToken,
        otp: step1.json.data._testOtp,
      },
    })
    assert.equal(step2.status, 200)
    const adminCookies = cookieHeaderFromSetCookies(step2.setCookies)

    // 3. Create 5 products sequentially (p1 oldest -> p5 newest)
    const createdIds = []
    for (let i = 1; i <= 5; i += 1) {
      const res = await apiRequest(baseUrl, '/api/v1/products', {
        method: 'POST',
        headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
        cookie: adminCookies,
        body: {
          name: `Atelier Piece ${i}`,
          category: i % 2 === 0 ? 'Men' : 'Women',
          type: 'Tailoring',
          price: 180 + i * 20,
          imageUrl: '/trama/blazer.webp',
          colors: ['Charcoal'],
          defaultStock: 4,
        },
      })
      assert.equal(res.status, 201)
      createdIds.push(res.json.data.product.id)
    }

    // 4. With > 4 products and no Admin pins, /products/featured automatically returns the LATEST 4 [p5, p4, p3, p2]
    const autoFeatured = await apiRequest(baseUrl, '/api/v1/products/featured', {
      headers: browserHeaders(guestDevice, { 'X-Forwarded-For': guestIp }),
    })
    assert.equal(autoFeatured.status, 200)
    assert.equal(autoFeatured.json.data.mode, 'auto')
    assert.equal(autoFeatured.json.data.pinnedCount, 0)
    assert.equal(autoFeatured.json.data.totalActive, 5)
    assert.deepEqual(
      autoFeatured.json.data.products.map((p) => p.id),
      [createdIds[4], createdIds[3], createdIds[2], createdIds[1]],
    )

    // 5. Selecting 5 products is strictly rejected (max 4 allowed)
    const tooMany = await apiRequest(baseUrl, '/api/v1/products/featured', {
      method: 'PUT',
      headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
      cookie: adminCookies,
      body: { productIds: createdIds },
    })
    assert.equal(tooMany.status, 400)

    // 6. Admin chooses exact 4 homepage products in custom order [p1, p3, p5, p2]
    const chosenFour = [createdIds[0], createdIds[2], createdIds[4], createdIds[1]]
    const curatedRes = await apiRequest(baseUrl, '/api/v1/products/featured', {
      method: 'PUT',
      headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
      cookie: adminCookies,
      body: { productIds: chosenFour },
    })
    assert.equal(curatedRes.status, 200)
    assert.equal(curatedRes.json.data.featured.mode, 'curated')
    assert.deepEqual(
      curatedRes.json.data.featured.products.map((p) => p.id),
      chosenFour,
    )
    assert.deepEqual(
      curatedRes.json.data.featured.products.map((p) => p.featuredOrder),
      [1, 2, 3, 4],
    )

    // 7. Deleting pinned product p1 compacts remaining 3 slots AND auto-fills slot 4 with p4!
    const delRes = await apiRequest(baseUrl, `/api/v1/products/${createdIds[0]}`, {
      method: 'DELETE',
      headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
      cookie: adminCookies,
    })
    assert.equal(delRes.status, 200)

    const afterDelete = await apiRequest(baseUrl, '/api/v1/products/featured', {
      headers: browserHeaders(guestDevice, { 'X-Forwarded-For': guestIp }),
    })
    assert.equal(afterDelete.status, 200)
    assert.equal(afterDelete.json.data.mode, 'hybrid')
    assert.equal(afterDelete.json.data.pinnedCount, 3)
    assert.deepEqual(
      afterDelete.json.data.products.map((p) => p.id),
      [createdIds[2], createdIds[4], createdIds[1], createdIds[3]],
    )
    assert.deepEqual(
      afterDelete.json.data.products.slice(0, 3).map((p) => p.featuredOrder),
      [1, 2, 3],
    )

    // 8. Admin resets homepage to automatic Latest-4 by passing []
    const resetRes = await apiRequest(baseUrl, '/api/v1/products/featured', {
      method: 'PUT',
      headers: browserHeaders(adminDevice, { 'X-Forwarded-For': adminIp }),
      cookie: adminCookies,
      body: { productIds: [] },
    })
    assert.equal(resetRes.status, 200)
    assert.equal(resetRes.json.data.featured.mode, 'auto')
    assert.deepEqual(
      resetRes.json.data.featured.products.map((p) => p.id),
      [createdIds[4], createdIds[3], createdIds[2], createdIds[1]],
    )
  })
})
