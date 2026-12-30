import { ValidationError } from '../utils/errors.util.js'

/**
 * Owned by: trama-security
 * Strict Zod request validator (strips/rejects unexpected fields to prevent mass assignment).
 */
export function validateRequest({
  body,
  query,
  params,
  genericErrorMessage = null,
  genericStatusCode = 400,
  genericErrorCode = 'VALIDATION_ERROR',
} = {}) {
  return function zodValidationMiddleware(req, _res, next) {
    try {
      const makeError = (fallbackMsg, issues) => {
        if (genericErrorMessage) {
          return new ValidationError(genericErrorMessage)
        }
        return new ValidationError(fallbackMsg, formatIssues(issues))
      }

      if (params) {
        const parsed = params.safeParse(req.params)
        if (!parsed.success) {
          const err = makeError('Invalid route parameters.', parsed.error.issues)
          if (genericErrorMessage) {
            err.statusCode = genericStatusCode
            err.code = genericErrorCode
          }
          return next(err)
        }
        req.params = parsed.data
      }

      if (query) {
        const parsed = query.safeParse(req.query)
        if (!parsed.success) {
          const err = makeError('Invalid query parameters.', parsed.error.issues)
          if (genericErrorMessage) {
            err.statusCode = genericStatusCode
            err.code = genericErrorCode
          }
          return next(err)
        }
        req.query = parsed.data
      }

      if (body) {
        const parsed = body.safeParse(req.body)
        if (!parsed.success) {
          const err = makeError('Invalid request body.', parsed.error.issues)
          if (genericErrorMessage) {
            err.statusCode = genericStatusCode
            err.code = genericErrorCode
          }
          return next(err)
        }
        req.body = parsed.data
      }

      return next()
    } catch (err) {
      return next(err)
    }
  }
}

function formatIssues(issues) {
  return issues.map((issue) => ({
    field: issue.path.join('.') || 'root',
    message: issue.message,
  }))
}
