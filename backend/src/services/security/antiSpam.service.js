import { SECURITY_CONFIG } from '../../config/security.config.js'

/**
 * Owned by: trama-spam
 *
 * Intelligent Anti-DDoS & Anti-Spam Risk Scoring Engine.
 *
 * Core Goal:
 *   Distinguish genuine human users (who might double-click or retry on slow Wi-Fi)
 *   from automated bots, DDoS floods, credential stuffers, and raw external scripts.
 *
 * Anti-Memory-DoS:
 *   All in-memory sliding-window buckets are strictly bounded (`maxTrackedBuckets`)
 *   with automatic pruning so an IP/header flood cannot exhaust Node.js RAM.
 */
export function createAntiSpamService() {
  const cfg = SECURITY_CONFIG.antiSpam

  // key -> { hits: number[], authHits: number[], deviceHashes: Map<string, number>, lastSeen: number }
  const networkBuckets = new Map()
  const deviceBuckets = new Map()

  let totalEvaluated = 0
  let totalSoftThrottled = 0
  let totalEscalatedNormal = 0
  let totalEscalatedSevere = 0

  function getOrCreateBucket(map, key, now) {
    let bucket = map.get(key)
    if (!bucket) {
      if (map.size >= cfg.maxTrackedBuckets) {
        // Evict oldest tracked bucket to cap memory strictly
        const oldestKey = map.keys().next().value
        if (oldestKey !== undefined) map.delete(oldestKey)
      }
      bucket = { hits: [], authHits: [], deviceHashes: new Map(), lastSeen: now }
      map.set(key, bucket)
    } else {
      // Refresh LRU position
      map.delete(key)
      map.set(key, bucket)
    }
    bucket.lastSeen = now
    return bucket
  }

  function pruneTimestamps(arr, cutoff) {
    let idx = 0
    while (idx < arr.length && arr[idx] < cutoff) idx += 1
    if (idx > 0) arr.splice(0, idx)
  }

  /**
   * Evaluates a request and returns:
   *   { decision: 'ALLOW' | 'SOFT_THROTTLE' | 'BAN_NORMAL' | 'BAN_SEVERE', riskScore, signals, retryAfterSeconds }
   */
  function evaluateRequest({
    deviceContext,
    isAuthRoute = false,
    isMutation = false,
    honeypotValue = '',
    now = Date.now(),
  }) {
    totalEvaluated += 1

    const signals = []
    let riskScore = 0

    const netBucket = getOrCreateBucket(networkBuckets, deviceContext.networkHash, now)
    pruneTimestamps(netBucket.hits, now - cfg.mediumWindowMs)
    pruneTimestamps(netBucket.authHits, now - cfg.mediumWindowMs)
    netBucket.hits.push(now)
    if (isAuthRoute) netBucket.authHits.push(now)

    // Track distinct Device IDs originating from the same network (detects header-rotation spoofing!)
    if (deviceContext.deviceHash) {
      netBucket.deviceHashes.set(deviceContext.deviceHash, now)
      for (const [dHash, ts] of netBucket.deviceHashes.entries()) {
        if (now - ts > cfg.mediumWindowMs) netBucket.deviceHashes.delete(dHash)
      }
    }

    let devHits10s = 0
    let devAuth10s = 0
    if (deviceContext.deviceHash) {
      const devBucket = getOrCreateBucket(deviceBuckets, deviceContext.deviceHash, now)
      pruneTimestamps(devBucket.hits, now - cfg.mediumWindowMs)
      pruneTimestamps(devBucket.authHits, now - cfg.mediumWindowMs)
      devBucket.hits.push(now)
      if (isAuthRoute) devBucket.authHits.push(now)

      devHits10s = devBucket.hits.filter((t) => t >= now - cfg.shortWindowMs).length
      devAuth10s = devBucket.authHits.filter((t) => t >= now - cfg.shortWindowMs).length
    }

    const netHits10s = netBucket.hits.filter((t) => t >= now - cfg.shortWindowMs).length
    const netHits60s = netBucket.hits.length
    const netAuth10s = netBucket.authHits.filter((t) => t >= now - cfg.shortWindowMs).length
    const netAuth60s = netBucket.authHits.length

    // 1. Honeypot trap (invisible to humans; filled exclusively by bots/auto-fill scrapers)
    if (typeof honeypotValue === 'string' && honeypotValue.trim().length > 0) {
      riskScore += 90
      signals.push('HONEYPOT_TRIGGERED')
    }

    // 2. Global DDoS burst & sustained flood detection
    if (netHits10s > cfg.ddosBurstPer10s || devHits10s > cfg.ddosBurstPer10s) {
      riskScore += 80
      signals.push(`DDOS_BURST_10S:${Math.max(netHits10s, devHits10s)}`)
    } else if (netHits60s > cfg.ddosSustainedPer60s) {
      riskScore += 80
      signals.push(`DDOS_SUSTAINED_60S:${netHits60s}`)
    }

    // 3. Auth-route specific attack vs human-retry discrimination
    if (isAuthRoute) {
      const { isAutomatedUserAgent, hasAcceptLanguage, hasBrowserHeaders } =
        deviceContext.browserIntegrity

      // Device-ID rotation spray from a single IP (attacker trying to bypass device bans)
      if (netBucket.deviceHashes.size >= 4) {
        riskScore += 75
        signals.push(`DEVICE_ID_ROTATION_SPRAY:${netBucket.deviceHashes.size}`)
      }

      // High-velocity auth flood
      if (netAuth10s > cfg.authFloodPer10s || devAuth10s > cfg.authFloodPer10s) {
        riskScore += 75
        signals.push(`AUTH_FLOOD_10S:${Math.max(netAuth10s, devAuth10s)}`)
      } else if (netAuth60s > cfg.authFloodPer60s) {
        riskScore += 75
        signals.push(`AUTH_FLOOD_60S:${netAuth60s}`)
      }

      // Raw external script / missing browser metadata / missing deterministic Device ID
      if (isMutation && !deviceContext.hasValidDeviceId) {
        riskScore += 40
        signals.push('MISSING_OR_INVALID_DEVICE_ID')
      }

      if (isMutation && isAutomatedUserAgent) {
        riskScore += 40
        signals.push('AUTOMATED_CLIENT_SIGNATURE')
      } else if (isMutation && !hasAcceptLanguage) {
        riskScore += 20
        signals.push('MISSING_ACCEPT_LANGUAGE')
      }

      // Sub-human form dwell time (e.g., scripted submit in < 900ms after page load)
      if (
        isMutation &&
        deviceContext.dwellMs !== null &&
        deviceContext.dwellMs < cfg.minHumanFormDwellMs
      ) {
        riskScore += 35
        signals.push(`SUBHUMAN_DWELL_MS:${deviceContext.dwellMs}`)
      }

      // Human grace band: legitimate browser user who accidentally double-clicked / retried
      // Keeps riskScore in soft-throttle range (30) instead of device-banning an honest human!
      if (
        hasBrowserHeaders &&
        deviceContext.hasValidDeviceId &&
        riskScore === 0 &&
        netAuth10s > cfg.humanAuthSoftLimitPer10s &&
        netAuth10s <= cfg.authFloodPer10s
      ) {
        riskScore += 30
        signals.push(`HUMAN_ACCIDENTAL_RETRY_BURST:${netAuth10s}`)
      }
    } else if (netHits10s > cfg.humanGlobalSoftLimitPer10s && riskScore === 0) {
      riskScore += 30
      signals.push(`GLOBAL_SOFT_BURST:${netHits10s}`)
    }

    // Determine final intelligent action
    if (riskScore >= cfg.risk.severeDeviceBanThreshold) {
      totalEscalatedSevere += 1
      return {
        decision: 'BAN_SEVERE',
        riskScore,
        signals,
        retryAfterSeconds: null,
      }
    }

    if (riskScore >= cfg.risk.normalAccountBanThreshold) {
      totalEscalatedNormal += 1
      return {
        decision: 'BAN_NORMAL',
        riskScore,
        signals,
        retryAfterSeconds: null,
      }
    }

    if (riskScore >= cfg.risk.softThrottleThreshold) {
      totalSoftThrottled += 1
      return {
        decision: 'SOFT_THROTTLE',
        riskScore,
        signals,
        retryAfterSeconds: 12,
      }
    }

    return {
      decision: 'ALLOW',
      riskScore,
      signals,
      retryAfterSeconds: null,
    }
  }

  function getTelemetrySnapshot() {
    return {
      trackedNetworks: networkBuckets.size,
      trackedDevices: deviceBuckets.size,
      totalEvaluated,
      totalSoftThrottled,
      totalEscalatedNormal,
      totalEscalatedSevere,
    }
  }

  function resetForTests() {
    networkBuckets.clear()
    deviceBuckets.clear()
    totalEvaluated = 0
    totalSoftThrottled = 0
    totalEscalatedNormal = 0
    totalEscalatedSevere = 0
  }

  return Object.freeze({
    evaluateRequest,
    getTelemetrySnapshot,
    resetForTests,
  })
}
