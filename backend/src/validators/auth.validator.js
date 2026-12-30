import { z } from 'zod'

export const loginBodySchema = z
  .object({
    email: z.string().trim().email('Please provide a valid email address').max(254),
    password: z.string().min(1, 'Password is required').max(256),
    // Layer 1 Captcha fields (validated in captchaGuard according to CAPTCHA_PROVIDER)
    captchaToken: z.string().max(4096).optional().default(''),
    captchaAnswer: z.string().max(32).optional().default(''),
    turnstileToken: z.string().max(2048).optional().default(''),
    // Hidden Honeypot field (invisible to real humans; traps automated form bots!)
    website: z.string().max(256).optional().default(''),
  })
  .strict()

export const verifyOtpBodySchema = z
  .object({
    challengeToken: z.string().trim().min(32).max(256),
    otp: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'Verification code must be exactly 6 digits'),
    website: z.string().max(256).optional().default(''),
  })
  .strict()

export const resendOtpBodySchema = z
  .object({
    challengeToken: z.string().trim().min(32).max(256),
  })
  .strict()
