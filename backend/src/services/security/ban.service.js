import { SECURITY_CONFIG } from '../../config/security.config.js'
import { BanError, SecurityUnavailableError } from '../../utils/errors.util.js'

const TARGET_PRIORITY = { DEVICE: 3, NETWORK: 2, ACCOUNT: 1 }

/**
 * Owned by: trama-ban
 *
 * Intelligent Progressive Dual-Scope Ban Engine:
 *   - DEVICE / NETWORK (attackers, spammers, tamperers):
 *       Strike 1 -> 10 minutes
 *       Strike 2 -> 20 minutes
 *       Strike 3 -> 30 minutes
 *       Strike 4+ -> PERMANENT
 *   - ACCOUNT (temporary credential-guessing cooldown ONLY):
 *       Strike 1 -> 10 minutes
 *       Strike 2 -> 20 minutes
 *       Strike 3+ -> 30 minutes (NEVER PERMANENT — prevents unauthenticated Admin Self-DoS lockout!)
 *
 * Dual Scope:
 *   - NORMAL severity -> ACCOUNT temporary cooldown only (+ security alert email to Admin).
 *   - SEVERE severity -> DEVICE (hashed) + NETWORK (hashed) ban ONLY (never locks global Admin ACCOUNT).
 *
 * PRIVACY INVARIANT: Only irreversible HMAC-SHA256 hashes are stored in PostgreSQL `security_bans`.
 * SECURITY INVARIANT: Fails CLOSED on database lookup errors.
 */
export function createBanService({ db, auditService, mailerService, env }) {
  const {
    escalationMinutes,
    permanentStrikeThreshold,
    allowPermanentAccountBan,
    cacheTtlMs,
    maxCacheEntries,
  } = SECURITY_CONFIG.ban

  // Short-TTL cache for active bans only (invalidated immediately on write/revoke)
  const activeBanCache = new Map()

  function cacheSet(key, value) {
    if (activeBanCache.size >= maxCacheEntries) {
      const oldestKey = activeBanCache.keys().next().value
      if (oldestKey !== undefined) activeBanCache.delete(oldestKey)
    }
    activeBanCache.set(key, { value, expiresAt: Date.now() + cacheTtlMs })
  }

  function cacheGet(key) {
    const entry = activeBanCache.get(key)
    if (!entry) return undefined
    if (Date.now() > entry.expiresAt) {
      activeBanCache.delete(key)
      return undefined
    }
    return entry.value
  }

  function invalidateCacheForTargets(targets) {
    for (const { targetType, targetHash } of targets) {
      activeBanCache.delete(`${targetType}:${targetHash}`)
    }
  }

  function computeEscalation(nextStrike, targetType = 'DEVICE') {
    const canBePermanent = targetType !== 'ACCOUNT' || allowPermanentAccountBan
    if (canBePermanent && nextStrike >= permanentStrikeThreshold) {
      return { isPermanent: true, expiresAt: null, durationMinutes: null }
    }
    const idx = Math.min(Math.max(0, nextStrike - 1), escalationMinutes.length - 1)
    const durationMinutes = escalationMinutes[idx]
    return {
      isPermanent: false,
      expiresAt: new Date(Date.now() + durationMinutes * 60 * 1000),
      durationMinutes,
    }
  }

  function isRecordCurrentlyActive(record, now = new Date()) {
    if (!record || record.revokedAt) return false
    if (record.isPermanent) return true
    return Boolean(record.expiresAt && new Date(record.expiresAt) > now)
  }

  function toBanDetails(record) {
    const nowMs = Date.now()
    const retryAfterSeconds = record.isPermanent
      ? null
      : Math.max(1, Math.ceil((new Date(record.expiresAt).getTime() - nowMs) / 1000))

    return {
      id: record.id,
      scope: record.targetType,
      severity: record.severity,
      strikeCount: record.strikeCount,
      isPermanent: record.isPermanent,
      expiresAt: record.expiresAt ? new Date(record.expiresAt).toISOString() : null,
      retryAfterSeconds,
      reason: record.reason,
    }
  }

  /**
   * Checks whether ANY of the caller's identifiers (DEVICE, NETWORK, ACCOUNT) are actively banned.
   * FAIL-CLOSED: Throws SecurityUnavailableError if PostgreSQL fails.
   */
  async function checkActiveBan({ deviceHash, networkHash, accountHash }) {
    const clauses = []
    if (deviceHash) clauses.push({ targetType: 'DEVICE', targetHash: deviceHash })
    if (networkHash) clauses.push({ targetType: 'NETWORK', targetHash: networkHash })
    if (accountHash) clauses.push({ targetType: 'ACCOUNT', targetHash: accountHash })

    if (!clauses.length) return null

    // Fast path: check short-TTL cache for known active bans first
    for (const c of clauses) {
      const cached = cacheGet(`${c.targetType}:${c.targetHash}`)
      if (cached && isRecordCurrentlyActive(cached)) {
        return toBanDetails(cached)
      }
    }

    try {
      const now = new Date()
      const matches = await db.securityBan.findMany({
        where: {
          revokedAt: null,
          OR: clauses.map((c) => ({
            targetType: c.targetType,
            targetHash: c.targetHash,
          })),
        },
      })

      const active = matches.filter((m) => isRecordCurrentlyActive(m, now))
      if (!active.length) return null

      // Sort: Permanent bans first, then DEVICE > NETWORK > ACCOUNT, then highest strike
      active.sort((a, b) => {
        if (a.isPermanent !== b.isPermanent) return a.isPermanent ? -1 : 1
        const prioDiff = (TARGET_PRIORITY[b.targetType] ?? 0) - (TARGET_PRIORITY[a.targetType] ?? 0)
        if (prioDiff !== 0) return prioDiff
        return b.strikeCount - a.strikeCount
      })

      for (const ban of active) {
        cacheSet(`${ban.targetType}:${ban.targetHash}`, ban)
      }

      return toBanDetails(active[0])
    } catch {
      throw new SecurityUnavailableError(
        'Security ban verification unavailable. Request denied for safety.',
      )
    }
  }

  async function upsertProgressiveBan({
    targetType,
    targetHash,
    normalizedSeverity,
    reason,
    signals,
  }) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const existing = await db.securityBan.findUnique({
        where: {
          targetType_targetHash: { targetType, targetHash },
        },
      })

      // If already permanently banned and not revoked, preserve permanence (DEVICE/NETWORK only)
      if (existing && existing.isPermanent && !existing.revokedAt) {
        return existing
      }

      const baseStrike = existing && !existing.revokedAt ? existing.strikeCount : 0
      const nextStrike = baseStrike + 1
      const { isPermanent, expiresAt } = computeEscalation(nextStrike, targetType)

      if (existing) {
        return db.securityBan.update({
          where: { id: existing.id },
          data: {
            strikeCount: nextStrike,
            severity:
              existing.severity === 'SEVERE' || normalizedSeverity === 'SEVERE'
                ? 'SEVERE'
                : 'NORMAL',
            reason,
            isPermanent,
            expiresAt,
            revokedAt: null,
            revokedReason: null,
            lastSignals: signals ?? undefined,
          },
        })
      }

      try {
        return await db.securityBan.create({
          data: {
            targetType,
            targetHash,
            strikeCount: nextStrike,
            severity: normalizedSeverity,
            reason,
            isPermanent,
            expiresAt,
            lastSignals: signals ?? undefined,
          },
        })
      } catch (err) {
        // Handle concurrent create race on unique [targetType, targetHash]
        if (err?.code === 'P2002' && attempt === 0) {
          continue
        }
        throw err
      }
    }
    throw new Error('Failed to upsert progressive ban')
  }

  /**
   * Escalates a security violation according to TRAMA's progressive dual-scope policy.
   *   - NORMAL -> temporary ACCOUNT cooldown (never permanent; protects against Admin Self-DoS)
   *   - SEVERE -> progressive DEVICE + NETWORK ban (10m -> 20m -> 30m -> PERMANENT on attacker only!)
   */
  async function recordViolation({
    severity = 'NORMAL',
    reason,
    deviceHash = null,
    networkHash = null,
    accountHash = null,
    signals = null,
    requestId = null,
  }) {
    const normalizedSeverity = severity === 'SEVERE' ? 'SEVERE' : 'NORMAL'
    const targets = []

    if (normalizedSeverity === 'SEVERE') {
      // Strictly ban the attacker's DEVICE + NETWORK — NEVER permanently lock the global Admin ACCOUNT!
      if (deviceHash) targets.push({ targetType: 'DEVICE', targetHash: deviceHash })
      if (networkHash) targets.push({ targetType: 'NETWORK', targetHash: networkHash })
    } else {
      if (accountHash) {
        targets.push({ targetType: 'ACCOUNT', targetHash: accountHash })
      } else {
        if (deviceHash) targets.push({ targetType: 'DEVICE', targetHash: deviceHash })
        if (networkHash) targets.push({ targetType: 'NETWORK', targetHash: networkHash })
      }
    }

    if (!targets.length) {
      throw new BanError({
        message: 'Access restricted due to security policy violation.',
        scope: 'NETWORK',
        strikeCount: 1,
      })
    }

    const updatedRecords = []

    try {
      for (const { targetType, targetHash } of targets) {
        const saved = await upsertProgressiveBan({
          targetType,
          targetHash,
          normalizedSeverity,
          reason,
          signals,
        })
        updatedRecords.push(saved)
      }
    } catch {
      throw new SecurityUnavailableError(
        'Failed to enforce security ban state. Access denied.',
      )
    }

    invalidateCacheForTargets(targets)
    for (const rec of updatedRecords) {
      cacheSet(`${rec.targetType}:${rec.targetHash}`, rec)
    }

    const primary = updatedRecords[0]
    const details = toBanDetails(primary)

    await auditService.record({
      eventType: primary.isPermanent ? 'BAN_PERMANENT_ISSUED' : 'BAN_PROGRESSIVE_ISSUED',
      severity: primary.isPermanent || normalizedSeverity === 'SEVERE' ? 'CRITICAL' : 'HIGH',
      deviceHash,
      networkHash,
      requestId,
      metadata: {
        scopes: targets.map((t) => t.targetType),
        strikeCount: primary.strikeCount,
        isPermanent: primary.isPermanent,
        expiresAt: details.expiresAt,
        reason,
        signals,
      },
    })

    // Alert Admin asynchronously via Resend (never blocks security enforcement)
    if (mailerService) {
      mailerService
        .sendSecurityAlertEmail({
          to: env.ADMIN_EMAIL,
          title: primary.isPermanent
            ? 'Permanent Security Ban Triggered'
            : `Progressive Security Ban (Strike ${primary.strikeCount})`,
          reason,
          scope: targets.map((t) => t.targetType).join(' + '),
          strikeCount: primary.strikeCount,
          isPermanent: primary.isPermanent,
          expiresAt: details.expiresAt,
        })
        .catch(() => {})
    }

    return details
  }

  async function listBans({ includeInactive = false } = {}) {
    const records = await db.securityBan.findMany({
      orderBy: { updatedAt: 'desc' },
      take: 100,
    })
    const now = new Date()
    const filtered = includeInactive
      ? records
      : records.filter((r) => isRecordCurrentlyActive(r, now))

    return filtered.map((r) => ({
      id: r.id,
      targetType: r.targetType,
      targetHashPreview: `${r.targetHash.slice(0, 12)}…`,
      strikeCount: r.strikeCount,
      severity: r.severity,
      reason: r.reason,
      isPermanent: r.isPermanent,
      active: isRecordCurrentlyActive(r, now),
      expiresAt: r.expiresAt,
      revokedAt: r.revokedAt,
      revokedReason: r.revokedReason,
      updatedAt: r.updatedAt,
    }))
  }

  async function revokeBan(id, revokedReason, { requestId, deviceHash, networkHash } = {}) {
    const existing = await db.securityBan.findUnique({ where: { id } })
    if (!existing) return null

    const updated = await db.securityBan.update({
      where: { id },
      data: {
        strikeCount: 0,
        isPermanent: false,
        expiresAt: null,
        revokedAt: new Date(),
        revokedReason: revokedReason || 'Revoked by Studio Admin',
      },
    })

    activeBanCache.delete(`${existing.targetType}:${existing.targetHash}`)

    await auditService.record({
      eventType: 'BAN_REVOKED_BY_ADMIN',
      severity: 'WARN',
      deviceHash,
      networkHash,
      requestId,
      metadata: {
        banId: id,
        targetType: existing.targetType,
        revokedReason: updated.revokedReason,
      },
    })

    return updated
  }

  function buildBanError(banDetails) {
    const message = banDetails.isPermanent
      ? 'This device or account has been permanently restricted due to repeated security violations.'
      : `Access temporarily restricted (Strike ${banDetails.strikeCount}). Try again after the cooldown window expires.`

    return new BanError({
      message,
      scope: banDetails.scope,
      strikeCount: banDetails.strikeCount,
      isPermanent: banDetails.isPermanent,
      expiresAt: banDetails.expiresAt,
      retryAfterSeconds: banDetails.retryAfterSeconds,
    })
  }

  return Object.freeze({
    checkActiveBan,
    recordViolation,
    listBans,
    revokeBan,
    buildBanError,
  })
}
