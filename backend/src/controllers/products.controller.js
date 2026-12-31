export function createProductsController({ productService }) {
  async function list(req, res, next) {
    try {
      const products = await productService.listProducts({
        category: req.query.category,
        type: req.query.type,
        search: req.query.search,
        includeInactive: req.query.includeInactive,
      })
      return res.status(200).json({ ok: true, data: { products } })
    } catch (err) {
      return next(err)
    }
  }

  async function listFeatured(req, res, next) {
    try {
      const result = await productService.listFeaturedProducts()
      return res.status(200).json({ ok: true, data: result })
    } catch (err) {
      return next(err)
    }
  }

  async function setFeatured(req, res, next) {
    try {
      const result = await productService.setFeaturedProducts(req.body.productIds, {
        deviceContext: req.deviceContext,
        requestId: req.requestId,
      })
      return res.status(200).json({ ok: true, data: result })
    } catch (err) {
      return next(err)
    }
  }

  async function getById(req, res, next) {
    try {
      const product = await productService.getProductById(req.params.id)
      return res.status(200).json({ ok: true, data: { product } })
    } catch (err) {
      return next(err)
    }
  }

  async function create(req, res, next) {
    try {
      const product = await productService.createProduct(req.body, {
        deviceContext: req.deviceContext,
        requestId: req.requestId,
      })
      return res.status(201).json({ ok: true, data: { product } })
    } catch (err) {
      return next(err)
    }
  }

  async function update(req, res, next) {
    try {
      const product = await productService.updateProduct(req.params.id, req.body, {
        deviceContext: req.deviceContext,
        requestId: req.requestId,
      })
      return res.status(200).json({ ok: true, data: { product } })
    } catch (err) {
      return next(err)
    }
  }

  async function updateVariants(req, res, next) {
    try {
      const product = await productService.updateProductVariants(
        req.params.id,
        req.body.variants,
        {
          deviceContext: req.deviceContext,
          requestId: req.requestId,
        },
      )
      return res.status(200).json({ ok: true, data: { product } })
    } catch (err) {
      return next(err)
    }
  }

  async function remove(req, res, next) {
    try {
      const result = await productService.deleteProduct(req.params.id, {
        deviceContext: req.deviceContext,
        requestId: req.requestId,
      })
      return res.status(200).json({ ok: true, data: result })
    } catch (err) {
      return next(err)
    }
  }

  return Object.freeze({
    list,
    listFeatured,
    setFeatured,
    getById,
    create,
    update,
    updateVariants,
    remove,
  })
}
