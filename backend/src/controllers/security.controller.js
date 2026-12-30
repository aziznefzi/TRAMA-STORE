import { AppError } from '../utils/errors.util.js'

/**
 * Owned by: trama-ban + trama-security
 * Admin-only security observability & ban management endpoints.
 */
export function createSecurityController({ banService, auditService, antiSpamService }) {
  async function listBans(req, res, next) {
    try {
      const bans = await banService.listBans({
        includeInactive: req.query.includeInactive,
      })
      return res.status(200).json({ ok: true, data: { bans } })
    } catch (err) {
      return next(err)
    }
  }

  async function revokeBan(req, res, next) {
    try {
      const revoked = await banService.revokeBan(req.params.id, req.body.reason, {
        requestId: req.requestId,
        deviceHash: req.deviceContext.deviceHash,
        networkHash: req.deviceContext.networkHash,
      })

      if (!revoked) {
        return next(new AppError('Ban record not found.', { statusCode: 404, code: 'NOT_FOUND' }))
      }

      return res.status(200).json({
        ok: true,
        data: {
          id: revoked.id,
          revokedAt: revoked.revokedAt,
          revokedReason: revoked.revokedReason,
        },
      })
    } catch (err) {
      return next(err)
    }
  }

  async function listAuditLogs(req, res, next) {
    try {
      const logs = await auditService.listRecent(req.query.limit)
      return res.status(200).json({ ok: true, data: { logs } })
    } catch (err) {
      return next(err)
    }
  }

  async function getTelemetry(_req, res) {
    return res.status(200).json({
      ok: true,
      data: {
        antiSpam: antiSpamService.getTelemetrySnapshot(),
      },
    })
  }

  return Object.freeze({
    listBans,
    revokeBan,
    listAuditLogs,
    getTelemetry,
  })
}
