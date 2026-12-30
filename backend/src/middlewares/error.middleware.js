import { AppError } from '../utils/errors.util.js'
import { logger } from '../utils/logger.util.js'

/**
 * Owned by: trama-security
 * Safe centralized error handler — NEVER exposes stack traces, DB internals, or secrets.
 */
export function createErrorHandler({ env }) {
  return function errorMiddleware(err, req, res, _next) {
    // Handle malformed JSON syntax errors cleanly
    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({
        ok: false,
        error: {
          code: 'MALFORMED_JSON',
          message: 'Request body must be valid JSON.',
          requestId: req.requestId,
        },
      })
    }

    if (err?.type === 'entity.too.large') {
      return res.status(413).json({
        ok: false,
        error: {
          code: 'PAYLOAD_TOO_LARGE',
          message: 'Request payload exceeds security size limit.',
          requestId: req.requestId,
        },
      })
    }

    if (err instanceof AppError) {
      if (err.retryAfterSeconds) {
        res.setHeader('Retry-After', String(err.retryAfterSeconds))
      }

      return res.status(err.statusCode).json({
        ok: false,
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
          requestId: req.requestId,
        },
      })
    }

    logger.error('Unhandled server error', {
      requestId: req.requestId,
      name: err?.name,
      message: err?.message,
      ...(env.IS_PROD ? {} : { stack: err?.stack }),
    })

    return res.status(500).json({
      ok: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred.',
        requestId: req.requestId,
      },
    })
  }
}
