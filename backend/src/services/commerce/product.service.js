import crypto from 'node:crypto'
import { ALLOWED_SIZES } from '../../validators/product.validator.js'
import { AppError } from '../../utils/errors.util.js'

function slugify(name) {
  const base = String(name || 'piece')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
  return `${base || 'piece'}-${crypto.randomBytes(3).toString('hex')}`
}

function buildSku(slug, color, size) {
  const cleanSlug = slug.replace(/[^a-z0-9]/gi, '').slice(0, 8).toUpperCase()
  return `TR-${cleanSlug}-${color.slice(0, 3).toUpperCase()}-${size}`
}

function serializeProduct(product) {
  const variants = (product.variants || []).map((v) => ({
    id: v.id,
    color: v.color,
    size: v.size,
    sku: v.sku,
    stock: v.stock,
  }))
  const colors = Array.from(new Set(variants.map((v) => v.color)))
  const totalStock = variants.reduce((sum, v) => sum + v.stock, 0)

  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    category: product.category,
    type: product.type,
    price: Number((product.priceCents / 100).toFixed(2)),
    priceCents: product.priceCents,
    imageUrl: product.imageUrl,
    badge: product.badge || '',
    note: product.note || '',
    isActive: product.isActive,
    colors: colors.length ? colors : ['Black'],
    totalStock,
    variants,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  }
}

export function createProductService({ db, auditService, uploadService }) {
  async function listProducts({ category, type, search, includeInactive = false } = {}) {
    const where = {
      ...(includeInactive ? {} : { isActive: true }),
      ...(category ? { category } : {}),
      ...(type ? { type } : {}),
    }

    const products = await db.product.findMany({
      where,
      include: { variants: { orderBy: [{ color: 'asc' }, { size: 'asc' }] } },
      orderBy: { createdAt: 'desc' },
    })

    const needle = String(search || '').trim().toLowerCase()
    const filtered = needle
      ? products.filter((p) =>
          `${p.name} ${p.type} ${p.category} ${p.note}`.toLowerCase().includes(needle),
        )
      : products

    return filtered.map(serializeProduct)
  }

  async function getProductById(idOrSlug) {
    const product = await db.product.findFirst({
      where: {
        OR: [{ id: idOrSlug }, { slug: idOrSlug }],
      },
      include: { variants: { orderBy: [{ color: 'asc' }, { size: 'asc' }] } },
    })

    if (!product) {
      throw new AppError('Product not found.', { statusCode: 404, code: 'PRODUCT_NOT_FOUND' })
    }
    return serializeProduct(product)
  }

  async function createProduct(payload, { deviceContext, requestId } = {}) {
    const slug = slugify(payload.name)
    const priceCents = Math.round(payload.price * 100)
    const variantsToCreate = []

    for (const color of payload.colors) {
      for (const size of ALLOWED_SIZES) {
        variantsToCreate.push({
          color,
          size,
          sku: buildSku(slug, color, size),
          stock: payload.defaultStock,
        })
      }
    }

    const created = await db.product.create({
      data: {
        slug,
        name: payload.name,
        category: payload.category,
        type: payload.type,
        priceCents,
        imageUrl: payload.imageUrl,
        badge: payload.badge || '',
        note: payload.note || '',
        variants: { create: variantsToCreate },
      },
      include: { variants: true },
    })

    await auditService.record({
      eventType: 'PRODUCT_CREATED',
      severity: 'INFO',
      deviceHash: deviceContext?.deviceHash || null,
      networkHash: deviceContext?.networkHash || null,
      requestId,
      metadata: { productId: created.id, name: created.name, priceCents },
    })

    return serializeProduct(created)
  }

  async function updateProduct(id, payload, { deviceContext, requestId } = {}) {
    const existing = await db.product.findUnique({
      where: { id },
      include: { variants: true },
    })

    if (!existing) {
      throw new AppError('Product not found.', { statusCode: 404, code: 'PRODUCT_NOT_FOUND' })
    }

    const previousImageUrl = existing.imageUrl
    const data = {}
    if (payload.name !== undefined) data.name = payload.name
    if (payload.category !== undefined) data.category = payload.category
    if (payload.type !== undefined) data.type = payload.type
    if (payload.price !== undefined) data.priceCents = Math.round(payload.price * 100)
    if (payload.imageUrl !== undefined) data.imageUrl = payload.imageUrl
    if (payload.badge !== undefined) data.badge = payload.badge
    if (payload.note !== undefined) data.note = payload.note
    if (payload.isActive !== undefined) data.isActive = payload.isActive

    const updated = await db.$transaction(async (tx) => {
      await tx.product.update({ where: { id }, data })

      if (payload.colors) {
        const nextColorSet = new Set(payload.colors)
        const existingColors = new Set(existing.variants.map((v) => v.color))

        // Delete variants for removed colors
        const removedColors = [...existingColors].filter((c) => !nextColorSet.has(c))
        if (removedColors.length) {
          await tx.productVariant.deleteMany({
            where: { productId: id, color: { in: removedColors } },
          })
        }

        // Create variants for newly added colors
        const addedColors = payload.colors.filter((c) => !existingColors.has(c))
        for (const color of addedColors) {
          for (const size of ALLOWED_SIZES) {
            await tx.productVariant.create({
              data: {
                productId: id,
                color,
                size,
                sku: buildSku(existing.slug, color, size),
                stock: 5,
              },
            })
          }
        }
      }

      return tx.product.findUnique({
        where: { id },
        include: { variants: { orderBy: [{ color: 'asc' }, { size: 'asc' }] } },
      })
    })

    // Clean up replaced local upload file safely
    if (
      uploadService &&
      payload.imageUrl &&
      previousImageUrl !== payload.imageUrl &&
      previousImageUrl.startsWith('/api/v1/uploads/')
    ) {
      await uploadService.deleteUploadedFileByUrl(previousImageUrl).catch(() => {})
    }

    await auditService.record({
      eventType: 'PRODUCT_UPDATED',
      severity: 'INFO',
      deviceHash: deviceContext?.deviceHash || null,
      networkHash: deviceContext?.networkHash || null,
      requestId,
      metadata: { productId: id, fields: Object.keys(data) },
    })

    return serializeProduct(updated)
  }

  async function updateProductVariants(id, variantsList, { deviceContext, requestId } = {}) {
    const existing = await db.product.findUnique({ where: { id } })
    if (!existing) {
      throw new AppError('Product not found.', { statusCode: 404, code: 'PRODUCT_NOT_FOUND' })
    }

    const updated = await db.$transaction(async (tx) => {
      for (const entry of variantsList) {
        await tx.productVariant.upsert({
          where: {
            productId_color_size: {
              productId: id,
              color: entry.color,
              size: entry.size,
            },
          },
          update: { stock: entry.stock },
          create: {
            productId: id,
            color: entry.color,
            size: entry.size,
            sku: buildSku(existing.slug, entry.color, entry.size),
            stock: entry.stock,
          },
        })
      }

      return tx.product.findUnique({
        where: { id },
        include: { variants: { orderBy: [{ color: 'asc' }, { size: 'asc' }] } },
      })
    })

    await auditService.record({
      eventType: 'PRODUCT_VARIANTS_UPDATED',
      severity: 'INFO',
      deviceHash: deviceContext?.deviceHash || null,
      networkHash: deviceContext?.networkHash || null,
      requestId,
      metadata: { productId: id, updatedCount: variantsList.length },
    })

    return serializeProduct(updated)
  }

  async function deleteProduct(id, { deviceContext, requestId } = {}) {
    const existing = await db.product.findUnique({ where: { id } })
    if (!existing) {
      throw new AppError('Product not found.', { statusCode: 404, code: 'PRODUCT_NOT_FOUND' })
    }

    await db.product.delete({ where: { id } })

    if (uploadService && existing.imageUrl?.startsWith('/api/v1/uploads/')) {
      await uploadService.deleteUploadedFileByUrl(existing.imageUrl).catch(() => {})
    }

    await auditService.record({
      eventType: 'PRODUCT_DELETED',
      severity: 'WARN',
      deviceHash: deviceContext?.deviceHash || null,
      networkHash: deviceContext?.networkHash || null,
      requestId,
      metadata: { productId: id, name: existing.name },
    })

    return { id, deleted: true }
  }

  return Object.freeze({
    listProducts,
    getProductById,
    createProduct,
    updateProduct,
    updateProductVariants,
    deleteProduct,
  })
}
