/**
 * Centralized Security Policy for TRAMA Backend (Security > Performance).
 *
 * Owned jointly by:
 *   - trama-security (headers, body limits, device ID format)
 *   - trama-auth     (OTP TTL, attempts, session cookies)
 *   - trama-spam     (intelligent risk scoring, human grace vs bot flood thresholds)
 *   - trama-ban      (progressive escalation: 10m -> 20m -> 30m -> Permanent)
 */
export const SECURITY_CONFIG = Object.freeze({
  cookies: {
    accessName: 'trama_admin_access',
    refreshName: 'trama_admin_refresh',
    csrfHeaderName: 'x-requested-with',
    csrfHeaderExpected: 'TRAMA-Studio',
  },

  device: {
    headerName: 'x-device-id',
    dwellHeaderName: 'x-client-dwell-ms',
    // Deterministic SHA-256 hex (64 chars) or structured fingerprint (32-128 safe chars)
    pattern: /^[a-f0-9]{64}$/i,
  },

  captcha: {
    expectedAction: 'admin_login',
    selfHostedTtlMs: 3 * 60 * 1000, // 3 minutes
    minHumanSolveMs: 1_000, // Submitting a Captcha in <1s is a strong bot signal
    maxTrackedNonces: 20_000,
    turnstileTimeoutMs: 10_000,
  },

  otp: {
    digits: 6,
    ttlMs: 5 * 60 * 1000, // 5 minutes
    maxAttempts: 4,
    maxResends: 2,
    resendCooldownMs: 45 * 1000, // 45s between resends
  },

  /**
   * Progressive Ban Escalation Schedule (trama-ban):
   *   Strike 1 -> 10 minutes
   *   Strike 2 -> 20 minutes
   *   Strike 3 -> 30 minutes
   *   Strike 4+ -> PERMANENT
   */
  ban: {
    escalationMinutes: [10, 20, 30], // index = strikeCount - 1; >= length => PERMANENT
    permanentStrikeThreshold: 4,
    // Failed credential threshold before triggering a NORMAL Account-only progressive strike
    failedLoginNormalStrikeThreshold: 3,
    // Failed credential window (ms)
    failedLoginWindowMs: 15 * 60 * 1000,
    // Failed OTP brute-force threshold -> SEVERE Device + Network + Account ban
    failedOtpSevereThreshold: 4,
    // Ban cache TTL (kept very short because Security > Performance — always re-verify DB quickly)
    cacheTtlMs: 5_000,
    maxCacheEntries: 10_000,
  },

  /**
   * Intelligent Anti-DDoS & Anti-Spam Risk Engine (trama-spam):
   * Distinguishes normal accidental human retries from automated bot/DDoS/external script attacks.
   */
  antiSpam: {
    maxTrackedBuckets: 15_000, // Prevents RAM exhaustion (anti-memory-DoS)
    shortWindowMs: 10 * 1000, // 10-second burst window
    mediumWindowMs: 60 * 1000, // 1-minute sustained window
    authWindowMs: 5 * 60 * 1000, // 5-minute auth probe window

    // Human-grace soft throttle (allows full normal Captcha -> Login -> OTP -> Refresh flow cleanly;
    // gently throttles accidental rapid repeated clicks without banning honest users)
    humanAuthSoftLimitPer10s: 5,
    humanGlobalSoftLimitPer10s: 20,

    // Hard DDoS / flood burst thresholds
    ddosBurstPer10s: 30,
    ddosSustainedPer60s: 90,
    authFloodPer10s: 10,
    authFloodPer60s: 25,

    // Dwell time below this on login form strongly indicates non-human automation
    minHumanFormDwellMs: 900,

    // Composite risk score action boundaries
    risk: {
      softThrottleThreshold: 25, // Gentle 429 cooldown — NO ban for genuine human retries
      normalAccountBanThreshold: 55, // Normal progressive Account ban
      severeDeviceBanThreshold: 75, // Severe progressive Device + Network + Account ban
    },
  },
})
