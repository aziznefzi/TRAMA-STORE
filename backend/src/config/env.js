import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import { z } from 'zod'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

const scryptHashRegex = /^scrypt\$\d+\$\d+\$\d+\$[0-9a-f]{32,}\$[0-9a-f]{64,}$/i

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    // Default to 0 so direct deployments cannot have X-Forwarded-For spoofed; set 1+ ONLY behind a locked-down reverse proxy
    TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(0),
    CORS_ORIGINS: z
      .string()
      .min(1)
      .transform((raw) =>
        raw
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      ),

    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required for PostgreSQL'),

    // Admin credentials live strictly in .env (hashed password only — NEVER plaintext)
    ADMIN_EMAIL: z.string().email('ADMIN_EMAIL must be a valid email address'),
    ADMIN_PASSWORD_HASH: z
      .string()
      .regex(
        scryptHashRegex,
        'ADMIN_PASSWORD_HASH must be generated via `npm run hash-password` (never store plaintext passwords in .env)',
      ),

    // Dedicated independent cryptographic secrets
    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
    JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
    DEVICE_HMAC_SECRET: z.string().min(32, 'DEVICE_HMAC_SECRET must be at least 32 characters'),
    CAPTCHA_HMAC_SECRET: z.string().min(32, 'CAPTCHA_HMAC_SECRET must be at least 32 characters'),
    OTP_HMAC_SECRET: z.string().min(32, 'OTP_HMAC_SECRET must be at least 32 characters'),

    JWT_ACCESS_TTL: z.string().default('15m'),
    JWT_REFRESH_TTL_DAYS: z.coerce.number().int().min(1).max(30).default(7),
    COOKIE_SECURE: z
      .string()
      .optional()
      .transform((v) => v === 'true'),

    // Layer 1 Captcha
    CAPTCHA_PROVIDER: z.enum(['self_hosted', 'turnstile', 'both']).default('self_hosted'),
    TURNSTILE_SITE_KEY: z.string().optional().default(''),
    TURNSTILE_SECRET_KEY: z.string().optional().default(''),
    TURNSTILE_HOSTNAMES: z
      .string()
      .optional()
      .default('')
      .transform((raw) =>
        raw
          .split(',')
          .map((h) => h.trim().toLowerCase())
          .filter(Boolean),
      ),

    // Resend email delivery
    RESEND_API_KEY: z.string().optional().default(''),
    RESEND_FROM_EMAIL: z
      .string()
      .min(3)
      .default('TRAMA Security <security@trama-atelier.com>'),

    // Optional Portfolio Demo Mode (strictly opt-in; default false):
    // Exposes the generated Step-2 2FA OTP on the login UI so portfolio reviewers can test the full 2FA flow without private Gmail access.
    PORTFOLIO_DEMO_OTP_PREVIEW: z
      .union([z.string(), z.boolean()])
      .optional()
      .transform((v) => v === true || v === 'true'),
  })
  .superRefine((data, ctx) => {
    const usesTurnstile =
      data.CAPTCHA_PROVIDER === 'turnstile' || data.CAPTCHA_PROVIDER === 'both'

    if (usesTurnstile) {
      if (!data.TURNSTILE_SECRET_KEY) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['TURNSTILE_SECRET_KEY'],
          message: 'TURNSTILE_SECRET_KEY is required when CAPTCHA_PROVIDER uses Turnstile',
        })
      }
      if (data.TURNSTILE_HOSTNAMES.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['TURNSTILE_HOSTNAMES'],
          message: 'TURNSTILE_HOSTNAMES must include at least one allowed hostname',
        })
      }
      if (
        data.NODE_ENV === 'production' &&
        data.TURNSTILE_HOSTNAMES.some((h) => h === 'localhost' || h === '127.0.0.1')
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['TURNSTILE_HOSTNAMES'],
          message: 'Production TURNSTILE_HOSTNAMES must NOT include localhost or 127.0.0.1',
        })
      }
    }

    if (data.NODE_ENV === 'production') {
      if (data.CAPTCHA_PROVIDER === 'self_hosted') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['CAPTCHA_PROVIDER'],
          message:
            'Production CAPTCHA_PROVIDER must be "turnstile" or "both" (do not rely on self_hosted alone in production)',
        })
      }
      if (!data.RESEND_API_KEY) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['RESEND_API_KEY'],
          message: 'RESEND_API_KEY is required in production for Admin 2FA OTP delivery',
        })
      }
      if (!data.COOKIE_SECURE) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['COOKIE_SECURE'],
          message: 'COOKIE_SECURE must be true in production (HTTPS required)',
        })
      }
    }

    // Ensure distinct secrets (defense-in-depth against cross-purpose signature replay)
    const secrets = [
      data.JWT_ACCESS_SECRET,
      data.JWT_REFRESH_SECRET,
      data.DEVICE_HMAC_SECRET,
      data.CAPTCHA_HMAC_SECRET,
      data.OTP_HMAC_SECRET,
    ]
    if (new Set(secrets).size !== secrets.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_ACCESS_SECRET'],
        message: 'All cryptographic secrets in .env must be unique and independent',
      })
    }
  })

export function loadEnv(source = process.env) {
  const parsed = envSchema.safeParse(source)
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('\n')
    throw new Error(`Invalid backend environment configuration:\n${details}`)
  }

  return Object.freeze({
    ...parsed.data,
    ADMIN_EMAIL_NORMALIZED: parsed.data.ADMIN_EMAIL.trim().toLowerCase(),
    IS_PROD: parsed.data.NODE_ENV === 'production',
    COOKIE_SECURE_EFFECTIVE:
      parsed.data.NODE_ENV === 'production' ? true : parsed.data.COOKIE_SECURE,
  })
}

let cachedEnv = null

export function getEnv() {
  if (!cachedEnv) {
    cachedEnv = loadEnv()
  }
  return cachedEnv
}
