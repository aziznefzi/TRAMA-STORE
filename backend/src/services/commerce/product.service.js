import crypto from 'node:crypto'
import {
  ALLOWED_SIZES,
  DEFAULT_COLOR_HEX_MAP,
  MAX_FEATURED_PRODUCTS,
} from '../../validators/product.validator.js'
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
  const cleanColor = color.replace(/[^a-z0-9]/gi, '').slice(0, 4).toUpperCase() || 'CLR'
  const hash = crypto.createHash('sha1').update(`${slug}:${color}:${size}`).digest('hex').slice(0, 3).toUpperCase()
  return `TR-${cleanSlug}-${cleanColor}-${size}-${hash}`
}

function resolveColorHex(color, explicitHex) {
  if (explicitHex && /^#[0-9a-f]{6}$/i.test(explicitHex)) return explicitHex.toLowerCase()
  return DEFAULT_COLOR_HEX_MAP[color] || '#171717'
}

function normalizeImagesInput(payload) {
  if (Array.isArray(payload.images) && payload.images.length > 0) {
    return payload.images.map((img, idx) => ({
      url: img.url,
      color: img.color,
      colorHex: resolveColorHex(img.color, img.colorHex),
      sortOrder: idx,
    }))
  }
  if (payload.imageUrl && Array.isArray(payload.colors) && payload.colors.length > 0) {
    return payload.colors.map((color, idx) => ({
      url: payload.imageUrl,
      color,
      colorHex: resolveColorHex(color),
      sortOrder: idx,
    }))
  }
  return []
}

function serializeProduct(product) {
  const images = (product.images || [])
    .slice()
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
    .map((img) => ({
      id: img.id,
      url: img.url,
      color: img.color,
      colorHex: resolveColorHex(img.color, img.colorHex),
      sortOrder: img.sortOrder ?? 0,
    }))

  const variants = (product.variants || []).map((v) => ({
    id: v.id,
    color: v.color,
    colorHex: resolveColorHex(v.color, v.colorHex),
    size: v.size,
    sku: v.sku,
    stock: v.stock,
  }))

  // Preserve image color ordering first, then any variant-only colors
  const colorList = []
  const colorHexMap = {}
  for (const img of images) {
    if (!colorList.includes(img.color)) colorList.push(img.color)
    colorHexMap[img.color] = img.colorHex
  }
  for (const v of variants) {
    if (!colorList.includes(v.color)) colorList.push(v.color)
    if (!colorHexMap[v.color]) colorHexMap[v.color] = v.colorHex
  }

  const totalStock = variants.reduce((sum, v) => sum + v.stock, 0)
  const primaryImageUrl = images[0]?.url || product.imageUrl

  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    category: product.category,
    type: product.type,
    price: Number((product.priceCents / 100).toFixed(2)),
    priceCents: product.priceCents,
    imageUrl: primaryImageUrl,
    images,
    colorHexMap,
    badge: product.badge || '',
    note: product.note || '',
    isActive: product.isActive,
    isFeatured: Boolean(product.isFeatured),
    featuredOrder: product.featuredOrder ?? null,
    colors: colorList.length ? colorList : ['Black'],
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
      include: {
        images: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
        variants: { orderBy: [{ color: 'asc' }, { size: 'asc' }] },
      },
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

  /**
   * Public Homepage 4-Piece Showcase:
   * - Returns up to 4 products ONLY.
   * - Uses Admin-pinned products first (ordered by `featuredOrder ASC`).
   * - Automatically fills remaining slots (or all 4 when none are pinned) with the
   *   latest active products (`createdAt DESC`).
   */
  async function listFeaturedProducts() {
    const [pinnedRows, totalActive] = await Promise.all([
      db.product.findMany({
        where: { isActive: true, isFeatured: true },
        include: {
          images: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
          variants: { orderBy: [{ color: 'asc' }, { size: 'asc' }] },
        },
        orderBy: [{ featuredOrder: 'asc' }, { createdAt: 'desc' }],
        take: MAX_FEATURED_PRODUCTS,
      }),
      db.product.count({ where: { isActive: true } }),
    ])

    const pinnedIds = pinnedRows.map((p) => p.id)
    const remainingSlots = MAX_FEATURED_PRODUCTS - pinnedRows.length

    const autoFillRows =
      remainingSlots > 0
        ? await db.product.findMany({
            where: {
              isActive: true,
              ...(pinnedIds.length ? { id: { notIn: pinnedIds } } : {}),
            },
            include: {
              images: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
              variants: { orderBy: [{ color: 'asc' }, { size: 'asc' }] },
            },
            orderBy: { createdAt: 'desc' },
            take: remainingSlots,
          })
        : []

    const combined = [...pinnedRows, ...autoFillRows].slice(0, MAX_FEATURED_PRODUCTS)
    const pinnedCount = pinnedRows.length

    return {
      products: combined.map(serializeProduct),
      mode:
        pinnedCount === 0
          ? 'auto'
          : pinnedCount >= MAX_FEATURED_PRODUCTS
            ? 'curated'
            : 'hybrid',
      pinnedCount,
      maxFeatured: MAX_FEATURED_PRODUCTS,
      totalActive,
    }
  }

  /**
   * Admin Homepage Showcase Curation (0..4 Products):
   * Atomically sets the exact ordered homepage products. Passing `[]` resets
   * the homepage to automatic Latest-4 mode.
   */
  async function setFeaturedProducts(productIds, { deviceContext, requestId } = {}) {
    if (!Array.isArray(productIds) || productIds.length > MAX_FEATURED_PRODUCTS) {
      throw new AppError(
        `You may select at most ${MAX_FEATURED_PRODUCTS} homepage products.`,
        {
          statusCode: 400,
          code: 'MAX_FEATURED_PRODUCTS_EXCEEDED',
        },
      )
    }

    const uniqueIds = Array.from(new Set(productIds))
    if (uniqueIds.length !== productIds.length) {
      throw new AppError('Duplicate product IDs are not allowed.', {
        statusCode: 400,
        code: 'DUPLICATE_PRODUCT_IDS',
      })
    }

    await db.$transaction(async (tx) => {
      if (uniqueIds.length > 0) {
        const found = await tx.product.findMany({
          where: { id: { in: uniqueIds }, isActive: true },
          select: { id: true },
        })
        if (found.length !== uniqueIds.length) {
          throw new AppError('One or more selected products could not be found.', {
            statusCode: 404,
            code: 'PRODUCT_NOT_FOUND',
          })
        }
      }

      await tx.product.updateMany({
        where: { isFeatured: true },
        data: { isFeatured: false, featuredOrder: null },
      })

      for (let i = 0; i < uniqueIds.length; i += 1) {
        await tx.product.update({
          where: { id: uniqueIds[i] },
          data: { isFeatured: true, featuredOrder: i + 1 },
        })
      }
    })

    await auditService.record({
      eventType: 'ADMIN_PRODUCTS_FEATURED_UPDATED',
      severity: 'INFO',
      deviceHash: deviceContext?.deviceHash || null,
      networkHash: deviceContext?.networkHash || null,
      requestId,
      metadata: {
        featuredCount: uniqueIds.length,
        featuredIds: uniqueIds,
        mode: uniqueIds.length === 0 ? 'auto' : 'curated',
      },
    })

    const [products, featured] = await Promise.all([listProducts(), listFeaturedProducts()])
    return { products, featured }
  }

  async function getProductById(idOrSlug) {
    const product = await db.product.findFirst({
      where: {
        OR: [{ id: idOrSlug }, { slug: idOrSlug }],
      },
      include: {
        images: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
        variants: { orderBy: [{ color: 'asc' }, { size: 'asc' }] },
      },
    })

    if (!product) {
      throw new AppError('Product not found.', { statusCode: 404, code: 'PRODUCT_NOT_FOUND' })
    }
    return serializeProduct(product)
  }

  async function createProduct(payload, { deviceContext, requestId } = {}) {
    const slug = slugify(payload.name)
    const priceCents = Math.round(payload.price * 100)
    const normalizedImages = normalizeImagesInput(payload)
    const primaryImageUrl = normalizedImages[0]?.url || payload.imageUrl

    // Derive distinct colors + their hex values from the uploaded/linked images (and optional colors list)
    const colorMap = new Map()
    for (const img of normalizedImages) {
      if (!colorMap.has(img.color)) {
        colorMap.set(img.color, img.colorHex)
      }
    }
    if (Array.isArray(payload.colors)) {
      for (const color of payload.colors) {
        if (!colorMap.has(color)) {
          colorMap.set(color, resolveColorHex(color))
        }
      }
    }

    const variantsToCreate = []
    for (const [color, colorHex] of colorMap.entries()) {
      for (const size of ALLOWED_SIZES) {
        variantsToCreate.push({
          color,
          colorHex,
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
        imageUrl: primaryImageUrl,
        badge: payload.badge || '',
        note: payload.note || '',
        images: { create: normalizedImages },
        variants: { create: variantsToCreate },
      },
      include: { images: true, variants: true },
    })

    await auditService.record({
      eventType: 'PRODUCT_CREATED',
      severity: 'INFO',
      deviceHash: deviceContext?.deviceHash || null,
      networkHash: deviceContext?.networkHash || null,
      requestId,
      metadata: {
        productId: created.id,
        name: created.name,
        priceCents,
        imageCount: normalizedImages.length,
        colorCount: colorMap.size,
      },
    })

    return serializeProduct(created)
  }

  async function updateProduct(id, payload, { deviceContext, requestId } = {}) {
    const existing = await db.product.findUnique({
      where: { id },
      include: { images: true, variants: true },
    })

    if (!existing) {
      throw new AppError('Product not found.', { statusCode: 404, code: 'PRODUCT_NOT_FOUND' })
    }

    const previousUploadedUrls = new Set(
      [existing.imageUrl, ...(existing.images || []).map((i) => i.url)].filter(
        (u) => typeof u === 'string' && u.startsWith('/api/v1/uploads/'),
      ),
    )

    const nextImages =
      Array.isArray(payload.images) && payload.images.length > 0
        ? payload.images.map((img, idx) => ({
            url: img.url,
            color: img.color,
            colorHex: resolveColorHex(img.color, img.colorHex),
            sortOrder: idx,
          }))
        : null

    const data = {}
    if (payload.name !== undefined) data.name = payload.name
    if (payload.category !== undefined) data.category = payload.category
    if (payload.type !== undefined) data.type = payload.type
    if (payload.price !== undefined) data.priceCents = Math.round(payload.price * 100)
    if (nextImages) data.imageUrl = nextImages[0].url
    else if (payload.imageUrl !== undefined) data.imageUrl = payload.imageUrl
    if (payload.badge !== undefined) data.badge = payload.badge
    if (payload.note !== undefined) data.note = payload.note
    if (payload.isActive !== undefined) {
      data.isActive = payload.isActive
      if (payload.isActive === false) {
        data.isFeatured = false
        data.featuredOrder = null
      }
    }

    // Determine desired color set (from updated images or explicit colors array)
    let nextColorMap = null
    if (nextImages) {
      nextColorMap = new Map()
      for (const img of nextImages) {
        if (!nextColorMap.has(img.color)) nextColorMap.set(img.color, img.colorHex)
      }
    } else if (payload.colors) {
      nextColorMap = new Map()
      for (const color of payload.colors) {
        nextColorMap.set(color, resolveColorHex(color))
      }
    }

    const updated = await db.$transaction(async (tx) => {
      await tx.product.update({ where: { id }, data })

      if (nextImages) {
        await tx.productImage.deleteMany({ where: { productId: id } })
        for (const img of nextImages) {
          await tx.productImage.create({
            data: {
              productId: id,
              url: img.url,
              color: img.color,
              colorHex: img.colorHex,
              sortOrder: img.sortOrder,
            },
          })
        }
      }

      if (nextColorMap) {
        const existingColors = new Set(existing.variants.map((v) => v.color))
        const removedColors = [...existingColors].filter((c) => !nextColorMap.has(c))
        if (removedColors.length) {
          await tx.productVariant.deleteMany({
            where: { productId: id, color: { in: removedColors } },
          })
        }

        for (const [color, colorHex] of nextColorMap.entries()) {
          if (existingColors.has(color)) {
            await tx.productVariant.updateMany({
              where: { productId: id, color },
              data: { colorHex },
            })
          } else {
            for (const size of ALLOWED_SIZES) {
              await tx.productVariant.create({
                data: {
                  productId: id,
                  color,
                  colorHex,
                  size,
                  sku: buildSku(existing.slug, color, size),
                  stock: 5,
                },
              })
            }
          }
        }
      }

      return tx.product.findUnique({
        where: { id },
        include: {
          images: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
          variants: { orderBy: [{ color: 'asc' }, { size: 'asc' }] },
        },
      })
    })

    // Clean up orphaned local upload files that are no longer referenced
    if (uploadService) {
      const retainedUrls = new Set(
        [updated.imageUrl, ...(updated.images || []).map((i) => i.url)].filter(Boolean),
      )
      for (const oldUrl of previousUploadedUrls) {
        if (!retainedUrls.has(oldUrl)) {
          await uploadService.deleteUploadedFileByUrl(oldUrl).catch(() => {})
        }
      }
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
          update: {
            stock: entry.stock,
            ...(entry.colorHex ? { colorHex: entry.colorHex } : {}),
          },
          create: {
            productId: id,
            color: entry.color,
            colorHex: resolveColorHex(entry.color, entry.colorHex),
            size: entry.size,
            sku: buildSku(existing.slug, entry.color, entry.size),
            stock: entry.stock,
          },
        })
      }

      return tx.product.findUnique({
        where: { id },
        include: {
          images: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
          variants: { orderBy: [{ color: 'asc' }, { size: 'asc' }] },
        },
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
    const existing = await db.product.findUnique({
      where: { id },
      include: { images: true },
    })
    if (!existing) {
      throw new AppError('Product not found.', { statusCode: 404, code: 'PRODUCT_NOT_FOUND' })
    }

    await db.$transaction(async (tx) => {
      await tx.product.delete({ where: { id } })

      if (existing.isFeatured) {
        const remainingFeatured = await tx.product.findMany({
          where: { isFeatured: true },
          orderBy: [{ featuredOrder: 'asc' }, { createdAt: 'desc' }],
        })
        for (let i = 0; i < remainingFeatured.length; i += 1) {
          await tx.product.update({
            where: { id: remainingFeatured[i].id },
            data: { featuredOrder: i + 1 },
          })
        }
      }
    })

    if (uploadService) {
      const localUrls = new Set(
        [existing.imageUrl, ...(existing.images || []).map((i) => i.url)].filter(
          (u) => typeof u === 'string' && u.startsWith('/api/v1/uploads/'),
        ),
      )
      for (const url of localUrls) {
        await uploadService.deleteUploadedFileByUrl(url).catch(() => {})
      }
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
    listFeaturedProducts,
    setFeaturedProducts,
    getProductById,
    createProduct,
    updateProduct,
    updateProductVariants,
    deleteProduct,
  })
}
