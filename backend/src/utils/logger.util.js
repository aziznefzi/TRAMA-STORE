const REDACTED_KEYS = new Set([
  'password',
  'admin_password_hash',
  'otp',
  'code',
  'token',
  'accesstoken',
  'refreshtoken',
  'challengetoken',
  'authorization',
  'cookie',
  'set-cookie',
  'x-device-id',
  'deviceid',
  'secret',
  'apikey',
])

const REDACTED_KEY_PATTERN = /(password|secret|token|cookie|apikey|api_key|authorization|deviceid|x-device-id)/i

function isSensitiveKey(key) {
  const lower = key.toLowerCase()
  // Allow explicit local development OTP preview key ONLY when NODE_ENV=development
  if (lower === 'otpcodeforlocaldevonly' && process.env.NODE_ENV === 'development') {
    return false
  }
  return REDACTED_KEYS.has(lower) || REDACTED_KEY_PATTERN.test(lower)
}

function sanitizeValue(value, depth = 0) {
  if (depth > 4) return '[TRUNCATED]'
  if (value === null || value === undefined) return value
  if (typeof value !== 'object') return value
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => sanitizeValue(item, depth + 1))

  const clean = {}
  for (const [key, val] of Object.entries(value)) {
    if (isSensitiveKey(key)) {
      clean[key] = '[REDACTED]'
    } else {
      clean[key] = sanitizeValue(val, depth + 1)
    }
  }
  return clean
}

function writeLog(level, message, meta = {}) {
  if (process.env.NODE_ENV === 'test' && level === 'info') return
  const payload = {
    ts: new Date().toISOString(),
    level,
    service: 'trama-backend',
    msg: message,
    ...sanitizeValue(meta),
  }
  const serialized = JSON.stringify(payload)
  if (level === 'error' || level === 'warn') {
    console.error(serialized)
  } else {
    console.log(serialized)
  }
}

export const logger = Object.freeze({
  info: (msg, meta) => writeLog('info', msg, meta),
  warn: (msg, meta) => writeLog('warn', msg, meta),
  error: (msg, meta) => writeLog('error', msg, meta),
})
