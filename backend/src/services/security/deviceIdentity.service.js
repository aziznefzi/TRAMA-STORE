import { SECURITY_CONFIG } from '../../config/security.config.js'
import { hmacSha256 } from '../../utils/crypto.util.js'

const AUTOMATED_UA_PATTERN =
  /\b(curl|wget|python-requests|python-urllib|httpie|postmanruntime|insomnia|scrapy|go-http-client|java\/|okhttp|axios|node-fetch|undici|libwww-perl|nikto|sqlmap|masscan|headlesschrome|phantomjs)\b/i

/**
 * Owned by: trama-security
 *
 * Computes irreversible HMAC-SHA256 blind hashes for the stateless client Device ID
 * and independent server-side network fingerprint.
 * INVARIANT: Raw Device IDs and raw IPs are NEVER stored in PostgreSQL or logs.
 */
export function createDeviceIdentityService({ env }) {
  const adminAccountHash = hmacSha256(
    env.DEVICE_HMAC_SECRET,
    `acct:${env.ADMIN_EMAIL_NORMALIZED}`,
  )

  function hashDeviceId(rawDeviceId) {
    return hmacSha256(env.DEVICE_HMAC_SECRET, `dev:${rawDeviceId.toLowerCase()}`)
  }

  function hashNetwork(ip) {
    const normalized = String(ip || 'unknown').trim().toLowerCase()
    return hmacSha256(env.DEVICE_HMAC_SECRET, `net:${normalized}`)
  }

  function hashAccount(email) {
    return hmacSha256(env.DEVICE_HMAC_SECRET, `acct:${String(email || '').trim().toLowerCase()}`)
  }

  function extractContext(req) {
    const rawHeader = req.get(SECURITY_CONFIG.device.headerName)
    const rawDeviceId = typeof rawHeader === 'string' ? rawHeader.trim() : ''
    const hasValidDeviceId = SECURITY_CONFIG.device.pattern.test(rawDeviceId)

    const clientIp = req.ip || req.socket?.remoteAddress || 'unknown'
    const userAgent = String(req.get('user-agent') || '').slice(0, 300)
    const acceptLanguage = String(req.get('accept-language') || '')
    const secFetchMode = String(req.get('sec-fetch-mode') || '')
    const secFetchSite = String(req.get('sec-fetch-site') || '')
    const origin = String(req.get('origin') || '')

    const rawDwell = req.get(SECURITY_CONFIG.device.dwellHeaderName)
    const dwellMs =
      rawDwell !== undefined && rawDwell !== '' && Number.isFinite(Number(rawDwell))
        ? Math.max(0, Number(rawDwell))
        : null

    const isAutomatedUserAgent = !userAgent || AUTOMATED_UA_PATTERN.test(userAgent)
    const hasBrowserHeaders = Boolean(
      userAgent && !isAutomatedUserAgent && acceptLanguage && (origin || secFetchMode || secFetchSite),
    )

    return Object.freeze({
      hasValidDeviceId,
      deviceHash: hasValidDeviceId ? hashDeviceId(rawDeviceId) : null,
      networkHash: hashNetwork(clientIp),
      adminAccountHash,
      clientIp,
      dwellMs,
      userAgentSummary: userAgent.slice(0, 120) || 'unknown',
      browserIntegrity: Object.freeze({
        isAutomatedUserAgent,
        hasAcceptLanguage: Boolean(acceptLanguage),
        hasFetchMetadata: Boolean(secFetchMode || secFetchSite),
        hasOrigin: Boolean(origin),
        hasBrowserHeaders,
      }),
    })
  }

  return Object.freeze({
    adminAccountHash,
    hashDeviceId,
    hashNetwork,
    hashAccount,
    extractContext,
  })
}
