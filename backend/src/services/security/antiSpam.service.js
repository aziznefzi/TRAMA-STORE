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
      bucket = {
        hits: [],
        authHits: [],
        checkoutHits: [],
        couponHits: [],
        reviewHits: [],
        deviceHashes: new Map(),
        lastSeen: now,
      }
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
    profile = null,
    isMutation = false,
    honeypotValue = '',
    now = Date.now(),
  }) {
    totalEvaluated += 1

    const effectiveProfile = profile || (isAuthRoute ? 'auth' : 'default')
    const signals = []
    let riskScore = 0

    const netBucket = getOrCreateBucket(networkBuckets, deviceContext.networkHash, now)
    pruneTimestamps(netBucket.hits, now - cfg.mediumWindowMs)
    pruneTimestamps(netBucket.authHits, now - cfg.mediumWindowMs)
    pruneTimestamps(netBucket.checkoutHits, now - cfg.mediumWindowMs)
    pruneTimestamps(netBucket.couponHits, now - cfg.mediumWindowMs)
    pruneTimestamps(netBucket.reviewHits, now - cfg.mediumWindowMs)
    netBucket.hits.push(now)
    if (effectiveProfile === 'auth') netBucket.authHits.push(now)
    if (effectiveProfile === 'checkout') netBucket.checkoutHits.push(now)
    if (effectiveProfile === 'coupon') netBucket.couponHits.push(now)
    if (effectiveProfile === 'review') netBucket.reviewHits.push(now)

    // Track distinct Device IDs originating from the same network (detects header-rotation spoofing!)
    if (deviceContext.deviceHash) {
      netBucket.deviceHashes.set(deviceContext.deviceHash, now)
      for (const [dHash, ts] of netBucket.deviceHashes.entries()) {
        if (now - ts > cfg.mediumWindowMs) netBucket.deviceHashes.delete(dHash)
      }
    }

    let devHits10s = 0
    let devAuth10s = 0
    let devCheckout10s = 0
    let devCoupon10s = 0
    let devReview10s = 0
    if (deviceContext.deviceHash) {
      const devBucket = getOrCreateBucket(deviceBuckets, deviceContext.deviceHash, now)
      pruneTimestamps(devBucket.hits, now - cfg.mediumWindowMs)
      pruneTimestamps(devBucket.authHits, now - cfg.mediumWindowMs)
      pruneTimestamps(devBucket.checkoutHits, now - cfg.mediumWindowMs)
      pruneTimestamps(devBucket.couponHits, now - cfg.mediumWindowMs)
      pruneTimestamps(devBucket.reviewHits, now - cfg.mediumWindowMs)
      devBucket.hits.push(now)
      if (effectiveProfile === 'auth') devBucket.authHits.push(now)
      if (effectiveProfile === 'checkout') devBucket.checkoutHits.push(now)
      if (effectiveProfile === 'coupon') devBucket.couponHits.push(now)
      if (effectiveProfile === 'review') devBucket.reviewHits.push(now)

      devHits10s = devBucket.hits.filter((t) => t >= now - cfg.shortWindowMs).length
      devAuth10s = devBucket.authHits.filter((t) => t >= now - cfg.shortWindowMs).length
      devCheckout10s = devBucket.checkoutHits.filter((t) => t >= now - cfg.shortWindowMs).length
      devCoupon10s = devBucket.couponHits.filter((t) => t >= now - cfg.shortWindowMs).length
      devReview10s = devBucket.reviewHits.filter((t) => t >= now - cfg.shortWindowMs).length
    }

    const netHits10s = netBucket.hits.filter((t) => t >= now - cfg.shortWindowMs).length
    const netHits60s = netBucket.hits.length
    const netAuth10s = netBucket.authHits.filter((t) => t >= now - cfg.shortWindowMs).length
    const netAuth60s = netBucket.authHits.length
    const netCheckout10s = netBucket.checkoutHits.filter((t) => t >= now - cfg.shortWindowMs).length
    const netCheckout60s = netBucket.checkoutHits.length
    const netCoupon10s = netBucket.couponHits.filter((t) => t >= now - cfg.shortWindowMs).length
    const netCoupon60s = netBucket.couponHits.length
    const netReview10s = netBucket.reviewHits.filter((t) => t >= now - cfg.shortWindowMs).length
    const netReview60s = netBucket.reviewHits.length

    // 1. Honeypot trap (invisible to humans; filled exclusively by bots/auto-fill scrapers)
    let hasMaliciousSignal = false
    if (typeof honeypotValue === 'string' && honeypotValue.trim().length > 0) {
      riskScore += 90
      hasMaliciousSignal = true
      signals.push('HONEYPOT_TRIGGERED')
    }

    // 2. Global DDoS burst & sustained flood detection (applies to every client, even spoofed browsers)
    if (netHits10s > cfg.ddosBurstPer10s || devHits10s > cfg.ddosBurstPer10s) {
      riskScore += 80
      hasMaliciousSignal = true
      signals.push(`DDOS_BURST_10S:${Math.max(netHits10s, devHits10s)}`)
    } else if (netHits60s > cfg.ddosSustainedPer60s) {
      riskScore += 80
      hasMaliciousSignal = true
      signals.push(`DDOS_SUSTAINED_60S:${netHits60s}`)
    }

    // 3. Route-profile specific attack vs human-retry discrimination
    if (effectiveProfile === 'auth') {
      const { isAutomatedUserAgent, hasAcceptLanguage, hasBrowserHeaders } =
        deviceContext.browserIntegrity

      // Device-ID rotation spray from a single IP (attacker trying to bypass device bans)
      const rotationThreshold = isMutation
        ? cfg.deviceRotationSprayMutationThreshold
        : cfg.deviceRotationSprayReadThreshold
      if (netBucket.deviceHashes.size >= rotationThreshold) {
        riskScore += 75
        hasMaliciousSignal = true
        signals.push(`DEVICE_ID_ROTATION_SPRAY:${netBucket.deviceHashes.size}`)
      }

      // Raw external script / missing browser metadata / missing deterministic Device ID
      if (isMutation && !deviceContext.hasValidDeviceId) {
        riskScore += 45
        hasMaliciousSignal = true
        signals.push('MISSING_OR_INVALID_DEVICE_ID')
      }

      if (isMutation && isAutomatedUserAgent) {
        riskScore += 45
        hasMaliciousSignal = true
        signals.push('AUTOMATED_CLIENT_SIGNATURE')
      } else if (isMutation && !hasAcceptLanguage) {
        riskScore += 20
        hasMaliciousSignal = true
        signals.push('MISSING_ACCEPT_LANGUAGE')
      }

      // Sub-human form dwell time:
      //   < 450ms -> impossible for a human (strong automation/script signal)
      //   450..899ms -> mild signal only (+15) so fast humans using password managers/OTP autofill are NOT banned
      if (isMutation && deviceContext.dwellMs !== null) {
        if (deviceContext.dwellMs < cfg.botInstantDwellMs) {
          riskScore += 35
          hasMaliciousSignal = true
          signals.push(`BOT_INSTANT_DWELL_MS:${deviceContext.dwellMs}`)
        } else if (deviceContext.dwellMs < cfg.minHumanFormDwellMs) {
          riskScore += 15
          signals.push(`FAST_FORM_DWELL_MS:${deviceContext.dwellMs}`)
        }
      }

      const isCleanHumanProfile =
        hasBrowserHeaders && deviceContext.hasValidDeviceId && !hasMaliciousSignal

      if (isCleanHumanProfile) {
        // Genuine browser human grace: accidental double-clicks or flaky Wi-Fi retries get
        // a polite 429 cooldown with ZERO ban up to humanAuthSoftMaxPer10s (14/10s or 35/60s).
        // Beyond that ceiling, even a real browser is running automated headless/scripted loops!
        if (netAuth10s > cfg.humanAuthSoftMaxPer10s || devAuth10s > cfg.humanAuthSoftMaxPer10s) {
          riskScore += 75
          signals.push(`HEADLESS_AUTH_FLOOD_10S:${Math.max(netAuth10s, devAuth10s)}`)
        } else if (netAuth60s > cfg.humanAuthSoftMaxPer60s) {
          riskScore += 75
          signals.push(`HEADLESS_AUTH_FLOOD_60S:${netAuth60s}`)
        } else if (
          netAuth10s > cfg.humanAuthSoftLimitPer10s ||
          devAuth10s > cfg.humanAuthSoftLimitPer10s
        ) {
          riskScore = Math.max(riskScore, 30)
          signals.push(`HUMAN_ACCIDENTAL_RETRY_BURST:${Math.max(netAuth10s, devAuth10s)}`)
        }
      } else {
        // Suspicious / automated / script client gets strict flood ceilings
        if (netAuth10s > cfg.authFloodPer10s || devAuth10s > cfg.authFloodPer10s) {
          riskScore += 75
          signals.push(`AUTH_FLOOD_10S:${Math.max(netAuth10s, devAuth10s)}`)
        } else if (netAuth60s > cfg.authFloodPer60s) {
          riskScore += 75
          signals.push(`AUTH_FLOOD_60S:${netAuth60s}`)
        }
      }
    } else if (effectiveProfile === 'checkout') {
      // Guest order creation protection: stops fake-order floods without harming genuine shoppers
      const { isAutomatedUserAgent, hasBrowserHeaders } = deviceContext.browserIntegrity
      if (isMutation && !deviceContext.hasValidDeviceId) {
        riskScore += 45
        hasMaliciousSignal = true
        signals.push('CHECKOUT_MISSING_DEVICE_ID')
      }
      if (isMutation && isAutomatedUserAgent) {
        riskScore += 45
        hasMaliciousSignal = true
        signals.push('CHECKOUT_AUTOMATED_CLIENT')
      }
      if (
        netCheckout10s > cfg.checkoutFloodPer10s ||
        devCheckout10s > cfg.checkoutFloodPer10s ||
        netCheckout60s > cfg.checkoutFloodPer60s
      ) {
        riskScore += 75
        signals.push(`CHECKOUT_FLOOD:${Math.max(netCheckout10s, devCheckout10s, netCheckout60s)}`)
      } else if (
        hasBrowserHeaders &&
        !hasMaliciousSignal &&
        netCheckout10s > cfg.checkoutSoftLimitPer10s
      ) {
        riskScore = Math.max(riskScore, 30)
        signals.push(`CHECKOUT_HUMAN_RETRY:${netCheckout10s}`)
      }
    } else if (effectiveProfile === 'coupon') {
      // Promo-code brute-force defense: allows 4 human tries/10s, bans brute-force loops
      const { isAutomatedUserAgent, hasBrowserHeaders } = deviceContext.browserIntegrity
      if (isMutation && isAutomatedUserAgent) {
        riskScore += 45
        hasMaliciousSignal = true
        signals.push('COUPON_AUTOMATED_CLIENT')
      }
      if (
        netCoupon10s > cfg.couponFloodPer10s ||
        devCoupon10s > cfg.couponFloodPer10s ||
        netCoupon60s > cfg.couponFloodPer60s
      ) {
        riskScore += 75
        signals.push(`COUPON_BRUTE_FORCE:${Math.max(netCoupon10s, devCoupon10s, netCoupon60s)}`)
      } else if (
        hasBrowserHeaders &&
        !hasMaliciousSignal &&
        netCoupon10s > cfg.couponSoftLimitPer10s
      ) {
        riskScore = Math.max(riskScore, 30)
        signals.push(`COUPON_HUMAN_RETRY:${netCoupon10s}`)
      }
    } else if (effectiveProfile === 'review') {
      // Guest review submission protection: stops review-spam bots while protecting genuine customers
      const { isAutomatedUserAgent, hasBrowserHeaders } = deviceContext.browserIntegrity
      if (isMutation && !deviceContext.hasValidDeviceId) {
        riskScore += 45
        hasMaliciousSignal = true
        signals.push('REVIEW_MISSING_DEVICE_ID')
      }
      if (isMutation && isAutomatedUserAgent) {
        riskScore += 45
        hasMaliciousSignal = true
        signals.push('REVIEW_AUTOMATED_CLIENT')
      }
      if (isMutation && deviceContext.dwellMs !== null && deviceContext.dwellMs < cfg.botInstantDwellMs) {
        riskScore += 35
        hasMaliciousSignal = true
        signals.push(`REVIEW_INSTANT_DWELL_MS:${deviceContext.dwellMs}`)
      }
      if (
        netReview10s > cfg.reviewFloodPer10s ||
        devReview10s > cfg.reviewFloodPer10s ||
        netReview60s > cfg.reviewFloodPer60s
      ) {
        riskScore += 75
        signals.push(`REVIEW_FLOOD:${Math.max(netReview10s, devReview10s, netReview60s)}`)
      } else if (
        hasBrowserHeaders &&
        !hasMaliciousSignal &&
        netReview10s > cfg.reviewSoftLimitPer10s
      ) {
        riskScore = Math.max(riskScore, 30)
        signals.push(`REVIEW_HUMAN_RETRY:${netReview10s}`)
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
