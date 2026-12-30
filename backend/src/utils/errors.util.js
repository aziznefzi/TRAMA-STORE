export class AppError extends Error {
  constructor(message, { statusCode = 500, code = 'INTERNAL_ERROR', details = undefined } = {}) {
    super(message)
    this.name = this.constructor.name
    this.statusCode = statusCode
    this.code = code
    this.details = details
    this.isOperational = true
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Invalid request payload', details = undefined) {
    super(message, { statusCode: 400, code: 'VALIDATION_ERROR', details })
  }
}

export class AuthError extends AppError {
  constructor(message = 'Authentication failed', code = 'AUTH_FAILED', statusCode = 401) {
    super(message, { statusCode, code })
  }
}

export class CaptchaError extends AppError {
  constructor(message = 'Security verification failed. Please complete the captcha again.') {
    super(message, { statusCode: 403, code: 'CAPTCHA_FAILED' })
  }
}

export class SpamThrottleError extends AppError {
  constructor(message = 'Too many requests. Please wait a moment before trying again.', retryAfterSeconds = 15) {
    super(message, {
      statusCode: 429,
      code: 'RATE_LIMITED',
      details: { retryAfterSeconds },
    })
    this.retryAfterSeconds = retryAfterSeconds
  }
}

export class BanError extends AppError {
  constructor({
    message = 'Access has been restricted due to repeated security violations.',
    scope = 'ACCOUNT',
    strikeCount = 1,
    isPermanent = false,
    expiresAt = null,
    retryAfterSeconds = null,
  } = {}) {
    super(message, {
      statusCode: 403,
      code: isPermanent ? 'PERMANENT_BAN' : 'TEMPORARY_BAN',
      details: {
        scope,
        strikeCount,
        isPermanent,
        expiresAt,
        retryAfterSeconds,
      },
    })
    this.retryAfterSeconds = retryAfterSeconds
  }
}

export class SecurityUnavailableError extends AppError {
  constructor(message = 'Security verification is temporarily unavailable. Access denied.') {
    super(message, { statusCode: 503, code: 'SECURITY_FAIL_CLOSED' })
  }
}
