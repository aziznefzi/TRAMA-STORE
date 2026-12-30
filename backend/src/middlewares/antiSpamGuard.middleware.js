import { SpamThrottleError } from '../utils/errors.util.js'

const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

/**
 * Owned by: trama-spam (coordinating directly with trama-ban)
 *
 * Intelligent Anti-DDoS & Anti-Spam Middleware:
 *   - ALLOW         -> proceeds
 *   - SOFT_THROTTLE -> 429 gentle cooldown for honest humans who accidentally double-clicked/retried
 *   - BAN_NORMAL    -> escalates to BanService with NORMAL (Account-only) progressive strike
 *   - BAN_SEVERE    -> escalates to BanService with SEVERE (Device + Network + Account) progressive strike
 */
export function createAntiSpamGuard({ antiSpamService, banService, auditService }) {
  return function antiSpamGuard({ isAuthRoute = false, profile = null } = {}) {
    return async function evaluateSpamMiddleware(req, _res, next) {
      try {
        const ctx = req.deviceContext
        const isMutation = MUTATION_METHODS.has(req.method)
        const honeypotValue =
          req.body && typeof req.body === 'object' ? String(req.body.website ?? '') : ''

        const verdict = antiSpamService.evaluateRequest({
          deviceContext: ctx,
          isAuthRoute,
          profile,
          isMutation,
          honeypotValue,
        })

        req.spamAssessment = verdict

        if (verdict.decision === 'ALLOW') {
          return next()
        }

        if (verdict.decision === 'SOFT_THROTTLE') {
          await auditService.record({
            eventType: 'SPAM_SOFT_THROTTLE',
            severity: 'INFO',
            deviceHash: ctx.deviceHash,
            networkHash: ctx.networkHash,
            requestId: req.requestId,
            metadata: {
              riskScore: verdict.riskScore,
              signals: verdict.signals,
              path: req.originalUrl,
            },
          })
          return next(
            new SpamThrottleError(
              'You are sending requests too quickly. Please pause for a few seconds and try again.',
              verdict.retryAfterSeconds,
            ),
          )
        }

        const isSevere = verdict.decision === 'BAN_SEVERE'
        // NEVER pass accountHash from antiSpamGuard — attacks/spam ban ONLY the attacker's DEVICE + NETWORK!
        const ban = await banService.recordViolation({
          severity: isSevere ? 'SEVERE' : 'NORMAL',
          reason: isSevere
            ? `Automated spam/DDoS or malicious request detected (${verdict.signals.join(', ')})`
            : `Suspicious request activity detected (${verdict.signals.join(', ')})`,
          deviceHash: ctx.deviceHash,
          networkHash: ctx.networkHash,
          accountHash: null,
          signals: verdict.signals,
          requestId: req.requestId,
        })

        return next(banService.buildBanError(ban))
      } catch (err) {
        return next(err)
      }
    }
  }
}
