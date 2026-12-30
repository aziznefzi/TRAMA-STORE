import crypto from 'node:crypto'
import cors from 'cors'
import helmet from 'helmet'
import { AuthError } from '../utils/errors.util.js'

/**
 * Owned by: trama-security
 * Applies strict security headers, Request-ID correlation, and fail-closed CORS allowlist.
 */
export function createSecurityHeadersMiddleware({ env }) {
  const allowedOrigins = new Set(env.CORS_ORIGINS)

  const requestIdMiddleware = (req, res, next) => {
    const requestId = crypto.randomUUID()
    req.requestId = requestId
    res.setHeader('X-Request-Id', requestId)
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Pragma', 'no-cache')
    next()
  }

  const helmetMiddleware = helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'none'"],
      },
    },
    hsts: env.IS_PROD
      ? { maxAge: 31536000, includeSubDomains: true, preload: true }
      : false,
    frameguard: { action: 'deny' },
    referrerPolicy: { policy: 'no-referrer' },
    crossOriginResourcePolicy: { policy: 'same-site' },
  })

  const corsMiddleware = cors({
    origin(origin, callback) {
      // Allow requests without Origin only for non-browser health checks; CSRF guard protects mutations
      if (!origin) return callback(null, true)
      if (allowedOrigins.has(origin)) return callback(null, true)
      return callback(new AuthError('Origin not allowed by security policy.', 'CORS_DENIED', 403))
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'X-Device-Id',
      'X-Client-Dwell-Ms',
      'X-Requested-With',
    ],
    exposedHeaders: ['X-Request-Id', 'Retry-After'],
    maxAge: 600,
  })

  return [requestIdMiddleware, helmetMiddleware, corsMiddleware]
}
