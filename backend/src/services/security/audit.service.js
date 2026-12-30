import { logger } from '../../utils/logger.util.js'

/**
 * Owned by: trama-security
 * Immutable security audit event logger backed by PostgreSQL `security_audit_logs`.
 */
export function createAuditService({ db }) {
  async function record({
    eventType,
    severity = 'INFO',
    deviceHash = null,
    networkHash = null,
    requestId = null,
    metadata = null,
  }) {
    logger.info(`audit:${eventType}`, { severity, requestId, deviceHash: deviceHash?.slice(0, 12), metadata })
    try {
      await db.securityAuditLog.create({
        data: {
          eventType,
          severity,
          deviceHash,
          networkHash,
          requestId,
          metadata: metadata ?? undefined,
        },
      })
    } catch (err) {
      logger.error('Failed to persist security audit log', {
        eventType,
        requestId,
        error: err.message,
      })
    }
  }

  async function listRecent(limit = 50) {
    return db.securityAuditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(1, limit), 200),
    })
  }

  return Object.freeze({ record, listRecent })
}
