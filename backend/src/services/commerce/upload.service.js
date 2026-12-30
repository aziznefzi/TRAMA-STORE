import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { AppError, ValidationError } from '../../utils/errors.util.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DEFAULT_UPLOAD_DIR = path.resolve(__dirname, '../../../uploads')
const MAX_IMAGE_BYTES = 5 * 1024 * 1024 // 5 MB strict cap
const SAFE_FILENAME_PATTERN = /^[a-f0-9-]{36}\.(jpg|jpeg|png|webp)$/i

/**
 * Inspects actual binary magic bytes (NEVER trusts Content-Type or filename extension!).
 * Strictly allows ONLY JPEG, PNG, and WebP — blocks SVG (Stored XSS), HTML, PHP, and executables.
 */
function detectVerifiedImageType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' }
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' }
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' }
  }

  return null
}

export function createUploadService({ auditService, uploadDir = DEFAULT_UPLOAD_DIR }) {
  const resolvedRoot = path.resolve(uploadDir)

  async function saveProductImage(buffer, { deviceContext, requestId } = {}) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      throw new ValidationError('Image file body is empty.')
    }
    if (buffer.length > MAX_IMAGE_BYTES) {
      throw new AppError('Image exceeds the 5 MB security limit.', {
        statusCode: 413,
        code: 'PAYLOAD_TOO_LARGE',
      })
    }

    const detected = detectVerifiedImageType(buffer)
    if (!detected) {
      throw new ValidationError(
        'Unsupported or invalid image file. Only verified JPEG, PNG, and WebP images are permitted.',
      )
    }

    await fs.mkdir(resolvedRoot, { recursive: true })
    const filename = `${crypto.randomUUID()}.${detected.ext}`
    const targetPath = path.resolve(resolvedRoot, filename)

    // Defense-in-depth path containment check
    if (!targetPath.startsWith(resolvedRoot + path.sep)) {
      throw new AppError('Invalid upload path.', { statusCode: 400, code: 'INVALID_PATH' })
    }

    await fs.writeFile(targetPath, buffer, { flag: 'wx' })

    const imageUrl = `/api/v1/uploads/${filename}`

    await auditService.record({
      eventType: 'PRODUCT_IMAGE_UPLOADED',
      severity: 'INFO',
      deviceHash: deviceContext?.deviceHash || null,
      networkHash: deviceContext?.networkHash || null,
      requestId,
      metadata: { filename, mime: detected.mime, bytes: buffer.length },
    })

    return {
      filename,
      imageUrl,
      mime: detected.mime,
      bytes: buffer.length,
    }
  }

  async function resolveSafeImageFile(filename) {
    if (!SAFE_FILENAME_PATTERN.test(filename)) {
      throw new AppError('Image not found.', { statusCode: 404, code: 'NOT_FOUND' })
    }

    const filePath = path.resolve(resolvedRoot, filename)
    if (!filePath.startsWith(resolvedRoot + path.sep)) {
      throw new AppError('Image not found.', { statusCode: 404, code: 'NOT_FOUND' })
    }

    try {
      await fs.access(filePath)
    } catch {
      throw new AppError('Image not found.', { statusCode: 404, code: 'NOT_FOUND' })
    }

    const ext = path.extname(filename).toLowerCase()
    const mimeMap = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
    }

    return {
      filePath,
      mime: mimeMap[ext] || 'application/octet-stream',
    }
  }

  async function deleteUploadedFileByUrl(imageUrl) {
    const prefix = '/api/v1/uploads/'
    if (typeof imageUrl !== 'string' || !imageUrl.startsWith(prefix)) return
    const filename = imageUrl.slice(prefix.length)
    if (!SAFE_FILENAME_PATTERN.test(filename)) return
    const filePath = path.resolve(resolvedRoot, filename)
    if (!filePath.startsWith(resolvedRoot + path.sep)) return
    await fs.unlink(filePath).catch(() => {})
  }

  return Object.freeze({
    saveProductImage,
    resolveSafeImageFile,
    deleteUploadedFileByUrl,
  })
}
