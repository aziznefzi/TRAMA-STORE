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
    escalationMinutes: [10, 20, 30], // index = strikeCount - 1; >= length => PERMANENT (DEVICE/NETWORK only)
    permanentStrikeThreshold: 4,
    // ACCOUNT scope is NEVER permanently banned (prevents unauthenticated Admin Self-DoS lockout).
    // Temporary ACCOUNT cooldowns cap at 30 minutes and only trigger on repeated wrong credentials.
    allowPermanentAccountBan: false,
    // Failed credential threshold before triggering a NORMAL temporary Account-only cooldown
    failedLoginNormalStrikeThreshold: 3,
    // Failed credential window (ms)
    failedLoginWindowMs: 15 * 60 * 1000,
    // Failed OTP brute-force threshold -> SEVERE Device + Network ban
    failedOtpSevereThreshold: 4,
    // Ban cache TTL (kept very short because Security > Performance — always re-verify DB quickly)
    cacheTtlMs: 5_000,
    maxCacheEntries: 10_000,
  },

  /**
   * Intelligent Anti-DDoS & Anti-Spam Risk Engine (trama-spam):
   * Distinguishes normal accidental human retries from automated bot/DDoS/tampering attacks.
   * Escalations ALWAYS target attacker DEVICE + NETWORK — NEVER lock the global Admin ACCOUNT.
   */
  antiSpam: {
    maxTrackedBuckets: 15_000, // Prevents RAM exhaustion (anti-memory-DoS)
    shortWindowMs: 10 * 1000, // 10-second burst window
    mediumWindowMs: 60 * 1000, // 1-minute sustained window
    authWindowMs: 5 * 60 * 1000, // 5-minute auth probe window

    // Human-grace soft throttle (allows full normal Captcha -> Login -> OTP -> Refresh flow cleanly;
    // gently throttles accidental rapid repeated clicks / flaky Wi-Fi retries without banning honest humans)
    humanAuthSoftLimitPer10s: 5,
    humanAuthSoftMaxPer10s: 14, // Clean human browser gets polite 429 up to 14 req/10s; >14 = headless automation
    humanAuthSoftMaxPer60s: 35,
    humanGlobalSoftLimitPer10s: 25,

    // Hard DDoS / automated flood burst thresholds (non-human / suspicious clients)
    ddosBurstPer10s: 45,
    ddosSustainedPer60s: 140,
    authFloodPer10s: 10,
    authFloodPer60s: 25,
    checkoutSoftLimitPer10s: 3,
    checkoutFloodPer10s: 6,
    checkoutFloodPer60s: 15,
    couponSoftLimitPer10s: 4,
    couponFloodPer10s: 8,
    couponFloodPer60s: 20,
    reviewSoftLimitPer10s: 2,
    reviewFloodPer10s: 5,
    reviewFloodPer60s: 10,

    // Distinct Device IDs from one IP in 60s indicating header-rotation spray
    deviceRotationSprayMutationThreshold: 4,
    deviceRotationSprayReadThreshold: 6,

    // Impossible robotic form submission speed (<450ms); 450-899ms is only a mild signal
    // so legitimate users with password managers / OTP autofill are NOT falsely banned
    botInstantDwellMs: 450,
    minHumanFormDwellMs: 900,

    // Composite risk score action boundaries
    risk: {
      softThrottleThreshold: 25, // Gentle 429 cooldown — NO ban for genuine human retries
      normalAccountBanThreshold: 55, // Moderate abuse -> temporary NETWORK/DEVICE strike (not permanent account lock)
      severeDeviceBanThreshold: 75, // Severe attack / tampering -> progressive DEVICE + NETWORK ban (10m->20m->30m->PERMANENT)
    },
  },
})
