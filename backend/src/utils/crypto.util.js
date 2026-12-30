import crypto from 'node:crypto'
import { promisify } from 'node:util'

const scryptAsync = promisify(crypto.scrypt)

const SCRYPT_PARAMS = Object.freeze({
  N: 32768,
  r: 8,
  p: 1,
  keyLen: 64,
  maxmem: 64 * 1024 * 1024,
})

// Concurrency semaphore around memory-hard scrypt (~32MB RAM per call) to prevent OOM amplification DoS
const MAX_CONCURRENT_SCRYPT = 4
let activeScryptOps = 0
const scryptWaitQueue = []

function withScryptSlot(fn) {
  return new Promise((resolve, reject) => {
    const run = async () => {
      activeScryptOps += 1
      try {
        resolve(await fn())
      } catch (err) {
        reject(err)
      } finally {
        activeScryptOps -= 1
        const next = scryptWaitQueue.shift()
        if (next) next()
      }
    }

    if (activeScryptOps < MAX_CONCURRENT_SCRYPT) {
      run()
    } else {
      scryptWaitQueue.push(run)
    }
  })
}

/**
 * Generates a memory-hard scrypt password hash safe for `.env` storage.
 * Format: scrypt$<N>$<r>$<p>$<saltHex>$<derivedKeyHex>
 */
export async function hashPassword(plainPassword) {
  if (typeof plainPassword !== 'string' || plainPassword.length < 12) {
    throw new Error('Admin password must be a string of at least 12 characters')
  }
  const salt = crypto.randomBytes(32)
  const derived = await scryptAsync(plainPassword, salt, SCRYPT_PARAMS.keyLen, {
    N: SCRYPT_PARAMS.N,
    r: SCRYPT_PARAMS.r,
    p: SCRYPT_PARAMS.p,
    maxmem: SCRYPT_PARAMS.maxmem,
  })
  return `scrypt$${SCRYPT_PARAMS.N}$${SCRYPT_PARAMS.r}$${SCRYPT_PARAMS.p}$${salt.toString('hex')}$${derived.toString('hex')}`
}

/**
 * Verifies a plaintext password against a stored scrypt hash in constant time.
 */
export async function verifyPassword(plainPassword, storedHash) {
  if (typeof plainPassword !== 'string' || typeof storedHash !== 'string') {
    return false
  }
  const parts = storedHash.split('$')
  if (parts.length !== 6 || parts[0] !== 'scrypt') {
    return false
  }
  const N = Number(parts[1])
  const r = Number(parts[2])
  const p = Number(parts[3])
  const salt = Buffer.from(parts[4], 'hex')
  const expected = Buffer.from(parts[5], 'hex')

  if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p) || !salt.length || !expected.length) {
    return false
  }

  const derived = await withScryptSlot(() =>
    scryptAsync(plainPassword, salt, expected.length, {
      N,
      r,
      p,
      maxmem: Math.max(64 * 1024 * 1024, 256 * N * r),
    }),
  )

  if (derived.length !== expected.length) {
    return false
  }
  return crypto.timingSafeEqual(derived, expected)
}

/**
 * Constant-time UTF-8 string comparison (prevents timing side-channels on emails/tokens).
 */
export function constantTimeEqualString(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  const digestA = crypto.createHash('sha256').update(a, 'utf8').digest()
  const digestB = crypto.createHash('sha256').update(b, 'utf8').digest()
  return crypto.timingSafeEqual(digestA, digestB)
}

/**
 * Irreversible server-peppered HMAC-SHA256 blind hash.
 * Used for Device IDs, Network fingerprints, OTPs, and Refresh Tokens so raw values NEVER touch DB/logs.
 */
export function hmacSha256(secret, value) {
  return crypto.createHmac('sha256', secret).update(String(value), 'utf8').digest('hex')
}

export function timingSafeEqualHex(hexA, hexB) {
  if (typeof hexA !== 'string' || typeof hexB !== 'string') return false
  const bufA = Buffer.from(hexA, 'utf8')
  const bufB = Buffer.from(hexB, 'utf8')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

export function randomTokenHex(byteLength = 32) {
  return crypto.randomBytes(byteLength).toString('hex')
}

/**
 * Cryptographically secure numeric OTP (e.g. 6 digits: 000000–999999).
 */
export function generateSecureOtp(digits = 6) {
  const max = 10 ** digits
  return String(crypto.randomInt(0, max)).padStart(digits, '0')
}
