export function createUploadsController({ uploadService }) {
  async function uploadProductImage(req, res, next) {
    try {
      const saved = await uploadService.saveProductImage(req.body, {
        deviceContext: req.deviceContext,
        requestId: req.requestId,
      })
      return res.status(201).json({ ok: true, data: saved })
    } catch (err) {
      return next(err)
    }
  }

  async function serveProductImage(req, res, next) {
    try {
      const { filePath, mime } = await uploadService.resolveSafeImageFile(req.params.filename)
      res.setHeader('Content-Type', mime)
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin')
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
      return res.sendFile(filePath)
    } catch (err) {
      return next(err)
    }
  }

  return Object.freeze({
    uploadProductImage,
    serveProductImage,
  })
}
